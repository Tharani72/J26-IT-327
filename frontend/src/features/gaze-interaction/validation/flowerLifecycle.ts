import type { GazeHeadValidation } from './gazeHeadValidation'

export const FLOWER_LIFECYCLE_LIMITS = Object.freeze({ totalMs: 60000, windowMs: 15000, waitMs: 6000, maxAttempts: 3 })
/** Lifecycle only: never predicts, changes sample eligibility, fits, or acquires a camera. */
export class FlowerLifecycle {
  private started: number
  private windowAt: number
  private phaseAt: number
  private previousTick: number
  private token = ''
  private phase = ''
  private windowNumber = 0
  private largestTickGapMs = 0
  private transitions = 0
  private retries = 0
  private blockingReason = 'waiting-for-positioning'
  private lastObservationAgeMs: number | null = null
  private freshObservation = false
  private processingFps: number | null = null
  constructor(now: number) { this.started = this.windowAt = this.phaseAt = this.previousTick = now }
  tick(validation: GazeHeadValidation, now: number, evidence: { ageMs: number | null; fresh: boolean; reason: string; allowAdvance?: boolean; processingFps?: number }) {
    if (!Number.isFinite(now) || now < this.previousTick) throw Error('invalid-flower-lifecycle-clock')
    this.largestTickGapMs = Math.max(this.largestTickGapMs, now - this.previousTick); this.previousTick = now
    const snapshot = validation.snapshot()
    if (snapshot.number !== this.windowNumber) { this.windowNumber = snapshot.number; this.windowAt = now }
    if (this.token !== validation.presentationToken || this.phase !== snapshot.phase) { this.token = validation.presentationToken; this.phase = snapshot.phase; this.phaseAt = now; this.transitions++ }
    this.lastObservationAgeMs = evidence.ageMs !== null && Number.isFinite(evidence.ageMs) ? Math.max(0, evidence.ageMs) : null
    this.freshObservation = evidence.fresh; this.blockingReason = evidence.fresh ? evidence.reason : 'no-fresh-tracking-observations'
    this.processingFps = evidence.processingFps !== undefined && Number.isFinite(evidence.processingFps) ? evidence.processingFps : null
    if (['completed', 'failed', 'cancelled', 'invalidated'].includes(validation.phase)) return
    if (now - this.started >= FLOWER_LIFECYCLE_LIMITS.totalMs) { validation.fail(now, 'adaptive-independent-validation-timeout'); return }
    if (now - this.windowAt >= FLOWER_LIFECYCLE_LIMITS.windowMs) { validation.fail(now, 'flower-window-recovery-deadline'); return }
    if (snapshot.attempt > FLOWER_LIFECYCLE_LIMITS.maxAttempts) { validation.fail(now, 'flower-window-attempt-limit'); return }
    if (evidence.allowAdvance === false) return // Explicit pause/help does not silently advance a completed window.
    if (validation.phase === 'review') {
      const report = validation.report(), row = report.windows[report.windows.length - 1]
      if (row?.comparisonStatus === 'measured' && row.profiles.every(p => !!p.commonFrameMetrics)) validation.next(now)
      else this.retry(validation, now, 'flower-insufficient-eligible-window')
    } else if (['instructions', 'presentation', 'paused'].includes(validation.phase) && now - this.phaseAt >= FLOWER_LIFECYCLE_LIMITS.waitMs) this.retry(validation, now, 'flower-waiting-for-eligible-observations')
  }
  private retry(validation: GazeHeadValidation, now: number, reason: string) {
    this.blockingReason = reason
    if (validation.snapshot().attempt >= FLOWER_LIFECYCLE_LIMITS.maxAttempts) { validation.fail(now, reason); return }
    if (['instructions', 'presentation'].includes(validation.phase)) validation.pause(now)
    validation.retry(now); this.retries++; this.phaseAt = now; this.token = validation.presentationToken; this.phase = validation.phase
  }
  summary() { return { schema: 'omnisign.flower-lifecycle.v1', window: this.windowNumber, lastPhase: this.phase, attemptToken: this.token, transitions: this.transitions, retries: this.retries, largestTimerGapMs: this.largestTickGapMs,
    lastObservationAgeMs: this.lastObservationAgeMs, freshObservation: this.freshObservation, processingFps: this.processingFps, blockingReason: this.blockingReason,
    elapsedMs: this.previousTick - this.started, windowElapsedMs: this.previousTick - this.windowAt, limits: FLOWER_LIFECYCLE_LIMITS,
    interpretation: 'A large timer gap indicates delayed main-thread scheduling, not a proven hardware freeze. No fresh observation is distinct from fresh but ineligible tracking.' } }
}
