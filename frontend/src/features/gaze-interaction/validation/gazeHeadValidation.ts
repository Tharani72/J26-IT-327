import type { CalibrationSession } from '../calibration/session'
import { sameContext, type CaptureContext } from '../contracts'
import { compatibleViewportContexts } from '../coordinates/conversions'
import type { Point2, ViewportContext } from '../coordinates/contracts'
import { sourceProfile, type RegressionProfile as FeatureProfile } from '../regression/interactionFeatures'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { REGRESSION_PROFILES } from '../regression/contracts'
import { validationProfiles, type ValidationModels } from '../calibration/independentValidation'
import { predictGaze } from '../regression/model'
import { HEAD_COVERAGE_LIMITS, HEAD_VALIDATION_LIMITS, headValidationProtocol, type ChinStatus, type HeadCondition, type HeadProtocol, type HeadValidationLimits } from './gazeHeadProtocol'
import { mergeErrorMetrics, neutralDisplacement, summarizePredictions } from './gazeHeadMetrics'

export type ValidationTraining = Pick<CalibrationSession,'phase'|'purpose'|'compatibleViewport'|'getCompletedSamples'|'id'|'method'|'autoCondition'|'headReadiness'|'strategyMetadata'>

type Phase = 'instructions' | 'presentation' | 'settling' | 'collecting' | 'review' | 'paused' | 'completed' | 'cancelled' | 'invalidated' | 'failed'
type HeadAxis = 'yawDeg' | 'pitchDeg' | 'rollDeg' | 'centerX' | 'centerY' | 'scale'
type HeadReading = Record<HeadAxis, number | null>
type FrameRow = { at: number; predictions: Record<FeatureProfile, Point2 | null>; head: HeadReading }
type Stats = NonNullable<ReturnType<typeof summarizePredictions>>
type ProfileStats = Record<FeatureProfile, Stats | null>
const profileMap = <T>(fn: (name: FeatureProfile) => T, profiles: readonly FeatureProfile[] = REGRESSION_PROFILES): Record<FeatureProfile, T> => Object.fromEntries(profiles.map(name => [name, fn(name)])) as Record<FeatureProfile, T>
const headAxes: HeadAxis[] = ['yawDeg', 'pitchDeg', 'rollDeg', 'centerX', 'centerY', 'scale']
const add = (counts: Record<string, number>, reason: string) => { counts[reason] = (counts[reason] ?? 0) + 1 }
const emptyWindow = (profiles: readonly FeatureProfile[] = REGRESSION_PROFILES) => ({ attempted: 0, rows: [] as FrameRow[], profileValid: profileMap(() => 0, profiles), profileReasons: profileMap(() => ({} as Record<string, number>), profiles),
  common: 0, chin: {} as Record<string, number>, events: {} as Record<string, number>, firstCommonAt: null as number | null })
