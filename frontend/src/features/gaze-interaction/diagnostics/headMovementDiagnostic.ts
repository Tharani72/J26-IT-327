import { sameContext, type CaptureContext, type FaceObservation } from '../contracts'
import { initialPosition } from '../adventure/initialPosition'
import { MovementReadiness } from '../adventure/readiness'
import { HEAD_CALIBRATION_LIMITS as L, headCalibrationVector } from '../calibration/headAware'
import { observedHeadCondition, UNVERIFIED_DIRECTIONS, type PoseDirections } from '../calibration/continuousHead'
import { CALIBRATION_DEFAULTS } from '../calibration/session'
import { describeCalibrationFeatures } from '../calibration/featureValidity'
import { buildUnifiedFeatures, headReferenceId, type FrameFeatures } from '../features/unifiedFeatures'
import { HeadReferenceTracker, HEAD_REFERENCE_WINDOW } from '../geometry/headReference'
import { FACE_ANCHORS } from '../geometry/faceGeometry'
import { poseFromMatrix } from '../geometry/headPose'
import { classifyAnchor } from './headLandmarkAudit'
import type { HeadReference } from '../geometry/relativeHead'
import { rotationEvidence } from '../calibration/rotationEvidence'

export const DIAGNOSTIC_METHOD = 'headMovementDiagnostic'
export const DIAGNOSTIC_STEPS = ['frontal-alignment', 'neutral-reference', 'yaw-left', 'return-neutral-left', 'yaw-right', 'return-neutral-right'] as const
export type DiagnosticStep = typeof DIAGNOSTIC_STEPS[number]
export const DIAGNOSTIC_PHASE_TIMEOUT_MS = 15000 // Diagnostic deadline only; never an eligibility threshold.
type Angles = readonly [number, number, number]
type PoseSample = { at: number; frame: number; angles: Angles; rotation: readonly number[] }
type Status = 'idle' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed'
type StepStats = {
  step: DiagnosticStep; outcome: 'not-tested' | 'passed' | 'inconclusive'; elapsedMs: number; observations: number
  validPose: number; fullEligible: number; rotationRecognized: number; rotationValidFullInvalid: number
  fullValidRotationUnmet: number; previewUnavailable: number; stale: number; stabilityResets: number
  singleVsMultiDisagreements: number; matrixVsMultiDisagreements: number; matrixUnavailable: number
  facilitatorConfirmed: boolean; confirmedYawSign: string; blockers: Record<string, number>; landmarkFailures: Record<string, number>
  lastNumericalReasons: string[]; lastPresentationReasons: string[]
  neutralHoldFrames: number; neutralMotionRmsDeg: number; neutralMotionMaxDeg: number; largestFrameGapMs: number; frameGapExceedances: number
  facilitatorConfirmations: number; confirmationResets: number
}
const stats = (step: DiagnosticStep): StepStats => ({ step, outcome: 'not-tested', elapsedMs: 0, observations: 0, validPose: 0, fullEligible: 0,
  rotationRecognized: 0, rotationValidFullInvalid: 0, fullValidRotationUnmet: 0, previewUnavailable: 0, stale: 0, stabilityResets: 0,
  singleVsMultiDisagreements: 0, matrixVsMultiDisagreements: 0, matrixUnavailable: 0, facilitatorConfirmed: false, confirmedYawSign: 'unavailable', blockers: {}, landmarkFailures: {}, lastNumericalReasons: [], lastPresentationReasons: [], neutralHoldFrames: 0, neutralMotionRmsDeg: 0, neutralMotionMaxDeg: 0, largestFrameGapMs: 0, frameGapExceedances: 0, facilitatorConfirmations: 0, confirmationResets: 0 })
const bump = (counts: Record<string, number>, reason: string) => { counts[reason] = (counts[reason] ?? 0) + 1 }
const subtract = (a: Angles, b: Angles): Angles => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const conditionFor = (step: DiagnosticStep) => step.startsWith('yaw-') ? step : 'neutral'

