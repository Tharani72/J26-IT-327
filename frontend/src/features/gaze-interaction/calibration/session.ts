import { ADAPTIVE_PROTOCOL, ADAPTIVE_SESSION_LIMITS, adaptiveNaturalProtocol, adaptiveEvidence, naturalCoverage, NaturalNeutralWindow, neutralRelativeAngles } from './adaptiveNatural'
import { CONTINUATION, efficientHeadTrajectory, emptyTiming, type TimingBucket, type HeadPathVersion } from './efficiency'
import { continuousHeadProtocol, continuousHeadTrajectory, observedHeadCondition, continuousCoverage, SMART_LIMITS, UNVERIFIED_DIRECTIONS, type PoseDirections } from './continuousHead'
import { sameContext, type CaptureContext } from '../contracts'
import { compatibleViewportContexts, normalizedToCss } from '../coordinates/conversions'
import type { ViewportContext } from '../coordinates/contracts'
import { FEATURE_PROFILES, GAZE_FEATURE_SCHEMA_VERSION, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { FEATURE_SCHEMA_VERSION } from '../geometry/featureSchema'
import { HEAD_FEATURE_SCHEMA_VERSION } from '../geometry/headFeatureSchema'
import { HEAD_POSE_SCHEMA_VERSION } from '../geometry/headPoseSchema'
import { calibrationProtocol, type Layout, type Target } from './protocol'
import { createTrajectory, MOTION_SEGMENTS, TargetPresentationHistory, VALIDATION_TARGETS, reservedForValidation, type CalibrationMethod } from './motion'
import { headAwareProtocol, headCalibrationVector, headConditionEvidence, HEAD_CALIBRATION_LIMITS } from './headAware'
import { describeCalibrationFeatures, refreshFeatureStatus, calibrationRecoveryGuidance, type CalibrationFeatureStatus } from './featureValidity'
import { rotationEvidence } from './rotationEvidence'

export const CALIBRATION_SAMPLE_SCHEMA = 'omnisign.gaze.calibration.sample.v1' as const
export type CalibrationPhase = 'time-limit-rest' | 'insufficient-quality' | 'head-instruction' | 'head-recovery' | 'idle' | 'preparing' | 'reference-preparation' | 'target-presentation' | 'settling' | 'collecting' | 'target-accepted' | 'target-retry-required' | 'paused' | 'completed' | 'cancelled' | 'invalidated'
export const CALIBRATION_DEFAULTS = Object.freeze({ settlingMs: 1000, collectionMs: 2000, minSamples: 20, minCoverageMs: 1000, maxAgeMs: 250 })
interface Timing { settlingMs: number; collectionMs: number; minSamples: number; minCoverageMs: number; maxAgeMs: number }
export interface CalibrationSample {
  readonly schema: typeof CALIBRATION_SAMPLE_SCHEMA
  readonly metadata: {
    readonly sessionId: string; readonly targetId: string; readonly presentationId: string
    readonly targetNormalized: { readonly x: number; readonly y: number }; readonly targetCss: { readonly x: number; readonly y: number }
    readonly viewportId: string; readonly viewportRevision: number
    readonly identity: NonNullable<UnifiedFeatures['metadata']['identity']>
    readonly featureSchema: string; readonly componentSchemas: UnifiedFeatures['metadata']['componentSchemas']
    readonly referenceId: string | null; readonly allProfilesEligible: boolean
    readonly geometryValid: boolean; readonly openEyeGuard: boolean
    readonly provenance?: { readonly strategyId?:string; readonly source: 'static' | 'continuous' | 'head-aware' | 'validation'; readonly segment: number | null; readonly presentedAtMs: number; readonly labelTimeMs: number; readonly pursuitDelayMs: number | null; readonly headCondition?: string; readonly conditionSupport?: string; readonly trajectoryProgress?: number }
  }
  readonly profiles: Readonly<Partial<Record<FeatureProfile, { readonly order: readonly string[]; readonly vector: readonly number[]; readonly referenceId: string | null }>>>
}
type AttemptSummary = { presentationId: string; outcome: string; eligibleObservations: number; rejected: number; coverageMs: number }
type TargetSummary = { targetId: string; accepted: number; rejected: number; coverageMs: number; retries: number; completed: boolean
  historicalEligibleObservations: number; rejectionDetails: Record<string, number>; lastAttempt: AttemptSummary | null }
const terminal = new Set<CalibrationPhase>(['idle', 'completed', 'cancelled', 'invalidated', 'insufficient-quality', 'time-limit-rest'])
let sequence = 0
/** In-memory collector. No images, landmarks, persistence, SDK calls or model fitting. */
export class CalibrationSession {
  phase: CalibrationPhase = 'idle'
  readonly strategyMetadata?:{readonly schema:'omnisign.calibration-strategy.v1';readonly id:string;readonly version:number}
  readonly id = `calibration-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++sequence}`}`
  readonly protocol: Omit<ReturnType<typeof calibrationProtocol>, 'layout' | 'order' | 'targets'> & { readonly layout: Layout | 'continuous' | 'hybrid' | 'headAware' | 'continuousHeadAware' | 'validation'; readonly order: string; readonly targets: readonly Target[] }
  readonly adaptiveNatural: boolean
  private neutralWindow = new NaturalNeutralWindow()
  private neutralWindowKey: string | null = null
  private adaptiveHint: string | null = null
  private adaptiveRecoveryEvents = 0
  private adaptiveSweepRecoveries = 0
  private adaptiveRecoverySweep = -1
  private invalidSince: number | null = null
  private adaptiveFailure: ReturnType<CalibrationSession['adaptiveBlockers']> | null = null
  private attemptStartCount = 0
  private adaptiveCoverageCache: { key: string; result: ReturnType<typeof naturalCoverage> } | null = null
  private adaptiveProfileFrames = { eyeOnly: 0, eyeRotation: 0, full: 0 }
  private adaptiveGuidanceHistory: { sweep: number; condition: string; outcome: string }[] = []
  readonly directions: Readonly<PoseDirections>
  readonly pathVersion: HeadPathVersion
  private timings = emptyTiming()
  private conditionTimings: Record<string, ReturnType<typeof emptyTiming>> = {}
  private presentedMs = 0
  private extensions = 0
  private restAt: number | null = null
  private activeElapsed = 0
  private observedFrames = 0
  private eligibleFrames = 0
  private trackingEligibleFrames = 0
  private budgetFrame = -1
  private manualCondition = false
  readonly method: CalibrationMethod
  readonly purpose: 'training' | 'validation'
  readonly motionSpeed: number
  readonly pursuitDelayMs: number | null
  private trajectory: ReturnType<typeof createTrajectory> | null = null
  protected motionElapsed = 0
  protected motionLast: number | null = null
  protected motionEpoch = 0
  protected motionWarmAt: number | null = null
  protected motionHolding = false
  protected motionPoint = { x: .08, y: .08 }
  protected motionHistory = new TargetPresentationHistory()
  protected lastMotionSample = -Infinity
  private staticCount = 0
  protected neutralHead: readonly number[] | null = null
  private headEvidence = headConditionEvidence('neutral', null, null)
  readonly timing: Timing
  readonly requiredProfile: FeatureProfile
  protected viewport: ViewportContext | null = null
  protected tracking: CaptureContext | null = null
  protected referenceId: string | null = null
  protected referenceBound = false
  protected samples: CalibrationSample[] = []
  protected pending: CalibrationSample[] = []
  protected seen = new Set<string>()
  protected targetIndex = 0
  protected presentationSequence = 0
  protected at = 0
  protected startAt = 0
  protected endedAt: number | null = null
  protected collectionStart = 0
  protected collectedMs = 0
  protected lastNow = -Infinity
  reason: string | null = null
  readonly rejectionReasons: Record<string, number> = {}
  protected rejectionDetails: Record<string, number> = {}
  protected quality: CalibrationFeatureStatus | null = null
  private lastQualityFrame: string | null = null
  private consecutiveInvalid: number | null = 0
  private lastRejection: { category: string; details: string[]; targetId: string; presentationId: string; frameId: number | null } | null = null
  protected currentDecision: { status: string; category: string | null; details: string[] } = { status: 'waiting', category: null, details: [] }
  protected historicalEligible = 0
  protected attemptRejected = 0
  protected summaries: TargetSummary[]
  constructor(options: { strategyMetadata?:CalibrationSession['strategyMetadata']; adaptiveNatural?: boolean; layout?: Layout; margin?: number; profile?: FeatureProfile; timing?: Partial<Timing>; method?: CalibrationMethod; speedPxPerSecond?: number; pursuitDelayMs?: number | null; purpose?: 'training' | 'validation'; directions?: PoseDirections; pathVersion?: HeadPathVersion } = {}) {
    this.strategyMetadata=options.strategyMetadata
    this.method = options.method ?? 'static'
    this.adaptiveNatural = !!options.adaptiveNatural
    if (this.adaptiveNatural && (this.method !== 'continuousHeadAware' || options.purpose === 'validation')) throw new Error('adaptive-requires-continuous-training')
    this.pathVersion = options.pathVersion ?? 'm01-original'
    if (!['m01-original', 'm01a-efficient'].includes(this.pathVersion)) throw new Error('unknown-head-path-version')
    this.directions = Object.freeze({ ...(options.directions ?? UNVERIFIED_DIRECTIONS) })
    if (![1, -1].includes(this.directions.yawLeft) || ![1, -1].includes(this.directions.pitchUp)) throw new Error('invalid-pose-direction-configuration')
    this.purpose = options.purpose ?? 'training'
    this.motionSpeed = options.speedPxPerSecond ?? 140
    this.pursuitDelayMs = options.pursuitDelayMs ?? null
    if (!['static', 'continuous', 'hybrid', 'headAware', 'continuousHeadAware'].includes(this.method)) throw new Error('unknown-calibration-method')
    if (['continuous', 'hybrid', 'continuousHeadAware'].includes(this.method) && (this.pursuitDelayMs === null || !Number.isFinite(this.pursuitDelayMs) || this.pursuitDelayMs < 0 || this.pursuitDelayMs > 1000)) throw new Error('explicit-research-pursuit-delay-required')
    if (this.method === 'hybrid' && options.layout === 'cross5') throw new Error('hybrid-requires-nine-or-sixteen-static-targets')
    const base = calibrationProtocol(options.layout, options.margin)
    this.staticCount = ['continuous', 'continuousHeadAware'].includes(this.method) ? 0 : base.targets.length
    const motionTargets = Array.from({ length: MOTION_SEGMENTS }, (_, index) => Object.freeze({ id: `trajectory-${index + 1}`, point: Object.freeze({ x: .5, y: .5 }) }))
    this.protocol = this.purpose === 'validation' ? Object.freeze({ ...base, layout: 'validation', order: 'fixed-independent-six', targets: VALIDATION_TARGETS })
      : this.method === 'continuousHeadAware' ? this.adaptiveNatural ? adaptiveNaturalProtocol() : continuousHeadProtocol() : this.method === 'headAware' ? headAwareProtocol() : this.method === 'static' ? base : Object.freeze({ ...base, layout: this.method, order: this.method === 'hybrid' ? 'static-then-twelve-trajectory-blocks' : 'twelve-trajectory-blocks',
        targets: Object.freeze([...(this.method === 'hybrid' ? base.targets : []), ...motionTargets]) })
    this.requiredProfile = options.profile ?? 'full'
    if (this.headAware && this.requiredProfile !== 'full') throw new Error('head-aware-requires-full-profile')
    if (!(this.requiredProfile in FEATURE_PROFILES)) throw new Error('Unknown feature profile')
    this.timing = Object.freeze({ ...CALIBRATION_DEFAULTS, ...options.timing })
    if (!Object.values(this.timing).every(value => Number.isFinite(value) && value > 0)
      || !Number.isInteger(this.timing.minSamples) || this.timing.minSamples < 2
      || this.timing.minCoverageMs >= this.timing.collectionMs) throw new Error('Invalid provisional collection timing')
    this.summaries = this.protocol.targets.map(target => ({ targetId: target.id, accepted: 0, rejected: 0, coverageMs: 0, retries: 0, completed: false,
      historicalEligibleObservations: 0, rejectionDetails: {}, lastAttempt: null }))
  }
  protected clock(now: number) {
    if (!Number.isFinite(now) || now < 0 || now < this.lastNow) throw new Error('Invalid or decreasing session clock')
    if (this.method === 'continuousHeadAware' && this.lastNow !== -Infinity && !['idle', 'completed', 'cancelled', 'invalidated', 'insufficient-quality'].includes(this.phase)) {
      const elapsed = now - this.lastNow, bucket = this.timingBucket(now)
      this.timings[bucket] += elapsed
      const condition = this.target.headCondition ?? 'neutral'
      const row = this.conditionTimings[condition] ?? emptyTiming(); row[bucket] += elapsed; this.conditionTimings[condition] = row
      if (!['setup', 'rest'].includes(bucket)) this.activeElapsed += elapsed
    }
    this.lastNow = now
  }
  private timingBucket(now: number): TimingBucket {
    const eligible = !!this.quality && refreshFeatureStatus(this.quality, now, this.timing.maxAgeMs).profiles.full.eligible
    if (['preparing', 'reference-preparation'].includes(this.phase)) return 'setup'
    if (['paused', 'time-limit-rest'].includes(this.phase)) return 'rest'
    if (this.phase === 'head-instruction') return !eligible && this.referenceBound ? 'trackingInterruption' : this.headEvidence.achieved ? 'readiness' : 'guidance'
    if (this.phase === 'head-recovery') return eligible ? 'recovery' : 'trackingInterruption'
    if (this.phase === 'target-retry-required') return 'recovery'
    if (this.phase === 'settling') return 'settling'
    if (this.phase === 'collecting') return this.motionHolding || !eligible ? 'trackingInterruption' : 'collectionWall'
    return 'transition'
  }
  get headAware() { return ['headAware', 'continuousHeadAware'].includes(this.method) }
  get adaptiveCoverage() {
    const key = `${this.samples.length}:${Math.floor(this.pending.length / 10)}:${!!this.neutralHead}`
    if (!this.adaptiveCoverageCache || this.adaptiveCoverageCache.key !== key) this.adaptiveCoverageCache = { key, result: naturalCoverage([...this.samples, ...this.pending], this.neutralHead, this.directions) }
    return this.adaptiveCoverageCache.result
  }
  get guidanceCondition() { return this.adaptiveNatural && this.phase === 'head-instruction' && this.adaptiveHint ? this.adaptiveHint : this.target.headCondition ?? 'neutral' }
  adaptiveBlockers() {
    const coverage = continuousCoverage(this.pending)
    const quality = this.quality && refreshFeatureStatus(this.quality, this.lastNow, this.timing.maxAgeMs)
    return { sweep: this.targetIndex + 1, totalSweeps: this.protocol.targets.length, completedSweeps: this.summaries.filter(t => t.completed).length,
      retainedSamples: this.samples.length, eligibleSweepSamples: this.pending.length, missingSamples: Math.max(0, this.timing.minSamples - this.pending.length),
      missingSpanMs: Math.max(0, this.timing.minCoverageMs - this.coverage()), missingSpatialBins: Math.max(0, SMART_LIMITS.minSpatialBins - coverage.spatialBins),
      spatialBins: coverage.spatialBins, temporalQuartiles: [...coverage.temporalQuartiles],
      missingTemporalQuartileSamples: Object.fromEntries(coverage.temporalQuartiles.map((n, i) => [`quartile${i + 1}`, Math.max(0, SMART_LIMITS.minQuartileSamples - n)])),
      eyeRangeHorizontal: coverage.eyeRanges[0], eyeRangeVertical: coverage.eyeRanges[1], minimumEyeRange: SMART_LIMITS.minEyeRange,
      retries: this.summaries[this.targetIndex].retries, recoveryEvents: this.adaptiveRecoveryEvents, sweepRecoveryEvents: this.adaptiveSweepRecoveries,
      rejectedSweepObservations: this.summaries[this.targetIndex].rejected, rejectionCategories: { ...this.rejectionReasons }, rejectionDetails: { ...this.rejectionDetails },
      currentProfileEligibility: quality ? Object.fromEntries(Object.entries(quality.profiles).map(([name, status]) => [name, status.eligible])) : null,
      currentRejections: [...(quality?.reasons ?? [])], elapsedMs: Math.max(0, this.lastNow - this.startAt),
      collectionProgress: this.collectionDuration ? this.motionElapsed / this.collectionDuration : 0 }
  }
  private sweepSufficient() { return this.pending.length >= this.timing.minSamples && this.coverage() >= this.timing.minCoverageMs && continuousCoverage(this.pending).sufficient }
  autoCondition(condition = this.target.headCondition ?? 'neutral') { if (this.adaptiveNatural && condition === 'natural') return true; if (this.tracking?.mirroredInference && !['neutral', 'return-neutral'].includes(condition)) return false; return !/^(yaw|pitch)-/.test(condition) || this.directions.verified }
  get moving() { return this.purpose === 'training' && ['continuous', 'hybrid', 'continuousHeadAware'].includes(this.method) && this.targetIndex >= this.staticCount }
  get motionSegment() { return this.targetIndex - this.staticCount }
  get target() { const target = this.protocol.targets[this.targetIndex]; return this.moving ? { ...target, point: this.motionPoint } : target }
  get collectionDuration() { return this.moving && this.trajectory ? this.trajectory.durationMs / (this.method === 'continuousHeadAware' ? 1 : MOTION_SEGMENTS) : this.timing.collectionMs }
  /** Called by the existing surface animation loop. Timestamps are presentation estimates,
   * not photon timestamps. Invalid/stale features freeze movement and force fresh settling. */
  presentMotion(now: number) {
    this.clock(now)
    if (!this.moving || !this.trajectory || this.phase !== 'collecting') { this.motionLast = null; return }
    const quality = this.quality && refreshFeatureStatus(this.quality, now, this.timing.maxAgeMs)
    if (!quality?.profiles[this.requiredProfile].eligible || !quality.fresh) {
      this.motionHolding = true; this.motionWarmAt = null; this.motionLast = null; this.motionEpoch++; return
    }
    if (this.motionHolding) {
      this.motionWarmAt ??= now
      if (now - this.motionWarmAt < this.timing.settlingMs) { this.motionLast = null; return }
      this.motionHolding = false; this.motionEpoch++; this.motionLast = now
    }
    if (this.motionLast !== null && now - this.motionLast > 250) {
      this.motionHolding = true; this.motionWarmAt = null; this.motionLast = null; this.motionEpoch++; return
    }
    const previousProgressMs = this.motionElapsed
    this.motionElapsed = Math.min(this.collectionDuration, this.motionElapsed + (this.motionLast === null ? 0 : now - this.motionLast))
    this.presentedMs += this.motionElapsed - previousProgressMs
    this.motionLast = now
    this.motionPoint = this.trajectory.point(this.method === 'continuousHeadAware' ? this.motionElapsed / this.collectionDuration : (this.motionSegment + this.motionElapsed / this.collectionDuration) / MOTION_SEGMENTS)
    if(!this.strategyMetadata)this.motionHistory.record({ atMs: now, point: this.motionPoint, epoch: this.motionEpoch, segment: this.motionSegment, progress: this.motionElapsed / this.collectionDuration })
  }
  recordRenderedTarget(now:number,point:{x:number;y:number}){if(!this.moving||this.phase!=='collecting'||!this.strategyMetadata)return false;return this.motionHistory.record({atMs:now,point,epoch:this.motionEpoch,segment:this.motionSegment,progress:this.motionElapsed/this.collectionDuration})}
  get presentationId() { return `${this.id}:presentation-${this.presentationSequence}` }
  get windowStart() { return this.collectionStart }
  get pendingCount() { return this.pending.length }
  get active() { return !terminal.has(this.phase) }
  start(viewport: ViewportContext, tracking: CaptureContext, now: number) {
    this.clock(now)
    if (this.phase !== 'idle' || !viewport.valid || Math.min(viewport.width, viewport.height) * Math.min(this.protocol.margin, this.method === 'static' ? this.protocol.margin : .08) < 18) return false
    if (['continuous', 'hybrid', 'continuousHeadAware'].includes(this.method)) {
      const requested = this.method === 'continuousHeadAware' ? (this.pathVersion === 'm01a-efficient' ? efficientHeadTrajectory : continuousHeadTrajectory)(viewport.width, viewport.height, this.motionSpeed) : createTrajectory(viewport.width, viewport.height, this.motionSpeed)
      if (this.method === 'continuousHeadAware' && requested.durationMs > SMART_LIMITS.maxDurationMs) { this.reason = 'trajectory-too-long-for-bounded-protocol'; return false }
      this.trajectory = this.method === 'continuousHeadAware' ? { ...requested, durationMs: Math.max(requested.durationMs, SMART_LIMITS.minDurationMs) } : { ...requested, durationMs: Math.max(requested.durationMs, MOTION_SEGMENTS * (this.timing.minSamples * 100 + this.pursuitDelayMs! + 1000)) }
    }
    this.viewport = viewport; this.tracking = Object.freeze({ ...tracking }); this.startAt = now; this.phase = 'preparing'
    return true
  }
  prepare(now: number) { this.clock(now); if (this.phase === 'preparing') this.phase = 'reference-preparation' }
  begin(referenceId: string | null, now: number) {
    this.clock(now)
    if (this.phase !== 'reference-preparation' || (this.requiredProfile === 'full' && !referenceId)) return false
    if (this.adaptiveNatural && !this.neutralWindow.freshReference(now)) { this.reason = 'waiting-for-synchronized-stable-neutral-window'; return false }
    if (this.adaptiveNatural) this.neutralHead = Object.freeze([...this.neutralWindow.reference!])
    this.referenceId = referenceId; this.referenceBound = true; this.present(now); return true
  }
  private present(now: number) {
    if (this.adaptiveNatural && this.adaptiveRecoverySweep !== this.targetIndex) { this.adaptiveRecoverySweep = this.targetIndex; this.adaptiveSweepRecoveries = 0 }
    if (!this.adaptiveNatural) this.pending = [];
    this.attemptStartCount = this.pending.length; this.attemptRejected = 0; this.presentationSequence++; this.at = now; this.manualCondition = false; this.phase = this.headAware ? 'head-instruction' : 'target-presentation';
    if (this.adaptiveNatural) {
      const missing = this.adaptiveCoverage.conditions.filter(r => !r.covered && r.condition !== 'neutral' && r.directionVerified)
      this.adaptiveHint = this.targetIndex >= 5 && !this.summaries[this.targetIndex].retries ? missing.sort((a, b) => a.spatialBins - b.spatialBins || a.eligibleSamples - b.eligibleSamples)[0]?.condition ?? null : null
      this.phase = this.adaptiveHint ? 'head-instruction' : 'target-presentation'
    } this.reason = null
    this.currentDecision = { status: 'not-collecting', category: null, details: [] }
    if (this.moving && this.trajectory) { this.motionElapsed = 0; this.motionLast = null; this.motionWarmAt = null; this.motionHolding = false; this.motionEpoch++; this.motionPoint = this.trajectory.point(this.method === 'continuousHeadAware' ? 0 : this.motionSegment / MOTION_SEGMENTS) }
  }
  /** Required aggregate reference for explicitly authorized local model reuse. No samples. */
  get reuseNeutral(): readonly number[] | null { return this.neutralHead ? Object.freeze([...this.neutralHead]) : null }
  get neutralOrientation(): readonly number[] | null { return this.neutralHead ? Object.freeze(this.neutralHead.slice(0, 3)) : null }
  /** Separate pose recognition for guidance only. Original collection/confirmation gates below are unchanged. */
  headRotationReadiness(features: UnifiedFeatures, now: number, condition = this.target.headCondition ?? 'neutral') {
    if (!this.neutralHead || !/^(yaw|pitch)-|^(neutral|return-neutral)$/.test(condition)) return null
    const pose = features.groups.headPose, identity = features.metadata.identity, p = pose.identity
    const compatible = !!identity && !!p && !!this.tracking && sameContext(identity.context, this.tracking)
      && sameContext(p.context, identity.context) && p.frameId === identity.frameId && p.timestampMs === identity.timestampMs
      && p.mediaTimeSeconds === identity.mediaTimeSeconds && p.sessionId === identity.sessionId && p.revision === identity.revision
      && features.metadata.reference.id === this.referenceId
    const fresh = !!identity && Number.isFinite(now) && now >= identity.timestampMs && now - identity.timestampMs <= this.timing.maxAgeMs
    return rotationEvidence(compatible && fresh && pose.valid && pose.synchronized && pose.values ? this.adaptiveNatural ? neutralRelativeAngles(this.neutralHead.slice(0, 3), pose.values) : pose.values.map((n, i) => n - this.neutralHead![i]) : null, condition, this.directions)
  }
  headReadiness(features: UnifiedFeatures, now: number, condition = this.target.headCondition ?? 'neutral') {
    const quality = describeCalibrationFeatures(features, 'full', this.referenceId, now, this.timing.maxAgeMs)
    const compatible = !!features.metadata.identity && !!this.tracking && sameContext(features.metadata.identity.context, this.tracking) && features.metadata.reference.id === this.referenceId
    const evidence = this.adaptiveNatural ? condition === 'natural' ? { achieved: true, status: 'ready', reason: 'natural-movement-no-prescribed-head-condition', progress: 1 } : adaptiveEvidence(condition, headCalibrationVector(features), this.neutralHead, this.directions) : this.method === 'continuousHeadAware' ? observedHeadCondition(condition, headCalibrationVector(features), this.neutralHead, this.directions) : headConditionEvidence(condition, headCalibrationVector(features), this.neutralHead)
    const reason = !features.metadata.identity ? quality.reasons.join('; ') || 'no-current-observation' : !compatible ? 'Head reference or tracking context is incompatible. Cancel and prepare again.' : quality.reasons.join('; ')
    return reason ? { ...evidence, achieved: false, progress: 0, status: reason.includes('out-of-frame-landmark') ? 'face-outside' : 'tracking-unavailable', reason: `${reason.includes('out-of-frame-landmark') ? 'Keep the entire face inside the camera frame; move slightly farther away if needed.' : 'Tracking temporarily unavailable or incompatible. Wait for fresh valid Full-profile observations; cancel and prepare again if the context changed.'} Exact blocker: ${reason}` }
      : evidence
  }
  restartHeadCondition(now: number) {
    this.clock(now)
    if (!this.headAware || !['head-instruction', 'head-recovery', 'target-retry-required'].includes(this.phase)) return
    if (this.method === 'continuousHeadAware' && this.summaries[this.targetIndex].retries >= SMART_LIMITS.maxRetries) { this.insufficient(now, 'condition-retry-limit'); return }
    this.summaries[this.targetIndex].retries++; this.present(now)
  }
  confirmHeadCondition(features: UnifiedFeatures, now: number, facilitatorConfirmed = true) {
    this.clock(now)
    if (!this.headAware || this.phase !== 'head-instruction') return false
    if (this.adaptiveNatural) {
      const ready = this.headReadiness(features, now, 'natural')
      if (!ready.achieved || !this.headReadiness(features, now, this.guidanceCondition).achieved && now - this.at < 5000) { this.reason = ready.achieved ? 'optional-movement-guidance-in-progress' : ready.reason; return false }
      this.adaptiveGuidanceHistory.push({ sweep: this.motionSegment + 1, condition: this.guidanceCondition, outcome: this.headReadiness(features, now, this.guidanceCondition).achieved ? 'observed-at-transition-not-coverage-credit' : 'bounded-guidance-ended-movement-unmet' })
      this.phase = 'target-presentation'; this.reason = null; return true
    }
    if (this.method === 'continuousHeadAware' && !this.autoCondition() && !facilitatorConfirmed) { this.reason = 'facilitator-direction-confirmation-required'; return false }
    if (!features.metadata.identity) { this.headEvidence = this.headReadiness(features, now); this.reason = this.headEvidence.reason; return false }
    if (!this.tracking || !sameContext(features.metadata.identity.context, this.tracking) || features.metadata.reference.id !== this.referenceId) { this.invalidate('head-aware-confirmation-context-mismatch', now); return false }
    const quality = describeCalibrationFeatures(features, 'full', this.referenceId, now, this.timing.maxAgeMs)
    this.quality = quality
    this.headEvidence = this.headReadiness(features, now)
    if (!quality.profiles.full.eligible || !this.headEvidence.achieved) { this.reason = this.headEvidence.reason; return false }
    const vector = headCalibrationVector(features)
    if (!this.neutralHead && this.target.headCondition === 'neutral' && vector) this.neutralHead = Object.freeze([...vector])
    const evidence = this.method === 'continuousHeadAware' ? observedHeadCondition(this.target.headCondition!, vector, this.neutralHead, this.directions) : headConditionEvidence(this.target.headCondition!, vector, this.neutralHead)
    if (!evidence.achieved) { this.reason = evidence.reason; return false }
    this.manualCondition = facilitatorConfirmed; this.phase = 'target-presentation'; this.reason = null; return true
  }
  /** UI-only recovery hold. Active recovery time and all original eligibility
   * checks remain in force; samples cannot be collected until a target repaint. */
  holdHeadRecovery(now: number) {
    this.clock(now)
    if (this.method !== 'continuousHeadAware' || !['head-recovery', 'target-presentation'].includes(this.phase)) return false
    this.phase = 'head-recovery'; this.motionHolding = true; this.motionLast = null; this.motionWarmAt = null
    return true
  }
  resumeHeadRecovery(now: number) {
    this.clock(now)
    const source = this.quality?.source
    if (this.phase !== 'head-recovery' || !this.quality?.profiles.full.eligible || !this.headEvidence.achieved || !source
      || source.timestampMs > now || now - source.timestampMs > this.timing.maxAgeMs || !this.autoCondition()) return false
    this.presentationSequence++; this.phase = 'target-presentation'; this.at = now
    return true
  }
  /** UI acknowledges a painted presentation; settling never starts before this acknowledgement. */
  presented(id: string, now: number) {
    this.clock(now)
    if (this.phase !== 'target-presentation' || id !== this.presentationId) return
    this.at = now; this.phase = 'settling'
  }
  tick(now: number) {
    this.clock(now)
    if (this.adaptiveNatural && this.active) {
      if (now - this.startAt >= ADAPTIVE_SESSION_LIMITS.maxElapsedMs) { this.insufficient(now, 'adaptive-total-session-limit'); return }
      if (this.invalidSince !== null && now - this.invalidSince >= ADAPTIVE_SESSION_LIMITS.maxInvalidMs) { this.insufficient(now, 'adaptive-persistent-invalid-full-profile'); return }
      if (this.adaptiveSweepRecoveries >= ADAPTIVE_SESSION_LIMITS.maxRecoveryEvents) { this.insufficient(now, 'adaptive-repeated-tracking-recovery-limit'); return }
    }
    if (this.phase === 'time-limit-rest' && this.restAt !== null && now - this.restAt >= CONTINUATION.retentionMs) { this.invalidate('continuation-retention-expired', now); return }
    if (this.method === 'continuousHeadAware' && this.active) {
      if (this.activeElapsed >= SMART_LIMITS.maxActiveMs + this.extensions * CONTINUATION.extensionMs && !this.summaries.every(t => t.completed)) {
        this.finishPartialWindow(now); this.pending = []; this.motionHistory.clear(); this.motionLast = null; this.phase = 'time-limit-rest'; this.restAt = now; this.reason = 'active-duration-limit-completed-samples-retained'
        return
      }
    }
    if (this.headAware && ['settling', 'collecting'].includes(this.phase)
      && (!this.quality || !refreshFeatureStatus(this.quality, now, this.timing.maxAgeMs).profiles.full.eligible)) {
      if (this.phase === 'collecting') { this.recordAttempt(this.adaptiveNatural ? 'retained-on-stale-head-tracking' : 'discarded-on-stale-head-tracking'); this.collectedMs += Math.min(now - this.collectionStart, this.collectionDuration) }
      if (this.method !== 'continuousHeadAware') this.pending = [];
      this.motionHolding = true; this.motionLast = null; this.motionWarmAt = null; this.motionEpoch++;
      this.phase = 'head-recovery'; if (this.adaptiveNatural) { this.adaptiveRecoveryEvents++; this.adaptiveSweepRecoveries++; this.invalidSince ??= now } this.reason = 'stale-or-invalid-observation'; return
    }
    if (this.phase === 'settling' && now >= this.at + this.timing.settlingMs) {
      // Start at the actual transition, not a theoretical deadline missed by a background tab.
      this.collectionStart = now; this.phase = 'collecting'; if (this.method === 'continuousHeadAware' && this.motionHolding) this.motionWarmAt = now - this.timing.settlingMs
    } else if (this.phase === 'collecting' && (this.moving ? this.motionElapsed >= this.collectionDuration || this.adaptiveNatural && this.summaries[this.targetIndex].retries > 0 && this.sweepSufficient() : now >= this.collectionStart + this.collectionDuration)) {
      this.collectedMs += this.collectionDuration
      const coverage = this.coverage()
      if (this.pending.length >= this.timing.minSamples && coverage >= this.timing.minCoverageMs && (this.method !== 'continuousHeadAware' || continuousCoverage(this.pending).sufficient)) {
        const summary = this.summaries[this.targetIndex]
        this.recordAttempt('accepted')
        this.samples.push(...this.pending); summary.accepted = this.pending.length; summary.coverageMs = coverage; summary.completed = true
        this.pending = []; this.phase = 'target-accepted'
      } else { this.recordAttempt('retry-required'); if (!this.adaptiveNatural) this.pending = []; this.phase = 'target-retry-required'; this.reason = 'insufficient-eligible-observations-or-time-coverage' }
    } else if (this.phase === 'target-accepted') {
      if (this.targetIndex === this.protocol.targets.length - 1) { this.phase = 'completed'; this.endedAt = now }
      else { const wasMoving = this.moving; this.targetIndex++; this.present(now); if (wasMoving && this.moving && this.method !== 'continuousHeadAware') { this.phase = 'collecting'; this.collectionStart = now } }
    }
  }
  private coverage() { return this.pending.length > 1 ? this.pending[this.pending.length - 1].metadata.identity.timestampMs - this.pending[0].metadata.identity.timestampMs : 0 }
  private recordAttempt(outcome: string) {
    this.summaries[this.targetIndex].lastAttempt = { presentationId: this.presentationId, outcome, eligibleObservations: this.adaptiveNatural ? this.pending.length - this.attemptStartCount : this.pending.length,
      rejected: this.attemptRejected, coverageMs: this.coverage() }
  }
  checkContext(viewport: ViewportContext, tracking: CaptureContext | null, referenceId: string | null, running: boolean, now: number) {
    this.clock(now)
    if (this.phase === 'idle' || this.phase === 'cancelled' || this.phase === 'invalidated' || this.phase === 'insufficient-quality') return
    if (!this.viewport || !compatibleViewportContexts(this.viewport, viewport)) this.invalidate('viewport-context-changed', now)
    else if (!running || !tracking || !this.tracking || !sameContext(this.tracking, tracking)) this.invalidate('camera-or-tracking-context-changed', now)
    else if (this.referenceBound && this.referenceId !== referenceId) this.invalidate('head-reference-changed', now)
  }
  observe(features: UnifiedFeatures, viewport: ViewportContext, now: number, holdRecoveryPresentation = false) {
    this.clock(now)
    if (this.phase === 'time-limit-rest' && (features.schema !== GAZE_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.eye !== FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPosition !== HEAD_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPose !== HEAD_POSE_SCHEMA_VERSION)) { this.invalidate('feature-schema-changed', now); return }
    if (this.phase === 'time-limit-rest') { this.checkContext(viewport, features.metadata.identity?.context ?? this.tracking, features.metadata.reference.id, true, now); return }
    if (this.phase === 'idle' || this.phase === 'cancelled' || this.phase === 'invalidated' || this.phase === 'insufficient-quality') return
    this.quality = describeCalibrationFeatures(features, this.requiredProfile, this.referenceBound ? this.referenceId : features.metadata.reference.id, now, this.timing.maxAgeMs)
    if (this.adaptiveNatural) { if (this.quality.profiles.full.eligible) this.invalidSince = null; else this.invalidSince ??= now }
    if (this.moving && !this.quality.profiles[this.requiredProfile].eligible) { this.motionHolding = true; this.motionWarmAt = null; this.motionLast = null; this.motionEpoch++ }
    if (this.adaptiveNatural && this.phase === 'reference-preparation') {
      const identity = features.metadata.identity
      const key = identity ? `${identity.sessionId}:${identity.revision}:${features.metadata.reference.id}` : null
      if (key !== this.neutralWindowKey) { this.neutralWindow.clear(); this.neutralWindowKey = key }
      const compatible = !!identity && !!this.tracking && sameContext(identity.context, this.tracking) && this.quality.reference.available && this.quality.reference.compatible
      this.neutralWindow.add(identity?.frameId ?? -1, identity?.timestampMs ?? now, compatible && this.quality.profiles.full.eligible ? headCalibrationVector(features) : null)
    }
    if (this.headAware) {
      if (this.referenceBound && features.metadata.identity && (!this.tracking || !sameContext(features.metadata.identity.context, this.tracking) || features.metadata.reference.id !== this.referenceId)) { this.invalidate('head-aware-observation-context-mismatch', now); return }
      const evidence = this.headReadiness(features, now)
      this.headEvidence = evidence
      const ready = this.quality.profiles.full.eligible && evidence.achieved && (this.method !== 'continuousHeadAware' || this.autoCondition() || this.manualCondition)
      if (this.method === 'continuousHeadAware' && this.active && this.referenceBound && this.phase !== 'paused' && features.metadata.identity && features.metadata.identity.frameId !== this.budgetFrame) { this.observedFrames++; if (this.adaptiveNatural) for (const name of Object.keys(this.adaptiveProfileFrames) as FeatureProfile[]) this.adaptiveProfileFrames[name] += Number(this.quality.profiles[name].eligible); if (this.quality.profiles.full.eligible) this.trackingEligibleFrames++; if (ready) this.eligibleFrames++; this.budgetFrame = features.metadata.identity.frameId }
      if (this.phase === 'head-recovery' && ready && !holdRecoveryPresentation) { this.at = now; this.phase = 'settling'; this.reason = 'fresh-compatible-condition-restored-settling' }
      else if (['settling', 'collecting'].includes(this.phase) && !ready) {
        if (this.phase === 'collecting') {
          const detail = this.quality.reasons[0] ?? evidence.reason
          this.rejectionReasons['head-condition-or-tracking-loss'] = (this.rejectionReasons['head-condition-or-tracking-loss'] ?? 0) + 1
          this.rejectionDetails[detail] = (this.rejectionDetails[detail] ?? 0) + 1
          this.summaries[this.targetIndex].rejected++; this.attemptRejected++; this.recordAttempt(this.adaptiveNatural ? 'retained-on-head-recovery' : 'discarded-on-head-recovery')
          this.collectedMs += Math.min(now - this.collectionStart, this.timing.collectionMs)
        }
        if (this.method !== 'continuousHeadAware') this.pending = [];
        this.motionHolding = true; this.motionLast = null; this.motionWarmAt = null; this.motionEpoch++;
        this.phase = this.method === 'continuousHeadAware' && !this.autoCondition() ? 'head-instruction' : 'head-recovery';
        if (this.adaptiveNatural) { this.adaptiveRecoveryEvents++; this.adaptiveSweepRecoveries++ }
        if (this.method === 'continuousHeadAware') this.manualCondition = false
        this.reason = this.quality.reasons.join('; ') || evidence.reason
      }
    }
    const qualityFrame = this.quality.source
    const qualityKey = qualityFrame ? `${qualityFrame.sessionId}:${qualityFrame.revision}:${qualityFrame.frameId}:${qualityFrame.timestampMs}` : null
    if (this.quality.profiles[this.requiredProfile].eligible) this.consecutiveInvalid = 0
    else if (!qualityKey) this.consecutiveInvalid = null
    else if (qualityKey !== this.lastQualityFrame) this.consecutiveInvalid = (this.consecutiveInvalid ?? 0) + 1
    this.lastQualityFrame = qualityKey
    this.currentDecision = { status: this.phase === 'collecting' ? 'evaluating' : 'not-collecting', category: null, details: this.quality.reasons }
    if (features.schema !== GAZE_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.eye !== FEATURE_SCHEMA_VERSION
      || features.metadata.componentSchemas.headPosition !== HEAD_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPose !== HEAD_POSE_SCHEMA_VERSION) {
      this.invalidate('feature-schema-changed', now); return
    }
    if (holdRecoveryPresentation || this.phase !== 'collecting') return
    const reject = (reason: string) => {
      this.summaries[this.targetIndex].rejected++; this.attemptRejected++; this.rejectionReasons[reason] = (this.rejectionReasons[reason] ?? 0) + 1
      const details = [...new Set([...(this.quality?.reasons ?? []), ...(reason === 'invalid-required-profile' && this.quality?.reasons.length ? [] : [reason])])]
      for (const detail of details) {
        this.rejectionDetails[detail] = (this.rejectionDetails[detail] ?? 0) + 1
        const target = this.summaries[this.targetIndex]; target.rejectionDetails[detail] = (target.rejectionDetails[detail] ?? 0) + 1
      }
      this.lastRejection = { category: reason, details, targetId: this.target.id, presentationId: this.presentationId, frameId: features.metadata.identity?.frameId ?? null }
      this.currentDecision = { status: 'rejected', category: reason, details }
    }
    if (!this.viewport || !compatibleViewportContexts(this.viewport, viewport)) { this.invalidate('viewport-context-changed', now); return }
    const identity = features.metadata.identity
    if (!identity) { reject('tracking-loss-or-invalid-identity'); return }
    if (!this.tracking || !sameContext(identity.context, this.tracking) || identity.sessionId !== this.tracking.sessionId || identity.revision !== this.tracking.revision) { this.invalidate('observation-context-changed', now); return }
    if (features.metadata.reference.id !== this.referenceId) { this.invalidate('head-reference-changed', now); return }
    const key = `${identity.sessionId}:${identity.revision}:${identity.frameId}`
    if (this.seen.has(key)) { reject('duplicate-frame'); return }
    this.seen.add(key)
    if (!Number.isSafeInteger(identity.frameId) || identity.frameId < 0 || !Number.isFinite(identity.timestampMs)
      || !Number.isFinite(identity.mediaTimeSeconds) || identity.mediaTimeSeconds < 0 || identity.timestampMs > now || now - identity.timestampMs > this.timing.maxAgeMs) { reject('stale-or-invalid-observation'); return }
    if (identity.timestampMs < this.collectionStart || (!this.moving && (identity.timestampMs >= this.collectionStart + this.collectionDuration
      || now >= this.collectionStart + this.collectionDuration))) { reject('outside-collection-window'); return }
    if (this.pending.length && identity.timestampMs <= this.pending[this.pending.length - 1].metadata.identity.timestampMs) { reject('out-of-order-observation'); return }
    if (!features.metadata.openEyeGuard) { reject('provisional-open-eye-guard'); return }
    const profiles: Partial<Record<FeatureProfile, { order: readonly string[]; vector: readonly number[]; referenceId: string | null }>> = {}
    for (const name of Object.keys(FEATURE_PROFILES) as FeatureProfile[]) {
      const profile = features.profiles[name], definition = FEATURE_PROFILES[name]
      const groups = name === 'eyeOnly' ? [features.groups.eye] : name === 'eyeRotation' ? [features.groups.eye, features.groups.headPose] : Object.values(features.groups)
      const identitiesMatch = groups.every(group => group.geometryValid && group.valid && group.synchronized && group.identity
        && group.identity.frameId === identity.frameId && group.identity.timestampMs === identity.timestampMs
        && group.identity.sessionId === identity.sessionId && group.identity.revision === identity.revision
        && group.identity.mediaTimeSeconds === identity.mediaTimeSeconds && sameContext(group.identity.context, identity.context))
      if (identitiesMatch && profile.available && profile.provisionalCalibrationSuitable && profile.vector?.length === definition.dimension
        && profile.vector.every(Number.isFinite) && profile.order.join('|') === definition.order.join('|')
        && (name !== 'full' || (!!this.referenceId && profile.referenceId === this.referenceId))) {
        profiles[name] = Object.freeze({ order: Object.freeze([...definition.order]), vector: Object.freeze([...profile.vector]), referenceId: name === 'full' ? this.referenceId : null })
      }
    }
    if (!profiles[this.requiredProfile]) { reject('invalid-required-profile'); return }
    let label = this.target.point, presentedAtMs = this.at, labelTimeMs = identity.timestampMs, trajectoryProgress: number | undefined
    if (this.moving) {
      if (this.motionHolding) { reject('motion-recovery-settling'); return }
      const presented = this.motionHistory.at(identity.timestampMs, this.pursuitDelayMs!, this.motionEpoch, this.motionSegment)
      if (!presented) { reject('motion-presentation-transition-or-unavailable'); return }
      if (identity.timestampMs - this.lastMotionSample < 100) { reject('motion-temporal-thinning'); return }
      trajectoryProgress = presented.progress; label = presented.point; presentedAtMs = presented.atMs; labelTimeMs = identity.timestampMs - this.pursuitDelayMs!
      if (reservedForValidation(label)) { reject('independent-validation-reserved-region'); return }
      this.lastMotionSample = identity.timestampMs
    }
    const css = normalizedToCss(label, viewport.width, viewport.height)
    if (!css.valid) { this.invalidate('invalid-target-coordinates', now); return }
    this.pending.push(Object.freeze({ schema: CALIBRATION_SAMPLE_SCHEMA,
      metadata: Object.freeze({ sessionId: this.id, targetId: this.target.id, presentationId: this.presentationId,
        targetNormalized: Object.freeze({ ...label }), targetCss: Object.freeze(css.value), viewportId: viewport.id, viewportRevision: viewport.revision,
        identity: Object.freeze({ ...identity, context: Object.freeze({ ...identity.context }) }), featureSchema: features.schema,
        componentSchemas: Object.freeze({ ...features.metadata.componentSchemas }), referenceId: this.referenceId,
        allProfilesEligible: !!profiles.eyeOnly && !!profiles.eyeRotation && !!profiles.full, geometryValid: true, openEyeGuard: true,
        provenance: Object.freeze({ ...(this.strategyMetadata?{strategyId:this.strategyMetadata.id}:{}),source: this.purpose === 'validation' ? 'validation' : this.method === 'headAware' ? 'head-aware' : this.moving ? 'continuous' : 'static', segment: this.moving ? this.motionSegment : null, presentedAtMs, labelTimeMs, pursuitDelayMs: this.moving ? this.pursuitDelayMs : null, ...(this.headAware ? { headCondition: this.target.headCondition } : {}), ...(this.method === 'continuousHeadAware' ? { trajectoryProgress, conditionSupport: this.adaptiveNatural ? 'observed-natural-not-directed' : this.autoCondition() ? 'signed-relative-or-neutral' : 'magnitude-and-facilitator-direction' } : {}) }) }),
      profiles: Object.freeze(profiles) }))
    this.historicalEligible++; this.summaries[this.targetIndex].historicalEligibleObservations++
    this.currentDecision = { status: 'accepted', category: null, details: [] }
  }
  pause(now: number) {
    this.clock(now)
    if (!this.active || this.phase === 'paused' || ['preparing', 'reference-preparation'].includes(this.phase)) return
    if (this.phase === 'collecting') this.collectedMs += this.moving ? this.motionElapsed : Math.min(now - this.collectionStart, this.collectionDuration)
    if (['collecting', 'settling', 'target-presentation'].includes(this.phase)) this.recordAttempt('paused')
    if (!this.adaptiveNatural) this.pending = [];
    this.phase = 'paused'; this.reason = this.adaptiveNatural ? 'compatible-sweep-samples-retained-during-pause' : 'current-attempt-discarded'
  }
  resume(now: number) { this.clock(now); if (this.phase === 'paused') { if (this.summaries[this.targetIndex].completed) this.phase = 'target-accepted'; else { if (this.adaptiveNatural && this.summaries[this.targetIndex].retries >= ADAPTIVE_SESSION_LIMITS.maxRetriesPerSweep) { this.insufficient(now, 'adaptive-sweep-retry-limit'); return } this.summaries[this.targetIndex].retries++; this.present(now) } } }
  retry(now: number) { this.clock(now); if (this.phase === 'target-retry-required') { if (this.method === 'continuousHeadAware' && this.summaries[this.targetIndex].retries >= SMART_LIMITS.maxRetries) { this.insufficient(now, 'condition-retry-limit'); return } this.summaries[this.targetIndex].retries++; this.present(now) } }
  cancel(now: number) { this.clock(now); this.finishPartialWindow(now); this.clear(); this.phase = 'cancelled'; this.reason = 'user-cancelled'; this.endedAt = now }
  invalidate(reason: string, now: number) { this.clock(now); this.finishPartialWindow(now); this.clear(); this.phase = 'invalidated'; this.reason = reason; this.endedAt = now }
  private finishPartialWindow(now: number) {
    if (this.phase === 'collecting') this.collectedMs += this.moving ? this.motionElapsed : Math.min(now - this.collectionStart, this.collectionDuration)
    if (['collecting', 'settling', 'target-presentation'].includes(this.phase)) this.recordAttempt('discarded-on-session-end')
  }
  continueMissing(viewport: ViewportContext, tracking: CaptureContext | null, features: UnifiedFeatures, running: boolean, now: number) {
    this.clock(now)
    this.checkContext(viewport, tracking, features.metadata.reference.id, running, now)
    if (this.phase !== 'time-limit-rest') return false
    if (this.restAt === null || now - this.restAt >= CONTINUATION.retentionMs) { this.invalidate('continuation-retention-expired', now); return false }
    if (this.extensions >= CONTINUATION.maxExtensions) { this.reason = 'continuation-limit-reached'; return false }
    if (features.schema !== GAZE_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.eye !== FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPosition !== HEAD_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPose !== HEAD_POSE_SCHEMA_VERSION) { this.invalidate('feature-schema-changed', now); return false }
    const quality = describeCalibrationFeatures(features, 'full', this.referenceId, now, this.timing.maxAgeMs)
    if (!features.metadata.identity || !tracking || !sameContext(features.metadata.identity.context, tracking) || !quality.profiles.full.eligible) { this.reason = 'fresh-compatible-full-features-required-for-continuation'; return false }
    this.extensions++; this.targetIndex = this.summaries.findIndex(t => !t.completed)
    if (this.targetIndex < 0) throw new Error('incomplete-continuation-without-missing-condition')
    this.restAt = null; this.present(now); return true
  }
  insufficient(now: number, reason: string) { this.clock(now); if (this.adaptiveNatural && this.phase !== 'insufficient-quality') this.adaptiveFailure = this.adaptiveBlockers(); this.finishPartialWindow(now); this.clear(); this.phase = 'insufficient-quality'; this.reason = reason; this.endedAt = now }
  private clear() { this.samples = []; this.pending = []; this.seen.clear(); this.motionHistory.clear(); this.motionLast = null; this.neutralHead = null; this.neutralWindow.clear(); this.adaptiveCoverageCache = null }
  /** Call only while completed context remains compatible. Consumers must also clear derived data on invalidation. */
  getCompletedSamples(): readonly CalibrationSample[] { return this.phase === 'completed' ? Object.freeze([...this.samples]) : Object.freeze([]) }
  compatibleViewport(viewport: ViewportContext): boolean { return !!this.viewport && compatibleViewportContexts(this.viewport, viewport) }
  summary() {
    const quality = this.quality ? refreshFeatureStatus(this.quality, this.lastNow, this.timing.maxAgeMs) : null
    const currentReasons = quality?.reasons.length ? quality.reasons : this.currentDecision.status === 'rejected' && this.phase === 'collecting' ? this.currentDecision.details : []
    const profileCounts = { eyeOnly: 0, eyeRotation: 0, full: 0, allThree: 0 }
    for (const sample of this.samples) {
      for (const name of Object.keys(FEATURE_PROFILES) as FeatureProfile[]) if (sample.profiles[name]) profileCounts[name]++
      if (sample.metadata.allProfilesEligible) profileCounts.allThree++
    }
    return { adaptive: this.adaptiveNatural ? { protocol: ADAPTIVE_PROTOCOL, sessionLimits: ADAPTIVE_SESSION_LIMITS, progression: this.adaptiveFailure ?? this.adaptiveBlockers(), terminationReason: this.phase === 'insufficient-quality' ? this.reason : null, neutralAcquisition: this.neutralWindow.progress, coverage: this.adaptiveCoverage, observedProfileEligibility: { ...this.adaptiveProfileFrames }, subsystemStatus: quality ? { faceVisibility: quality.anchorReason ?? 'visible-observation', eyeGeometryValid: quality.groups.eye.valid, headPositionValid: quality.groups.headPosition.valid, headPoseValid: quality.groups.headPose.valid, gazeSampleEligible: quality.profiles.full.eligible, referenceCompatible: quality.reference.compatible } : null, guidanceHistory: this.adaptiveGuidanceHistory.map(r => ({ ...r })), recoveryEvents: this.adaptiveRecoveryEvents, optionalHint: this.adaptiveHint, readiness: this.phase !== 'completed' ? 'insufficient-calibration' : 'limited-head-movement-coverage', robustness: 'Not established; requires sufficient coverage and independent head-movement validation.', usabilityTargetMs: '60000-120000; not guaranteed' } : null, timingAudit: this.method === 'continuousHeadAware' ? { bucketsMs: { ...this.timings }, perCondition: Object.entries(this.conditionTimings).map(([condition, bucketsMs]) => ({ condition, bucketsMs: { ...bucketsMs } })), trajectoryPresentedMs: this.presentedMs, plannedMovementMsPerCondition: this.trajectory?.durationMs ?? null, nominalMinimumTrainingMs: this.trajectory ? this.protocol.targets.length * (this.trajectory.durationMs + this.timing.settlingMs + 500) : null, activeBudgetUsedMs: this.activeElapsed, meaning: 'Exclusive observed lifecycle wall times; trajectoryPresentedMs measures actual target advance, not eligible fixation. Readiness uses the last observed status; not a retrospective physical diagnosis.' } : null, continuousHead: this.method === 'continuousHeadAware' ? { pathVersion: this.pathVersion, continuation: { extensionsUsed: this.extensions, maximumExtensions: CONTINUATION.maxExtensions, extensionMs: CONTINUATION.extensionMs, retentionMs: CONTINUATION.retentionMs, canContinue: this.phase === 'time-limit-rest' && this.extensions < CONTINUATION.maxExtensions, missingConditions: this.summaries.flatMap((t, i) => t.completed ? [] : [this.adaptiveNatural ? this.protocol.targets[i].id : this.protocol.targets[i].headCondition]), retainedCompletedSamples: this.samples.length }, limits: SMART_LIMITS, activeDurationMs: this.activeElapsed, poseDirections: this.directions, trackingObservations: this.observedFrames, conditionEligibleObservations: this.eligibleFrames, trackingEligibleObservations: this.trackingEligibleFrames, availability: this.observedFrames ? this.trackingEligibleFrames / this.observedFrames : null, conditionAvailability: this.observedFrames ? this.eligibleFrames / this.observedFrames : null, currentCoverage: continuousCoverage(this.pending), completedConditions: this.adaptiveNatural ? [] : this.summaries.filter(t => t.completed).map(t => this.protocol.targets.find(p => p.id === t.targetId)?.headCondition) } : null, headAware: this.headAware ? { conditionObserved: this.adaptiveNatural ? null : this.headEvidence.achieved, observationReason: quality?.reasons[0] ?? this.headEvidence.reason, condition: this.target.headCondition, instruction: this.target.instruction, thresholds: HEAD_CALIBRATION_LIMITS, neutralBaselineAvailable: !!this.neutralHead, physicalDirectionRequiresManualConfirmation: this.method !== 'continuousHeadAware' || !this.autoCondition() } : null, method: this.method, purpose: this.purpose, motion: ['static', 'headAware'].includes(this.method) ? null : { speedPxPerSecond: this.motionSpeed, effectiveSpeedPxPerSecond: this.trajectory ? this.trajectory.lengthCssPx / this.trajectory.durationMs * 1000 : null, pursuitDelayMs: this.pursuitDelayMs, delayValidated: false, segment: this.moving ? this.motionSegment + 1 : null, segments: this.method === 'continuousHeadAware' ? this.protocol.targets.length : MOTION_SEGMENTS, holding: this.motionHolding, progress: this.moving ? this.motionElapsed / this.collectionDuration : 0, temporalThinningMs: 100 }, sessionId: this.id, status: this.phase, reason: this.reason, protocol: this.protocol, requiredProfile: this.requiredProfile,
      completedTargets: this.summaries.filter(target => target.completed).length, totalTargets: this.summaries.length,
      acceptedObservations: this.samples.length, pendingObservations: this.pending.length, rejectedObservations: this.summaries.reduce((sum, target) => sum + target.rejected, 0),
      rejectionReasons: { ...this.rejectionReasons }, rejectionDetails: { ...this.rejectionDetails }, profileCounts,
      targets: this.summaries.map(target => ({ ...target, rejectionDetails: { ...target.rejectionDetails }, lastAttempt: target.lastAttempt ? { ...target.lastAttempt } : null })),
      retainedTrainingSamples: this.samples.length, retainedPendingSamples: this.pending.length, retainedTotalSamples: this.samples.length + this.pending.length,
      trainingSamplesAvailable: this.phase === 'completed' ? this.samples.length : 0,
      historicalCollection: { eligibleObservations: this.historicalEligible, committedTargetSamples: this.summaries.reduce((sum, target) => sum + target.accepted, 0),
        discardedEligibleObservations: this.historicalEligible - this.samples.length - this.pending.length },
      statisticsMeaning: 'acceptedObservations is currently retained completed-target samples; target accepted and historicalCollection are historical counters. Cancel/invalidate clear all numerical samples.',
      observationDiagnostics: quality ? { ...quality, ageMs: quality.source ? Math.max(0, this.lastNow - quality.source.timestampMs) : null,
        consecutiveInvalidObservations: this.consecutiveInvalid, currentReasons, currentDecision: { ...this.currentDecision, details: [...this.currentDecision.details] },
        guidance: calibrationRecoveryGuidance(currentReasons, this.phase) } : null,
      lastRejection: this.lastRejection ? { ...this.lastRejection, details: [...this.lastRejection.details] } : null,
      currentTarget: { id: this.target.id, number: this.targetIndex + 1, presentationId: this.presentationId, retries: this.summaries[this.targetIndex].retries,
        eligibleObservations: this.pending.length, rejectedInAttempt: this.attemptRejected, lastAttempt: this.summaries[this.targetIndex].lastAttempt ? { ...this.summaries[this.targetIndex].lastAttempt! } : null },
      retries: this.summaries.reduce((sum, target) => sum + target.retries, 0), collectionDurationMs: this.method === 'continuousHeadAware' ? this.presentedMs : this.collectedMs + (this.phase === 'collecting' ? (this.moving ? this.motionElapsed : Math.min(this.lastNow - this.collectionStart, this.collectionDuration)) : 0),
      elapsedMs: this.viewport ? (this.endedAt ?? this.lastNow) - this.startAt : 0,
      pendingCoverageMs: this.coverage(), thresholds: this.timing, labels: 'Intended targets; fixation not independently verified; thresholds provisional' }
  }
  report() { return JSON.stringify(this.summary(), null, 2) }
}
