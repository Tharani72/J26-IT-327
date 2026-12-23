import { INTERACTION_MODEL_SCHEMA, INTERACTION_TRANSFORM_SCHEMA, sourceProfile, type RegressionProfile } from '../regression/interactionFeatures'
import { validationProfiles, type ValidationModels } from '../calibration/independentValidation'
import { sameContext, type CaptureContext } from '../contracts'
import type { CalibrationPhase } from '../calibration/session'
import { compatibleViewportContexts, normalizedToCss } from '../coordinates/conversions'
import type { Point2, ViewportContext } from '../coordinates/contracts'
import type { FeatureProfile } from '../features/featureSchema'
import { GAZE_FEATURE_SCHEMA_VERSION } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { RegressionModel } from '../regression/contracts'
import { REGRESSION_MODEL_SCHEMA, REGRESSION_PROFILES } from '../regression/contracts'
import { currentComponentSchemas } from '../regression/dataset'
import { boundedGazeCoordinates, predictGaze } from '../regression/model'

export interface LiveContext {
  readonly viewport: ViewportContext; readonly calibrationSessionId: string; readonly calibrationStatus: CalibrationPhase
  readonly trackingContext: CaptureContext | null; readonly running: boolean
}
export type LiveModels = ValidationModels
export type LivePhase = 'stopped' | 'waiting' | 'available' | 'unavailable' | 'invalidated'
const emptyCounts = () => ({ published: 0, rejected: 0, duplicates: 0, outOfBounds: 0 })
type Prediction = ReturnType<typeof predictGaze>
export interface LiveGazeSnapshot {
  readonly phase: LivePhase; readonly profile: RegressionProfile; readonly modelId: string | null; readonly reason: string | null
  readonly prediction: Prediction | null; readonly raw: Point2 | null; readonly displayCss: Point2 | null; readonly displayBounded: boolean
  readonly observationAgeMs: number | null; readonly predictionRateHz: number; readonly processingDurationMs: number | null
  readonly generatedAtMs: number | null; readonly viewportId: string | null; readonly viewportRevision: number | null
}
/** No camera, inference, fitting, timer, persistence, smoothing or interaction events. */
export class LiveGazeController {
  private models: LiveModels | null
  private profile: RegressionProfile = 'full'
  private phase: LivePhase = 'stopped'
  private reason: string | null = 'live-gaze-not-started'
  private prediction: Prediction | null = null
  private css: Point2 | null = null
  private bounded = false
  private highFrame = -1
  private highTimestamp = -1
  private generated: number | null = null
  private processing: number | null = null
  // Bounded timing-only history; never stores gaze coordinates or feature vectors.
  private updates: number[] = []
  private counts = emptyCounts()
  private perProfile = { eyeOnly: emptyCounts(), eyeRotation: emptyCounts(), full: emptyCounts(), interaction: emptyCounts() }
  private segment = emptyCounts()
  private segmentId = 0
  private refreshChecks = 0
  private count(name: keyof ReturnType<typeof emptyCounts>) { this.counts[name]++; this.perProfile[this.profile][name]++; this.segment[name]++ }
  constructor(models: LiveModels, private readonly purpose: 'live' | 'replay' = 'live') {
    const anchor = models.full
    if (!validationProfiles(models).every(profile => {
      const model = models[profile]!
      return (profile === 'interaction' ? model?.schema === INTERACTION_MODEL_SCHEMA && model.transformation === INTERACTION_TRANSFORM_SCHEMA : model?.schema === REGRESSION_MODEL_SCHEMA) && model.fitStatus === 'fitted' && model.profile === profile
        && model.featureSchema === GAZE_FEATURE_SCHEMA_VERSION && currentComponentSchemas(model.context.componentSchemas)
        && model.context.calibrationSessionId === anchor.context.calibrationSessionId && model.context.referenceId === anchor.context.referenceId
        && sameContext(model.context.capture, anchor.context.capture) && compatibleViewportContexts(model.context.viewport, anchor.context.viewport)
    })) throw new Error('live-models-require-one-compatible-fitted-comparison')
    this.models = models
  }
  start(profile: RegressionProfile = this.profile) {
    if (!this.models || this.phase === 'invalidated') return false
    if (!this.models[profile]) return false
    if (this.purpose === 'live') {
      if (activeController && activeController !== this) activeController.stop()
      activeController = this; notifyOwner()
    }
    this.profile = profile; this.segment = emptyCounts(); this.segmentId++; this.clear('waiting', 'waiting-for-distinct-fresh-observation'); return true
  }
  stop() { if (this.phase !== 'invalidated') this.clear('stopped', 'live-gaze-stopped'); this.release() }
  selectProfile(profile: RegressionProfile) {
    if (!this.models?.[profile] || this.phase === 'invalidated') return false
    if (this.profile !== profile) { this.profile = profile; this.segment = emptyCounts(); this.segmentId++; this.clear(this.phase === 'stopped' ? 'stopped' : 'waiting', 'model-switched-waiting-for-next-frame') }
    return true
  }
  invalidate(reason: string) { this.clear('invalidated', reason); this.models = null; this.release() }
  private release() { if (activeController === this) { activeController = null; notifyOwner() } }
  dispose() { this.invalidate('live-controller-disposed'); this.updates = [] }
  private clear(phase: LivePhase, reason: string) {
    this.phase = phase; this.reason = reason; this.prediction = null; this.css = null; this.bounded = false
    this.generated = null; this.processing = null; this.updates = []
  }
  private reject(reason: string) { this.count('rejected'); this.clear('unavailable', reason) }
  /** Context/expiry polling is separate from observation delivery and never runs prediction. */
  refresh(features: UnifiedFeatures, context: LiveContext, now: number): LiveGazeSnapshot {
    this.refreshChecks++
    if (this.phase !== 'invalidated') { const reason = this.incompatible(context, features); if (reason) this.invalidate(reason) }
    return this.snapshot(now)
  }
  counters() {
    const summary = (counts: ReturnType<typeof emptyCounts>) => ({ ...counts, outOfBoundsRate: counts.published ? counts.outOfBounds / counts.published : null })
    return { aggregate: summary(this.counts), perProfile: { eyeOnly: summary(this.perProfile.eyeOnly), eyeRotation: summary(this.perProfile.eyeRotation), full: summary(this.perProfile.full), interaction: summary(this.perProfile.interaction) },
      segment: { id: this.segmentId, profile: this.profile, ...summary(this.segment) }, refreshChecks: this.refreshChecks }
  }
  private incompatible(context: LiveContext, features: UnifiedFeatures): string | null {
    const model = this.models?.[this.profile]
    if (!model) return 'models-unavailable-recalibration-required'
    if (context.calibrationStatus !== 'completed' || context.calibrationSessionId !== model.context.calibrationSessionId) return 'calibration-context-changed'
    if (!compatibleViewportContexts(model.context.viewport, context.viewport)) return 'viewport-context-changed'
    if (!context.running || !context.trackingContext || !sameContext(model.context.capture, context.trackingContext)) return 'camera-or-tracking-context-changed'
    if (features.schema !== model.featureSchema || !currentComponentSchemas(features.metadata.componentSchemas)) return 'feature-schema-changed'
    if (features.metadata.reference.id !== model.context.referenceId) return 'head-reference-changed'
    return null
  }
  update(features: UnifiedFeatures, context: LiveContext, now: number, clock: () => number = () => performance.now()): LiveGazeSnapshot {
    if (this.phase === 'invalidated') return this.snapshot(now)
    const before = clock()
    const changed = this.incompatible(context, features)
    if (changed) { this.invalidate(changed); return this.snapshot(now) }
    if (this.phase === 'stopped') return this.snapshot(now)
    const identity = features.metadata.identity
    if (!Number.isFinite(now) || now < 0 || !identity) { this.reject('no-fresh-tracking-observation'); return this.snapshot(now) }
    if (!Number.isSafeInteger(identity.frameId) || identity.frameId < 0 || !Number.isFinite(identity.timestampMs)
      || identity.timestampMs < 0 || identity.timestampMs > now || now - identity.timestampMs > 250) {
      this.reject('stale-or-invalid-observation'); return this.snapshot(now)
    }
    const profile = features.profiles[sourceProfile(this.profile)]
    const required = this.profile === 'eyeOnly' ? [features.groups.eye] : this.profile === 'eyeRotation' ? [features.groups.eye, features.groups.headPose] : Object.values(features.groups)
    if (!features.metadata.openEyeGuard || !profile.available || !profile.provisionalCalibrationSuitable || !profile.vector?.every(Number.isFinite)
      || !required.every(group => group.valid && group.geometryValid && group.synchronized && group.identity
        && group.identity.frameId === identity.frameId && group.identity.timestampMs === identity.timestampMs
        && group.identity.sessionId === identity.sessionId && group.identity.revision === identity.revision
        && group.identity.mediaTimeSeconds === identity.mediaTimeSeconds && sameContext(group.identity.context, identity.context))) {
      this.reject('invalid-required-feature-observation'); return this.snapshot(now)
    }
    if (identity.frameId === this.highFrame && identity.timestampMs === this.highTimestamp) {
      this.count('duplicates')
      return this.snapshot(now)
    }
    if (identity.frameId <= this.highFrame || identity.timestampMs <= this.highTimestamp) { this.reject('out-of-order-or-reused-frame'); return this.snapshot(now) }
    this.highFrame = identity.frameId; this.highTimestamp = identity.timestampMs
    const prediction = predictGaze(this.models![this.profile]!, features, context, now)
    if (!prediction.available) {
      if (prediction.contextCompatibility === 'incompatible') this.invalidate(prediction.reason)
      else this.reject(prediction.reason)
      return this.snapshot(now)
    }
    const bounded = boundedGazeCoordinates(prediction.raw)
    const css = bounded.valid ? normalizedToCss(bounded.value.point, context.viewport.width, context.viewport.height) : null
    if (!bounded.valid || !css?.valid) { this.reject('display-coordinate-unavailable'); return this.snapshot(now) }
    const duration = clock() - before
    this.phase = 'available'; this.reason = null; this.prediction = prediction; this.css = css.value; this.bounded = bounded.value.wasClamped
    this.generated = now; this.processing = Number.isFinite(duration) && duration >= 0 ? duration : null
    this.updates.push(now); this.updates = this.updates.filter(time => now - time <= 1000).slice(-60)
    this.count('published'); if (prediction.outOfBounds) this.count('outOfBounds')
    return this.snapshot(now)
  }
  snapshot(now: number): LiveGazeSnapshot {
    const age = this.prediction?.inputIdentity ? now - this.prediction.inputIdentity.timestampMs : null
    if (this.phase === 'available' && (age === null || !Number.isFinite(age) || age < 0 || age > 250)) this.clear('unavailable', 'stale-observation-expired')
    const model = this.models?.[this.profile]
    const times = this.updates.filter(time => now - time <= 1000)
    const rate = this.phase === 'available' && times.length > 1 && times[times.length - 1] > times[0] ? (times.length - 1) * 1000 / (times[times.length - 1] - times[0]) : 0
    return Object.freeze({ phase: this.phase, profile: this.profile, modelId: model?.id ?? null, reason: this.reason,
      prediction: this.prediction, raw: this.phase === 'available' && this.prediction?.available ? this.prediction.raw : null,
      displayCss: this.phase === 'available' ? this.css : null, displayBounded: this.bounded,
      observationAgeMs: this.prediction?.inputIdentity ? Math.max(0, now - this.prediction.inputIdentity.timestampMs) : null,
      predictionRateHz: rate, processingDurationMs: this.processing, generatedAtMs: this.generated,
      viewportId: model?.context.viewport.id ?? null, viewportRevision: model?.context.viewport.revision ?? null })
  }
  report(now: number, trackingFps: number) {
    const state = this.snapshot(now)
    return JSON.stringify({ schema: 'omnisign.gaze.live.report.v1', phase: state.phase, reason: state.reason, profile: state.profile,
      modelId: state.modelId, viewportId: state.viewportId, viewportRevision: state.viewportRevision,
      trackingFps: Number.isFinite(trackingFps) ? trackingFps : null, predictionRateHz: state.predictionRateHz,
      processingDurationMs: state.processingDurationMs, observationAgeMs: state.observationAgeMs,
      counts: { ...this.counts }, timingHistoryCount: this.updates.length,
      counterDetails: this.counters(),
      interpretation: 'Provisional raw model behavior. Computation timing is not end-to-end gaze latency. No selection or accuracy claim.' }, null, 2)
  }
}

// A single live publisher per browser module. Calibration/validation batch metrics
// do not acquire this lease. Starting a new live consumer stops the previous owner.
let activeController: LiveGazeController | null = null
const ownerListeners = new Set<() => void>()
const notifyOwner = () => ownerListeners.forEach(listener => listener())
export const activeGazeEngine = {
  snapshot: () => activeController,
  subscribe: (listener: () => void) => { ownerListeners.add(listener); return () => { ownerListeners.delete(listener) } },
}