/** Diagnostic-only, pose-only predicate. It cannot authorize gaze samples. Uses existing limits. */
export const diagnosticRotation = rotationEvidence
/** Row-major canonical-to-camera inputs; relative rotation expressed in neutral head axes. */
export function relativeRotation(neutral: readonly number[], current: readonly number[]) {
  return Array.from({ length: 9 }, (_, i) => {
    const row = Math.floor(i / 3), column = i % 3
    return neutral[row] * current[column] + neutral[3 + row] * current[3 + column] + neutral[6 + row] * current[6 + column]
  })
}
function matrixPose(rotation: readonly number[]) {
  return poseFromMatrix({ rows: 4, columns: 4, layout: 'column-major', data: [rotation[0], rotation[3], rotation[6], 0, rotation[1], rotation[4], rotation[7], 0, rotation[2], rotation[5], rotation[8], 0, 0, 0, 0, 1] })
}
export function rotationDistance(a: readonly number[], b: readonly number[]) {
  const r = relativeRotation(a, b)
  // Bound only floating-point trace roundoff in acos; never clamp observations or predictions.
  return Math.acos(Math.max(-1, Math.min(1, (r[0] + r[4] + r[8] - 1) / 2))) * 180 / Math.PI
}
/** SO(3) medoid selects an actual validated frame; no interpolated pose or new estimator. */
export function neutralMedoid(samples: readonly PoseSample[]) {
  if (!samples.length) return null
  return samples.reduce((best, candidate) => samples.reduce((n, s) => n + rotationDistance(candidate.rotation, s.rotation), 0)
    < samples.reduce((n, s) => n + rotationDistance(best.rotation, s.rotation), 0) ? candidate : best)
}
export interface DiagnosticInput {
  observation: FaceObservation | null; context: CaptureContext | null; parts: FrameFeatures
  running: boolean; previewPlaying: boolean; now: number; nativeWidth?: number; nativeHeight?: number
}