function headReading(features: UnifiedFeatures): HeadReading {
  const identity = features.metadata.identity
  const valid = (name: 'headPosition' | 'headPose') => {
    const group = features.groups[name]
    return group.valid && group.geometryValid && group.synchronized && !!identity && !!group.identity
      && group.identity.frameId === identity.frameId && group.identity.timestampMs === identity.timestampMs && group.identity.mediaTimeSeconds === identity.mediaTimeSeconds
      && group.identity.sessionId === identity.sessionId && group.identity.revision === identity.revision
      && sameContext(group.identity.context, identity.context)
  }
  const pose = valid('headPose') ? features.groups.headPose.values : null, head = valid('headPosition') ? features.groups.headPosition.values : null
  const finite = (value: number | undefined) => value !== undefined && Number.isFinite(value) ? value : null
  return { yawDeg: finite(pose?.[0]), pitchDeg: finite(pose?.[1]), rollDeg: finite(pose?.[2]), centerX: finite(head?.[0]), centerY: finite(head?.[1]), scale: finite(head?.[4]) }
}
function headSummary(rows: readonly FrameRow[]) {
  return Object.fromEntries(headAxes.map(axis => {
    const values = rows.flatMap(row => row.head[axis] === null ? [] : [row.head[axis]!])
    return [axis, values.length ? { observations: values.length, min: Math.min(...values), max: Math.max(...values), mean: values.reduce((sum, value) => sum + value / values.length, 0) } : null]
  })) as Record<HeadAxis, { observations: number; min: number; max: number; mean: number } | null>
}
type HeadSummary = ReturnType<typeof headSummary>
function observedCondition(condition: HeadCondition, current: HeadSummary, baseline: HeadSummary | null) {
  if (condition === 'neutral') return { status: 'manual-neutral-baseline', directionVerifiedAutomatically: false }
  if (!baseline) return { status: 'inconclusive-no-neutral-head-window', directionVerifiedAutomatically: false }
  const delta = (axis: HeadAxis) => current[axis] && baseline[axis] ? current[axis]!.mean - baseline[axis]!.mean : null
  let achieved: boolean | null = null
  if (condition === 'return-neutral') {
    const available = headAxes.every(axis => delta(axis) !== null)
    achieved = available ? ['yawDeg', 'pitchDeg', 'rollDeg'].every(axis => Math.abs(delta(axis as HeadAxis)!) <= HEAD_COVERAGE_LIMITS.neutralAngleDeg)
      && ['centerX', 'centerY'].every(axis => Math.abs(delta(axis as HeadAxis)!) <= HEAD_COVERAGE_LIMITS.neutralPosition)
      && Math.abs(delta('scale')! / baseline.scale!.mean) <= HEAD_COVERAGE_LIMITS.neutralScale : null
  } else {
    const axis: HeadAxis = condition.startsWith('yaw') ? 'yawDeg' : condition.startsWith('pitch') ? 'pitchDeg' : condition.startsWith('roll') ? 'rollDeg'
      : ['translate-left', 'translate-right'].includes(condition) ? 'centerX' : ['translate-up', 'translate-down'].includes(condition) ? 'centerY' : 'scale'
    const value = delta(axis)
    if (value !== null) achieved = axis === 'scale' ? condition === 'closer' ? value / baseline.scale!.mean >= HEAD_COVERAGE_LIMITS.scale : value / baseline.scale!.mean <= -HEAD_COVERAGE_LIMITS.scale
      : Math.abs(value) >= HEAD_COVERAGE_LIMITS[axis]
  }
  return { status: achieved === null ? 'inconclusive-unavailable-head-proxy' : achieved ? 'observed-proxy-magnitude' : 'inconclusive-requested-magnitude-not-observed', directionVerifiedAutomatically: false }
}
interface WindowResult {
  stepId: string; targetId: string; condition: HeadCondition; attempt: number; authorisation: 'manual' | 'observed'; commonSufficient: boolean
  common: ProfileStats; own: ProfileStats; ownSufficient: Record<FeatureProfile, boolean>; head: HeadSummary
  coverage: ReturnType<typeof observedCondition>; baseline: ProfileStats | null
  collectionStartMs: number; counts: Omit<ReturnType<typeof emptyWindow>, 'rows'>; commonCoverageMs: number; maxCommonGapMs: number
}

/** Independent measurement only. Never exposes feature rows to the calibration or
 * fitting interfaces; production predictors and feature definitions are unchanged. */