/** Independent bounded controller: one private existing reference tracker, no camera/model/fitting/storage owner. */
export class HeadMovementDiagnostic {
  readonly id = `head-diagnostic-${crypto.randomUUID()}`
  readonly tracker = new HeadReferenceTracker()
  readonly directions: PoseDirections
  status: Status = 'idle'
  index = 0; revision = 0
  live: ReturnType<HeadMovementDiagnostic['inspect']> | null = null
  private bound: CaptureContext | null = null
  private reference: HeadReference | null = null
  private neutral: PoseSample | null = null
  private multi: PoseSample | null = null
  private baseline: readonly number[] | null = null
  private pool: PoseSample[] = []
  private rows = DIAGNOSTIC_STEPS.map(stats)
  private gate = new MovementReadiness()
  private proof = { count: 0, spanMs: 0 }; private proofStart: number | null = null
  private lastKey = ''; private lastAt = 0; private startedAt = ''; private elapsed = 0
  private terminalReason: string | null = null
  private blockSignature = ''
  private previousFrameAt: number | null = null
  private neutralSquares = DIAGNOSTIC_STEPS.map(() => 0)
  private neutralWindow = { count: 0, spanMs: 0, angularRmsDeg: 0, angularMaxDeg: 0 }
  get step() { return DIAGNOSTIC_STEPS[this.index] }
  get headReference() { return this.reference }
  get neutralAngles() { return this.neutral?.angles ?? null }
  start(now: number) { if (this.status !== 'idle') return; this.status = 'running'; this.lastAt = now; this.startedAt = new Date().toISOString(); this.revision++ }
  constructor(directions: PoseDirections = UNVERIFIED_DIRECTIONS) { this.directions = Object.freeze({ ...directions }) }
  private resetProof() { this.gate.reset(); this.proof = { count: 0, spanMs: 0 }; this.proofStart = null }
  private clearConfirmation() { const row = this.rows[this.index]; if (row.facilitatorConfirmed) { row.facilitatorConfirmed = false; row.confirmationResets++; this.revision++ } }
  pause(now: number) { if (this.status !== 'running') return; this.account(now); this.status = 'paused'; this.previousFrameAt = null; this.clearConfirmation(); this.resetProof(); this.revision++ }
  resume(now: number) { if (this.status !== 'paused') return; this.status = 'running'; this.lastAt = now; this.resetProof(); this.revision++ }
  finish(status: 'cancelled' | 'failed', reason: string, now: number) {
    if (!['running', 'paused'].includes(this.status)) return
    if (this.status === 'running') this.account(now)
    this.status = status; this.terminalReason = reason; this.resetProof(); this.pool = []; this.revision++
  }
  confirmAction(now: number) {
    if (this.status !== 'running' || !this.step.startsWith('yaw-') || !this.live?.poseRecognition.achieved || !this.live.fullEligible || !this.live.frame || now < this.live.frame.timestampMs || now - this.live.frame.timestampMs > CALIBRATION_DEFAULTS.maxAgeMs) return
    const row = this.rows[this.index]; row.facilitatorConfirmed = true; row.facilitatorConfirmations++
    row.confirmedYawSign = (this.live.eulerDelta?.[0] ?? 0) > 0 ? 'positive' : 'negative'; this.revision++
  }
  skip(now: number) { if (this.status === 'running') { this.account(now); this.advance(false) } }
  private account(now: number) { const dt = Math.max(0, now - this.lastAt); this.elapsed += dt; this.rows[this.index].elapsedMs += dt; this.lastAt = now }
  private advance(passed: boolean) {
    this.rows[this.index].outcome = passed ? 'passed' : 'inconclusive'; this.resetProof(); this.revision++
    this.previousFrameAt = null
    if (this.index === DIAGNOSTIC_STEPS.length - 1 || !this.reference && this.index >= 1) {
      this.status = 'completed'; this.terminalReason = this.reference ? 'sequence-finished' : 'no-eligible-neutral-reference'; this.pool = []
    } else this.index++
  }
  private inspect(input: DiagnosticInput) {
    const { observation: o, context, parts, running, previewPlaying, now } = input
    const ageMs = o ? now - o.timestampMs : null
    const compatible = !!o && !!context && sameContext(o.context, context) && (!this.bound || sameContext(this.bound, context))
    const fresh = !!o && compatible && ageMs !== null && ageMs >= 0 && ageMs <= CALIBRATION_DEFAULTS.maxAgeMs
    const features = buildUnifiedFeatures(o, context, this.reference, now, parts)
    const quality = describeCalibrationFeatures(features, 'full', headReferenceId(this.reference), now, CALIBRATION_DEFAULTS.maxAgeMs)
    const aligned = initialPosition(parts.headMeasurement, features, context, now)
    const pose = parts.pose
    const synchronizedPose = !!o && !!pose.frame && !!pose.context && pose.frame.frameId === o.frameId && pose.frame.timestampMs === o.timestampMs && sameContext(pose.context, o.context)
    const angles: Angles | null = pose.valid && synchronizedPose && fresh ? [pose.angles.yawDeg, pose.angles.pitchDeg, pose.angles.rollDeg] : null
    const delta = angles && this.neutral ? subtract(angles, this.neutral.angles) : null
    const multiDelta = angles && this.multi ? subtract(angles, this.multi.angles) : null
    const condition = conditionFor(this.step)
    const poseRecognition = diagnosticRotation(delta, condition, this.directions)
    const multiRecognition = diagnosticRotation(multiDelta, condition, this.directions)
    const relative = pose.valid && angles && this.multi ? matrixPose(relativeRotation(this.multi.rotation, pose.rotation)) : null
    const matrixAngles: Angles | null = relative?.valid ? [relative.angles.yawDeg, relative.angles.pitchDeg, relative.angles.rollDeg] : null
    const matrixRecognition = diagnosticRotation(matrixAngles, condition, this.directions)
    const production = observedHeadCondition(condition, headCalibrationVector(features), this.baseline, this.directions)
    const referenceCompatible = !this.reference || !!context && sameContext(this.reference.context, context)
    const nativeMatches = !!context && (input.nativeWidth === undefined || input.nativeWidth === context.width) && (input.nativeHeight === undefined || input.nativeHeight === context.height)
    const anchors = Object.fromEntries(Object.values(FACE_ANCHORS).map(index => [index, classifyAnchor(o?.landmarks[index])]))
    const confirmationRequired = this.step.startsWith('yaw-') && !this.directions.verified
    const confirmed = !confirmationRequired || this.rows[this.index].facilitatorConfirmed
    const reasons = this.index < 2 ? aligned.ready ? [] : [aligned.reason] : [...quality.reasons, ...(!poseRecognition.achieved ? [poseRecognition.reason] : []), ...(!production.achieved ? [production.reason] : []), ...(!confirmed ? ['facilitator-direction-confirmation-required'] : [])]
    if (!running) reasons.push('camera-or-tracking-not-running')
    if (!fresh) reasons.push('fresh-compatible-observation-required')
    if (!nativeMatches) reasons.push('native-video-context-dimension-mismatch')
    const presentationReasons = previewPlaying ? [] : ['preview-not-playing-numerical-tracking-may-still-be-valid']
    return { phase: this.step, condition, ageMs, fresh, compatible, referenceCompatible, nativeMatches,
      frame: o ? { sessionId: o.context.sessionId, revision: o.context.revision, frameId: o.frameId, timestampMs: o.timestampMs } : null,
      currentOrientation: angles, neutralOrientation: this.neutral?.angles ?? null, multiFrameNeutralOrientation: this.multi?.angles ?? null,
      eulerDelta: delta, multiEulerDelta: multiDelta, relativeMatrixAngles: matrixAngles,
      poseRecognition, multiRecognition, matrixRecognition, matrixReason: relative ? relative.reason : this.multi ? 'no-valid-current-rotation' : 'no-multi-frame-neutral',
      production, fullEligible: quality.profiles.full.eligible, quality, anchors, poseValid: pose.valid, poseReason: pose.reason,
      geometryValid: parts.headMeasurement.valid, geometryReason: parts.headMeasurement.reason, directions: this.directions,
      confirmationRequired, confirmed, previewPlaying, numericalReasons: [...new Set(reasons)], presentationReasons,
      readiness: this.index < 2 ? { achieved: aligned.ready, progress: aligned.ready ? 1 : 0, reason: aligned.reason, status: !fresh || !parts.headMeasurement.valid ? parts.headMeasurement.reason?.includes('out-of-frame') ? 'face-outside' : 'tracking-unavailable' : aligned.ready ? 'ready' : 'more' }
        : { ...production, achieved: quality.profiles.full.eligible && production.achieved && poseRecognition.achieved, reason: reasons.join('; ') || 'ready' },
      stableProgress: { ...this.proof }, acquisition: this.tracker.acquisition(now) }
  }
  observe(input: DiagnosticInput) {
    if (!['running', 'paused'].includes(this.status)) return
    if (this.status === 'running') this.account(input.now)
    if (this.bound && (!input.running || !input.context || !sameContext(this.bound, input.context))) {
      this.live = this.inspect(input)
      this.rows[this.index].lastNumericalReasons = [...this.live.numericalReasons, 'camera-or-tracking-context-changed']
      this.rows[this.index].lastPresentationReasons = [...this.live.presentationReasons]
      bump(this.rows[this.index].blockers, 'camera-or-tracking-context-changed'); this.finish('failed', 'camera-or-tracking-context-changed', input.now); return
    }
    if (!this.bound && input.running && input.context && input.observation) this.bound = Object.freeze({ ...input.context })
    const view = this.tracker.update(input.observation, input.context, input.now, input.running, input.parts.headMeasurement)
    let live = this.inspect(input)
    const confirmedRow = this.rows[this.index]
    if (this.step.startsWith('yaw-') && confirmedRow.facilitatorConfirmed && (!live.poseRecognition.achieved || !live.fullEligible || ((live.eulerDelta?.[0] ?? 0) > 0 ? 'positive' : 'negative') !== confirmedRow.confirmedYawSign)) {
      this.clearConfirmation(); live = this.inspect(input)
    }
    this.live = live
    this.rows[this.index].lastNumericalReasons = [...live.numericalReasons]
    this.rows[this.index].lastPresentationReasons = [...live.presentationReasons]
    const signature = JSON.stringify([this.index, this.status, live.numericalReasons, live.presentationReasons])
    if (signature !== this.blockSignature) { this.blockSignature = signature; this.revision++ }
    if (this.status === 'paused') return
    const o = input.observation, key = o ? `${o.context.sessionId}:${o.context.revision}:${o.frameId}:${o.timestampMs}` : ''
    const distinct = !!key && key !== this.lastKey
    const row = this.rows[this.index]
    if (distinct) {
      this.lastKey = key; row.observations++; row.validPose += Number(live.poseValid); row.fullEligible += Number(live.fullEligible)
      if (this.previousFrameAt !== null && o!.timestampMs >= this.previousFrameAt) { const gap = o!.timestampMs - this.previousFrameAt; row.largestFrameGapMs = Math.max(row.largestFrameGapMs, gap); row.frameGapExceedances += Number(gap > 250) }
      this.previousFrameAt = o!.timestampMs
      row.rotationRecognized += Number(live.poseRecognition.achieved); row.rotationValidFullInvalid += Number(live.poseRecognition.achieved && !live.fullEligible)
      row.fullValidRotationUnmet += Number(live.fullEligible && !live.poseRecognition.achieved && this.index >= 2)
      row.previewUnavailable += Number(!live.previewPlaying); row.stale += Number(!live.fresh)
      if (this.multi && live.multiEulerDelta) { row.singleVsMultiDisagreements += Number(live.poseRecognition.achieved !== live.multiRecognition.achieved); row.matrixVsMultiDisagreements += Number(live.multiRecognition.achieved !== live.matrixRecognition.achieved); row.matrixUnavailable += Number(live.relativeMatrixAngles === null) }
      for (const reason of [...live.numericalReasons, ...live.presentationReasons]) bump(row.blockers, reason)
      for (const [index, validity] of Object.entries(live.anchors)) if (validity !== 'valid') bump(row.landmarkFailures, `${index}:${validity}`)
      if (this.index >= 2 && live.condition === 'neutral' && live.poseRecognition.achieved && live.fullEligible && this.multi && input.parts.pose.valid) {
        const deviation = rotationDistance(this.multi.rotation, input.parts.pose.rotation)
        row.neutralHoldFrames++; this.neutralSquares[this.index] += deviation * deviation
        row.neutralMotionRmsDeg = Math.sqrt(this.neutralSquares[this.index] / row.neutralHoldFrames)
        row.neutralMotionMaxDeg = Math.max(row.neutralMotionMaxDeg, deviation)
      }
      if (!this.reference) {
        if (!live.fresh || !input.parts.headMeasurement.valid || !input.parts.pose.valid || !live.currentOrientation) this.pool = []
        else { this.pool.push({ at: o!.timestampMs, frame: o!.frameId, angles: live.currentOrientation, rotation: input.parts.pose.rotation }); this.pool = this.pool.filter(p => input.now - p.at <= HEAD_REFERENCE_WINDOW.maxAgeMs).slice(-32) }
      }
    }
    const ready = live.numericalReasons.length === 0 && live.presentationReasons.length === 0
    if (!ready) { if (this.proof.count) row.stabilityResets++; this.resetProof(); this.live = { ...live, stableProgress: { ...this.proof } } }
    let stable = false
    if (distinct && ready && o) {
      if (this.proofStart === null || live.ageMs! > 250) this.proofStart = o.timestampMs
      // The reused gate resets on frame gaps. Mirror its progress without replacing its decision.
      if (this.proof.count && o.timestampMs - (this.lastSupportingAt ?? o.timestampMs) > 250) { this.proofStart = o.timestampMs; this.proof.count = 0; row.stabilityResets++ }
      this.lastSupportingAt = o.timestampMs; this.proof.count++; this.proof.spanMs = o.timestampMs - this.proofStart
      stable = this.gate.observe(`${this.id}:${this.index}`, o.frameId, o.timestampMs, input.now, true)
      this.live = { ...live, stableProgress: { ...this.proof } }
    }
    if (stable) {
      if (this.index === 1) {
        const eligiblePool = this.pool.filter(p => input.now - p.at <= HEAD_REFERENCE_WINDOW.maxAgeMs)
        if (view.ready && eligiblePool.length === view.sampleCount && eligiblePool.length >= HEAD_REFERENCE_WINDOW.minSamples
          && eligiblePool[eligiblePool.length - 1].at - eligiblePool[0].at >= HEAD_REFERENCE_WINDOW.minSpanMs && input.parts.pose.valid) {
          const captured = this.tracker.captureWithStatus(input.observation, input.context, input.now, input.running)
          if (captured.status === 'captured') {
            this.reference = this.tracker.getReference(); this.neutral = eligiblePool[eligiblePool.length - 1]; this.multi = neutralMedoid(eligiblePool)
            const f = buildUnifiedFeatures(input.observation, input.context, this.reference, input.now, input.parts)
            this.baseline = headCalibrationVector(f)
            const deviations = eligiblePool.map(p => rotationDistance(this.multi!.rotation, p.rotation))
            this.neutralWindow = { count: eligiblePool.length, spanMs: eligiblePool[eligiblePool.length - 1].at - eligiblePool[0].at,
              angularRmsDeg: Math.sqrt(deviations.reduce((n, d) => n + d * d, 0) / deviations.length), angularMaxDeg: Math.max(...deviations) }
            this.pool = []; this.advance(true); return
          }
        }
      } else { this.advance(true); return }
    }
    if (row.elapsedMs >= DIAGNOSTIC_PHASE_TIMEOUT_MS) { bump(row.blockers, 'diagnostic-phase-deadline-inconclusive'); this.advance(false) }
  }
  private lastSupportingAt: number | null = null
  summary() {
    const rotationFullConflicts = this.rows.reduce((n, r) => n + r.rotationValidFullInvalid, 0)
    return { schema: 'omnisign.research.head-movement-diagnostic.v1', sessionId: this.id, status: this.status,
      startedAt: this.startedAt, elapsedMs: this.elapsed, reason: this.terminalReason, stepCount: DIAGNOSTIC_STEPS.length,
      passedSteps: this.rows.filter(r => r.outcome === 'passed').length, referenceCaptured: !!this.reference, neutralWindow: { ...this.neutralWindow },
      referenceAcquisition: this.live ? { reason: this.live.acquisition.reason, ready: this.live.acquisition.ready, stableSampleCount: this.live.acquisition.sampleCount, stableSpanMs: this.live.acquisition.spanMs } : null,
      unchangedReferenceRequirements: { ...HEAD_REFERENCE_WINDOW }, unchangedMovementLimits: { ...L },
      outcome: this.rows.every(r => r.outcome === 'passed') ? 'all-existing-gates-passed' : 'inconclusive-or-blocked',
      directions: { ...this.directions }, steps: this.rows.map(r => ({ ...r, blockers: { ...r.blockers }, landmarkFailures: { ...r.landmarkFailures } })),
      comparison: { rotationValidFullConflicts: rotationFullConflicts, separationEvidence: rotationFullConflicts ? 'recognized-pose-with-ineligible-full-profile-observed' : 'not-observed-or-insufficient-evidence',
        neutralReference: 'Single capture-frame Euler baseline versus same-window SO(3) medoid. Decision disagreement is not accuracy evidence.',
        relativeRotation: 'Medoid Euler differences versus Rneutral-transpose times Rcurrent; diagnostic-only, no production decision changed.',
        filtering: 'Not applied. Neutral angular variation includes participant motion; it does not isolate estimator noise or justify a filter cutoff.' },
      interpretation: 'Independent researcher diagnostic; no gaze samples, training or model changes. Facilitator observation is not independent angular ground truth. Counts are distinct observations; live orientation/coordinates are never exported.' }
  }
}