export class GazeHeadValidation {
  private profiles: readonly FeatureProfile[] = REGRESSION_PROFILES
  private timing: Partial<Record<FeatureProfile, { count: number; totalMs: number; maxMs: number }>> = {}
  private profileMap<T>(fn: (name: FeatureProfile) => T) { return profileMap(fn, this.profiles) }
  phase: Phase = 'instructions'
  reason: string | null = null
  readonly steps: ReturnType<typeof headValidationProtocol>
  readonly limits: Readonly<HeadValidationLimits>
  private authorisation: 'manual' | 'observed' = 'manual'
  private index = 0
  private attempt = 1
  private at = 0
  private lastNow = -Infinity
  private startAt: number
  private endedAt: number | null = null
  private highFrame = -1
  private highTimestamp = -1
  private window = emptyWindow(this.profiles)
  private results: WindowResult[] = []
  private discarded: { stepId: string; attemptedObservations: number; reason: string; profileValid: Record<FeatureProfile, number>; profileRejectionReasons: Record<FeatureProfile, Record<string, number>>; landmark152: Record<string, number>; events: Record<string, number> }[] = []
  private models: ValidationModels
  private trainingFrames: Set<number>
  private terminalSummary: ReturnType<GazeHeadValidation['report']> | null = null
  private terminalCompletedWindows: number | null = null
  private archiveError = false
  constructor(private training: ValidationTraining, models: ValidationModels, private viewport: ViewportContext, readonly protocol: HeadProtocol, now: number, limits: Partial<HeadValidationLimits> = {}, private measured?: (features: UnifiedFeatures, predictions: Record<FeatureProfile, Point2 | null>) => void, researchSteps?: ReturnType<typeof headValidationProtocol>) {
    this.clock(now); this.startAt = now; this.profiles = validationProfiles(models); this.window = emptyWindow(this.profiles)
    if(researchSteps&&protocol!=='tolerance')throw Error('custom-steps-require-isolated-tolerance-protocol')
    if(protocol==='tolerance'&&(!researchSteps?.length||researchSteps.some(step=>!headValidationProtocol('adaptive-basic').some(known=>known.target.id===step.target.id&&known.target.point.x===step.target.point.x&&known.target.point.y===step.target.point.y))))throw Error('independent-reserved-tolerance-targets-required')
    this.steps = researchSteps??headValidationProtocol(protocol)
    this.limits = Object.freeze({ ...HEAD_VALIDATION_LIMITS, ...limits })
    if (!Object.values(this.limits).every(value => Number.isFinite(value) && value > 0) || this.limits.minCoverageMs >= this.limits.collectionMs
      || !Number.isInteger(this.limits.minSamples) || this.limits.minSamples < 2 || this.limits.maxRows < this.limits.minSamples) throw new Error('invalid-head-validation-limits')
    if (training.phase !== 'completed' || training.purpose !== 'training' || !training.compatibleViewport(viewport)) throw new Error('completed-compatible-training-required')
    const source = training.getCompletedSamples()
    if (this.steps.some(step => source.some(sample => Math.hypot(sample.metadata.targetNormalized.x - step.target.point.x, sample.metadata.targetNormalized.y - step.target.point.y) < .025))) throw new Error('validation-target-region-used-in-training')
    if (!this.profiles.every(name => models[name]!.fitStatus === 'fitted' && models[name]!.profile === name && models[name]!.context.calibrationSessionId === training.id
      && models[name]!.trainingSamples === models.full.trainingSamples && models[name]!.context.referenceId === models.full.context.referenceId && sameContext(models[name]!.context.capture, models.full.context.capture)
      && compatibleViewportContexts(models[name]!.context.viewport, viewport))) throw new Error('one-compatible-frozen-model-comparison-required')
    this.models = Object.freeze({ ...models }); this.trainingFrames = new Set(source.map(sample => sample.metadata.identity.frameId))
  }
  private clock(now: number) { if (!Number.isFinite(now) || now < 0 || now < this.lastNow) throw new Error('invalid-head-validation-clock'); this.lastNow = now }
  get step() { return this.steps[this.index] }
  get presentationToken() { return `${this.index + 1}:${this.attempt}` }
  snapshot() { return { phase: this.phase, reason: this.reason, step: this.step, number: this.index + 1, total: this.steps.length, attempt: this.attempt, completedWindows: this.terminalCompletedWindows ?? this.results.length,
    attempted: this.window.attempted, common: this.window.common, minSamples: this.limits.minSamples,
    elapsedWindowMs: ['settling', 'collecting'].includes(this.phase) ? this.lastNow - this.at : 0 } }
  checkContext(viewport: ViewportContext, capture: CaptureContext | null, referenceId: string | null, running: boolean, now: number) {
    this.clock(now)
    if (['cancelled', 'invalidated', 'failed'].includes(this.phase)) return
    if (this.training.phase !== 'completed' || !compatibleViewportContexts(this.viewport, viewport)) this.invalidate('calibration-or-viewport-context-changed', now)
    else if (!running || !capture || !sameContext(capture, this.models.full.context.capture)) this.invalidate('camera-or-capture-context-changed', now)
    else if (referenceId !== this.models.full.context.referenceId) this.invalidate('head-reference-changed', now)
  }
  confirmAction(now: number, manuallyConfirmed: boolean) {
    this.clock(now)
    if (this.phase !== 'instructions' || !manuallyConfirmed) return false
    this.authorisation = 'manual'
    this.window = emptyWindow(this.profiles); this.phase = 'presentation'; this.reason = null; return true
  }
  confirmObservedAction(features: UnifiedFeatures, now: number) {
    this.clock(now)
    const condition = this.step.condition === 'return-neutral' ? 'neutral' : this.step.condition
    if ((this.training.method !== 'continuousHeadAware'&&!this.training.strategyMetadata) || !this.training.autoCondition(condition) || !this.training.headReadiness(features, now, condition).achieved) return false
    // Same transition after independent current-frame checks; retain honest authorisation metadata.
    if (this.phase !== 'instructions') return false
    this.authorisation = 'observed'
    this.window = emptyWindow(this.profiles); this.phase = 'presentation'; this.reason = null; return true
  }
  painted(now: number, token = this.presentationToken) { this.clock(now); if (this.phase === 'presentation' && token === this.presentationToken) { this.at = now; this.phase = 'settling' } }
  tick(now: number) {
    this.clock(now)
    if (this.phase === 'settling' && now >= this.at + this.limits.settlingMs) { this.at = now; this.phase = 'collecting' }
    else if (this.phase === 'collecting' && now >= this.at + this.limits.collectionMs) { this.finish(); this.phase = 'review' }
    else if (this.phase === 'collecting' && now - Math.max(this.at, this.highTimestamp) > this.limits.maxAgeMs) this.reason = 'Waiting for fresh observations. No-frame time is not counted as successful predictions.'
  }
  observe(features: UnifiedFeatures, chin: ChinStatus, now: number, conditionEligible = true) {
    this.clock(now)
    if (this.phase !== 'collecting') return
    const win = this.window, identity = features.metadata.identity
    if (!identity) { add(win.events, 'missing-observation-identity-not-a-frame'); this.reason = 'Waiting for fresh observations. Keep the face visible; this window may be inconclusive.'; return }
    if (!sameContext(identity.context, this.models.full.context.capture) || identity.sessionId !== this.models.full.context.capture.sessionId || identity.revision !== this.models.full.context.capture.revision) { this.invalidate('observation-context-changed', now); return }
    if (features.metadata.reference.id !== this.models.full.context.referenceId) { this.invalidate('head-reference-changed', now); return }
    if (!Number.isSafeInteger(identity.frameId) || identity.frameId < 0) { add(win.events, 'invalid-frame-id'); return }
    if (identity.frameId <= this.highFrame) { add(win.events, 'duplicate-or-out-of-order-frame'); return }
    this.highFrame = identity.frameId
    win.attempted++
    const rejectAll = (reason: string) => { for (const name of this.profiles) add(win.profileReasons[name], reason); this.reason = reason }
    if (!conditionEligible) { rejectAll('requested-head-condition-unmet'); return }
    if (this.trainingFrames.has(identity.frameId)) { rejectAll('training-frame-overlap'); return }
    if (!Number.isFinite(identity.timestampMs) || identity.timestampMs < 0 || identity.timestampMs > now || now - identity.timestampMs > this.limits.maxAgeMs
      || identity.timestampMs <= this.highTimestamp || !Number.isFinite(identity.mediaTimeSeconds) || identity.mediaTimeSeconds < 0) { rejectAll('stale-future-or-invalid-timestamp'); return }
    this.highTimestamp = identity.timestampMs
    if (identity.timestampMs < this.at || identity.timestampMs >= this.at + this.limits.collectionMs || now >= this.at + this.limits.collectionMs) { rejectAll('outside-head-validation-window'); return }
    if (win.rows.length >= this.limits.maxRows) { rejectAll('temporary-observation-budget-exceeded'); return }
    const matchingChin = chin && chin.frameId === identity.frameId && chin.timestampMs === identity.timestampMs && chin.sessionId === identity.sessionId && chin.revision === identity.revision
    add(win.chin, matchingChin ? chin.status : 'unknown-or-mismatched-frame')
    const predictions = this.profileMap(name => {
      const started = performance.now()
      const prediction = predictGaze(this.models[name]!, features, { viewport: this.viewport, calibrationSessionId: this.training.id, calibrationStatus: this.training.phase }, now)
      const elapsed = performance.now() - started, timing = this.timing[name] ?? { count: 0, totalMs: 0, maxMs: 0 }
      timing.count++; timing.totalMs += elapsed; timing.maxMs = Math.max(timing.maxMs, elapsed); this.timing[name] = timing
      if (!prediction.available) {
        if (prediction.contextCompatibility === 'incompatible') this.invalidate(prediction.reason, now)
        add(win.profileReasons[name], prediction.reason)
        for (const detail of features.profiles[sourceProfile(name)].reasons) add(win.profileReasons[name], detail)
        return null
      }
      const p = prediction.raw
      if (![p.x * this.viewport.width, p.y * this.viewport.height].every(value => Number.isFinite(value * value))) { add(win.profileReasons[name], 'metric-numerical-overflow'); return null }
      win.profileValid[name]++; return p
    })
    if (this.phase !== 'collecting') return
    if (this.profiles.every(name => predictions[name])) { win.common++; win.firstCommonAt ??= identity.timestampMs; this.reason = null }
    else this.reason = `Some profiles are unavailable: ${this.profiles.filter(name => !predictions[name]).map(name => `${name}: ${features.profiles[sourceProfile(name)].reasons.join(', ') || 'prediction unavailable'}`).join('; ')}. Rejections are counted separately; restore tracking or retry.`
    win.rows.push({ at: identity.timestampMs, predictions, head: headReading(features) }); this.measured?.(features, predictions)
  }
  private coverage(rows: readonly FrameRow[]) {
    const first = rows[0]?.at, last = rows[rows.length - 1]?.at
    const span = rows.length > 1 ? last! - first! : 0
    const gap = rows.length ? Math.max(first! - this.at, this.at + this.limits.collectionMs - last!, ...rows.slice(1).map((row, i) => row.at - rows[i].at)) : this.limits.collectionMs
    return { sufficient: rows.length >= this.limits.minSamples && span >= this.limits.minCoverageMs && gap <= this.limits.maxGapMs, span, gap }
  }
  private finish() {
    const win = this.window, step = this.step, commonRows = win.rows.filter(row => this.profiles.every(name => row.predictions[name]))
    const commonCoverage = this.coverage(commonRows), baseline = this.results.find(row => row.targetId === step.target.id && row.condition === 'neutral')
    const ownSufficient = this.profileMap(name => this.coverage(win.rows.filter(row => row.predictions[name])).sufficient)
    const summarize = (rows: FrameRow[], name: FeatureProfile) => summarizePredictions(rows.flatMap(row => row.predictions[name] ? [row.predictions[name]!] : []), step.target.point, this.viewport.width, this.viewport.height)
    const head = headSummary(win.rows), coverage = observedCondition(step.condition, headSummary(win.rows), baseline?.head ?? null)
    const { rows: _rows, ...counts } = win
    this.results.push({ stepId: step.id, targetId: step.target.id, condition: step.condition, attempt: this.attempt, authorisation: this.authorisation,
      commonSufficient: commonCoverage.sufficient, common: this.profileMap(name => summarize(commonRows, name)), own: this.profileMap(name => summarize(win.rows, name)), ownSufficient,
      baseline: step.condition === 'neutral' ? null : baseline?.commonSufficient ? baseline.common : null,
      coverage, head, counts, collectionStartMs: this.at, commonCoverageMs: commonCoverage.span, maxCommonGapMs: commonCoverage.gap })
    this.window = emptyWindow(this.profiles)
    this.reason = commonCoverage.sufficient && step.condition !== 'neutral' && coverage.status !== 'observed-proxy-magnitude' ? 'Inconclusive requested head condition: the required proxy change or return was not observed. Retry with a comfortable movement, or continue with that limitation recorded.' : commonCoverage.sufficient ? 'Window recorded. Next keeps the target fixed for the next head condition.' : 'Inconclusive common window: too few valid shared observations, insufficient coverage or a tracking gap. Retry or continue with this limitation recorded.'
  }
  next(now: number) {
    this.clock(now); if (this.phase !== 'review') return
    if (this.index === this.steps.length - 1) { this.phase = 'completed'; this.endedAt = now }
    else { this.index++; this.attempt = 1; this.phase = 'instructions'; this.reason = null }
  }
  private discard(counts: Omit<ReturnType<typeof emptyWindow>, 'rows'>, reason: string) {
    this.discarded.push({ stepId: this.step.id, attemptedObservations: counts.attempted, reason, profileValid: { ...counts.profileValid },
      profileRejectionReasons: this.profileMap(name => ({ ...counts.profileReasons[name] })), landmark152: { ...counts.chin }, events: { ...counts.events } })
  }
  retry(now: number) {
    this.clock(now); if (!['review', 'paused'].includes(this.phase)) return
    const last = this.results[this.results.length - 1]
    if (last?.stepId === this.step.id) { this.results.pop(); this.discard(last.counts, 'retried-completed-window') }
    else if (this.window.attempted || Object.keys(this.window.events).length) this.discard(this.window, 'discarded-current-window')
    this.window = emptyWindow(this.profiles); this.attempt++; this.phase = 'instructions'; this.reason = 'Repeat this condition with a new settling and collection window.'
  }
  pause(now: number) {
    this.clock(now); if (!['presentation', 'settling', 'collecting', 'instructions'].includes(this.phase)) return
    if (this.window.attempted || Object.keys(this.window.events).length) this.discard(this.window, 'paused-current-window')
    this.window = emptyWindow(this.profiles); this.phase = 'paused'; this.reason = 'Current window discarded. Resume requires confirming the action again; earlier windows remain.'
  }
  resume(now: number) { this.clock(now); if (this.phase === 'paused') { this.attempt++; this.phase = 'instructions'; this.reason = null } }
  private archive(status: Phase, reason: string, now: number) {
    if (this.terminalCompletedWindows !== null) return
    this.terminalCompletedWindows = this.results.length
    if (!this.terminalSummary && (this.window.attempted || Object.keys(this.window.events).length)) this.discard(this.window, 'terminal-current-window-not-counted-as-complete')
    try { this.terminalSummary = JSON.parse(JSON.stringify({ ...this.report(), status, reason, durationMs: now - this.startAt })) }
    catch { this.archiveError = true }
  }
  /** Summary-only terminal evidence; numerical window rows are still released. */
  summaryReport() { if (this.archiveError) throw Error('terminal-summary-generation-failed'); return this.terminalSummary ? JSON.parse(JSON.stringify(this.terminalSummary)) as ReturnType<GazeHeadValidation['report']> : this.report() }
  fail(now: number, reason: string) {
    this.clock(now); if (['completed', 'failed', 'cancelled', 'invalidated'].includes(this.phase)) return
    const last = this.results[this.results.length - 1]
    if (this.protocol === 'adaptive-basic' && this.phase === 'review' && last?.stepId === this.step.id && (!last.commonSufficient || this.profiles.some(name => !last.common[name]))) {
      this.results.pop(); this.discard(last.counts, 'failed-inconclusive-window-not-counted-as-complete')
    }
    this.archive('failed', reason, now); this.clear(); this.phase = 'failed'; this.reason = reason; this.endedAt = now
  }
  cancel(now: number) { this.clock(now); if (['failed', 'cancelled', 'invalidated'].includes(this.phase)) return; this.archive('cancelled', 'user-cancelled', now); this.clear(); this.phase = 'cancelled'; this.reason = 'user-cancelled'; this.endedAt = now }
  private invalidate(reason: string, now: number) { this.archive('invalidated', reason, now); this.clear(); this.phase = 'invalidated'; this.reason = reason; this.endedAt = now }
  private clear() { this.window = emptyWindow(this.profiles); this.results = []; this.discarded = []; this.trainingFrames.clear() }
  report() {
    const selected = this.results
    const profileSummary = (rows: WindowResult[], name: FeatureProfile) => {
      const attempted = rows.reduce((sum, row) => sum + row.counts.attempted, 0), valid = rows.reduce((sum, row) => sum + row.counts.profileValid[name], 0)
      const reasons: Record<string, number> = {}; for (const row of rows) for (const [reason, count] of Object.entries(row.counts.profileReasons[name])) reasons[reason] = (reasons[reason] ?? 0) + count
      const commonErrors=rows.filter(row=>row.commonSufficient).flatMap(row=>row.common[name]?.stats.errors??[])
      return { targetHit:{radiusCssPx:40,hitRate:commonErrors.length?commonErrors.filter(e=>e<=40).length/commonErrors.length:null,meaning:'Predeclared 40 CSS px circular reporting region, not an accuracy acceptance cutoff or verified fixation.'}, profile: name, predictionTiming: { calls: this.timing[name]?.count ?? 0, meanMs: this.timing[name]?.count ? this.timing[name]!.totalMs / this.timing[name]!.count : null, maxMs: this.timing[name]?.maxMs ?? null, scope: 'Prediction validator and deterministic transform; all attempted calls, including discarded windows; CPU wall time, not GPU inference.' }, modelId: this.models[name]!.id, attemptedObservations: attempted, validPredictions: valid, rejectedObservations: attempted - valid,
        availability: attempted ? valid / attempted : null, rejectionRate: attempted ? (attempted - valid) / attempted : null, rejectionReasons: reasons,
        commonFrameMetrics: mergeErrorMetrics(rows.filter(row => row.commonSufficient).flatMap(row => row.common[name] ? [row.common[name]!.stats] : [])),
        profileSpecificMetrics: mergeErrorMetrics(rows.filter(row => row.ownSufficient[name]).flatMap(row => row.own[name] ? [row.own[name]!.stats] : [])) }
    }
    const counts: Record<string, number> = {}; for (const row of selected) for (const [status, count] of Object.entries(row.counts.chin)) counts[status] = (counts[status] ?? 0) + count
    const chinKnown = ['valid', 'out-of-frame', 'missing', 'nonfinite'].reduce((sum, status) => sum + (counts[status] ?? 0), 0)
    const chinInvalid = ['out-of-frame', 'missing', 'nonfinite'].reduce((sum, status) => sum + (counts[status] ?? 0), 0)
    const windows = selected.map(row => ({ stepId: row.stepId, targetId: row.targetId, condition: row.condition, attempt: row.attempt, manualActionConfirmed: row.authorisation === 'manual', actionAuthorisation: row.authorisation,
      comparisonStatus: row.commonSufficient && (row.condition === 'neutral' || !!row.baseline && row.coverage.status === 'observed-proxy-magnitude') ? 'measured' : 'inconclusive',
      commonObservations: row.counts.common, attemptedObservations: row.counts.attempted, commonCoverageMs: row.commonCoverageMs, maxCommonGapMs: row.maxCommonGapMs,
      headCoverage: { ...row.coverage, summaries: row.head }, landmark152: { ...row.counts.chin }, observationEvents: { ...row.counts.events },
      recovery: row.condition === 'return-neutral' ? { proxyNeutralRecovered: row.coverage.status === 'observed-proxy-magnitude',
        firstCommonPredictionMsFromCollectionStart: row.counts.firstCommonAt === null ? null : Math.max(0, row.counts.firstCommonAt - row.collectionStartMs) } : null,
      profiles: this.profiles.map(name => ({ ...profileSummary([row], name),
        displacementFromNeutralCssPx: row.commonSufficient && row.baseline ? neutralDisplacement(row.common[name]?.mean ?? null, row.baseline[name]?.mean ?? null, this.viewport.width, this.viewport.height) : null })) }))
    return { schema: 'omnisign.gaze.head-movement-validation.v1', protocol: this.protocol, status: this.phase, reason: this.reason,
      modelDStatus: this.models.interaction ? 'fitted-frozen-compared' : 'not-compared; consult Model D fitting status', comparisonProfiles: this.profiles, trainingSessionId: this.training.id, durationMs: (this.endedAt ?? this.lastNow) - this.startAt, completedWindows: selected.length, totalWindows: this.steps.length,
      thresholds: { measurement: this.limits, observedHeadCoverage: HEAD_COVERAGE_LIMITS }, profiles: this.profiles.map(name => profileSummary(selected, name)), windows,
      perTarget: [...new Set(selected.map(row => row.targetId))].map(targetId => ({ targetId, profiles: this.profiles.map(name => profileSummary(selected.filter(row => row.targetId === targetId), name)) })),
      perCondition: [...new Set(selected.map(row => row.condition))].map(condition => ({ condition, profiles: this.profiles.map(name => profileSummary(selected.filter(row => row.condition === condition), name)) })),
      landmark152: { knownObservations: chinKnown, invalidObservations: chinInvalid, invalidFrequency: chinKnown ? chinInvalid / chinKnown : null, statuses: counts },
      discardedAttempts: this.discarded.map(row => ({ ...row })),
      historicalAvailabilityIncludingDiscarded: this.profiles.map(name => {
        const attempted = selected.reduce((sum, row) => sum + row.counts.attempted, 0) + this.discarded.reduce((sum, row) => sum + row.attemptedObservations, 0)
        const valid = selected.reduce((sum, row) => sum + row.counts.profileValid[name], 0) + this.discarded.reduce((sum, row) => sum + row.profileValid[name], 0)
        return { profile: name, attemptedObservations: attempted, validPredictions: valid, rejectedObservations: attempted - valid, availability: attempted ? valid / attempted : null }
      }),
      interpretation: 'Intended fixation is not independently verified. Common-frame accuracy is conditional on all models being available. Profile-specific metrics use different frame subsets. Jitter is within-window RMS scatter around its mean, not target error. Rejection reason histograms can overlap; rejectedObservations counts unique failed frames per profile. Rates cover distinct observed frames during retained collection windows; no-frame time and discarded attempts are separate. No pass/accuracy/compensation claim. Head direction is manually confirmed; thresholds check proxy magnitude only. All models are frozen; no observations are used for training or tuning.' }
  }
}
export type HeadGazeReport = ReturnType<GazeHeadValidation['report']> & { trainingStrategyComparison?: { strategy: string; metrics: ReturnType<GazeHeadValidation['report']>['profiles']; perCondition: ReturnType<GazeHeadValidation['report']>['perCondition']; featureShift: import('../diagnostics/featureShiftAudit').FeatureShiftAudit extends { report(): infer R } ? R : never }[]; sharedComparisonStatus?: string; researchInterpretation?: string }
