import type { CaptureContext, FaceObservation } from '../contracts'
import { EYE_CONVENTIONS } from '../geometry/eyeConventions'
export interface LidEvidence { valid: boolean; left: number; right: number; frame: number; timestamp: number; reason: string; context?: CaptureContext }
/** Separate eyelid evidence, reusing native corners/lids. Zero opening is closed,
 * negative/crossed lids and missing/out-of-frame contours are INVALID. Gaze geometry is unchanged. */
export function eyelidEvidence(observation: FaceObservation | null): LidEvidence | null {
  if (!observation) return null
  const widths = (['left', 'right'] as const).map(side => {
    const c = EYE_CONVENTIONS[side], indices = [...c.corners, c.upper, c.lower]
    if (indices.some(i => { const p = observation.landmarks[i]; return !p || ![p.x, p.y, p.z].every(Number.isFinite) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 })) return null
    const p = (i: number) => ({ x: observation.landmarks[i].x * observation.context.width, y: observation.landmarks[i].y * observation.context.height })
    const a = p(c.corners[0]), b = p(c.corners[1]), upper = p(c.upper), lower = p(c.lower), dx = b.x - a.x, dy = b.y - a.y, width = Math.hypot(dx, dy)
    if (width < 1) return null
    const opening = ((lower.x - upper.x) * -dy + (lower.y - upper.y) * dx) / width ** 2
    return Number.isFinite(opening) && opening >= 0 && opening <= 1 ? opening : null
  })
  return { valid: widths.every(n => n !== null), left: widths[0] ?? 0, right: widths[1] ?? 0, frame: observation.frameId, timestamp: observation.timestampMs, context:{...observation.context}, reason: widths.every(n => n !== null) ? 'valid-lid-contours' : 'invalid-lid-contours' }
}
/** Provisional temporal gesture inference, never a guaranteed statement of intent. */
export class IntentionalBlink {
  private baseline: { left: number; right: number } | null = null
  private open: { left: number; right: number; at: number }[] = []
  private calibratingAt: number | null = null
  private last = -Infinity
  private lastFrame = -Infinity
  private needsOpen = false
  private closedAt: number | null = null
  private reopenAt: number | null = null
  private closingAt: number | null = null
  private eligibleReopenAt: number | null = null
  private lastDuration: number | null = null
  private lastReason = 'baseline-required'
  private closureObserved = false
  private accepted = false
  private cooldownUntil = 0
  private state = 'not-calibrated'
  private outcomes = { ordinary: 0, candidate: 0, confirmed: 0, rejected: 0 }
  calibrate(now: number) { this.lastDuration=null;this.closureObserved=false;this.accepted=false;this.lastReason='collecting-stable-open-eye-baseline';this.baseline = null; this.open = []; this.calibratingAt = now; this.cancel(); this.state = 'calibrating' }
  reset() { this.baseline = null; this.calibratingAt = null; this.open = []; this.last = this.lastFrame = -Infinity; this.needsOpen = false; this.cancel(); this.state = 'not-calibrated' }
  beginSession(preserveBaseline = false) {
    if (!preserveBaseline || !this.ready) this.reset()
    else { this.cancel(); this.open = []; this.calibratingAt = null; this.cooldownUntil = 0; this.needsOpen = true; this.state = 'ready' }
    this.outcomes = { ordinary: 0, candidate: 0, confirmed: 0, rejected: 0 }
  }
  cancel() { this.closedAt = this.reopenAt = this.closingAt = this.eligibleReopenAt = null }
  beginAttempt(){this.lastDuration=null;this.lastReason='armed-waiting-for-closure';this.closureObserved=false;this.accepted=false}
  private prepare(){this.closingAt??=null;this.eligibleReopenAt??=null;this.lastDuration??=null;this.lastReason??='baseline-required';this.closureObserved??=false;this.accepted??=false}
  diagnosticBaseline(){return this.baseline?{...this.baseline}:null}
  get ready() { return !!this.baseline }
  get confirmationInProgress() { this.prepare(); return this.closingAt !== null || this.closedAt !== null }
  refresh(now: number) { if (this.calibratingAt !== null && now - this.calibratingAt > 8000) { this.calibratingAt = null; this.open = []; this.state = 'calibration-failed';this.lastReason='baseline-capture-timeout' } }
  observe(e: LidEvidence | null, now: number, armed: boolean, reopenedEligible: boolean, bridgeEligible: boolean) {
    this.prepare();this.refresh(now)
    if (!e || !e.valid || now < e.timestamp || now - e.timestamp > 250 || !bridgeEligible) { this.lastReason=!e?'lid-observation-missing':!e.valid?e.reason:!bridgeEligible?'blink-context-or-head-bridge-unavailable':'stale-lid-observation'; if (this.closedAt !== null) this.outcomes.rejected++; this.needsOpen = true; this.cancel(); this.state = this.ready ? 'waiting' : this.state; return false }
    if (e.timestamp <= this.last || e.frame <= this.lastFrame) return false
    if (e.timestamp - this.last > 250) { this.lastReason='lid-observation-gap'; if (this.closedAt !== null) this.needsOpen = true; this.cancel() }
    this.last = e.timestamp; this.lastFrame = e.frame
    if (this.calibratingAt !== null) {
      if (now - this.calibratingAt > 8000) { this.calibratingAt = null; this.open = []; this.state = 'calibration-failed';this.lastReason='baseline-capture-timeout'; return false }
      if (e.left <= .02 || e.right <= .02 || !reopenedEligible) { this.open = []; return false }
      this.open.push({ left: e.left, right: e.right, at: e.timestamp }); this.open = this.open.filter(r => e.timestamp - r.at <= 2000)
      if (this.open.length >= 12 && e.timestamp - this.open[0].at >= 1000) {
        const median = (key: 'left' | 'right') => [...this.open].map(r => r[key]).sort((a, b) => a - b)[Math.floor(this.open.length / 2)]
        const left = median('left'), right = median('right')
        if (this.open.every(r => Math.abs(r.left / left - 1) <= .25 && Math.abs(r.right / right - 1) <= .25)) { this.baseline = { left, right }; this.calibratingAt = null; this.open = []; this.needsOpen = false; this.state = 'ready';this.lastReason='ready-for-blink' }
      }
      return false
    }
    if (!this.baseline) {this.lastReason='blink-baseline-not-ready';return false}
    const closed = e.left / this.baseline.left < .35 && e.right / this.baseline.right < .35
    const reopened = e.left / this.baseline.left > .70 && e.right / this.baseline.right > .70
    if (this.needsOpen) { if (reopened && reopenedEligible) { this.needsOpen = false; this.state = 'ready';this.lastReason='ready-for-blink' }; return false }
    if (!armed || now < this.cooldownUntil) { this.lastReason=!armed?'target-not-armed':'blink-refractory-period'; if (this.closedAt !== null) this.needsOpen = true; this.cancel(); return false }
    if (closed) {
      if(this.reopenAt!==null){this.outcomes.rejected++;this.lastReason='closure-resumed-during-recovery';this.needsOpen=true;this.cancel();this.state='rejected';return false}
      this.closingAt??=e.timestamp
      if(this.closedAt===null){this.closedAt=e.timestamp;this.outcomes.candidate++}
      this.closureObserved=true;this.eligibleReopenAt=null;this.lastDuration=e.timestamp-this.closedAt;this.state='closed-candidate';this.lastReason='intentional-duration-pending'
      if(e.timestamp-this.closedAt>750){this.outcomes.rejected++;this.lastReason='closure-too-long';this.cooldownUntil=now+1000;this.needsOpen=true;this.cancel();this.state='rejected'}
      return false
    }
    if(!reopened){
      // Physiological transitions are neither fully closed nor fully reopened.
      // Preserve only the already armed gesture; partial closure is not intent.
      this.closingAt??=e.timestamp;this.eligibleReopenAt=null
      if((this.closedAt!==null?e.timestamp-this.closedAt:e.timestamp-this.closingAt)>750){this.outcomes.rejected++;this.lastReason='transition-too-long';this.needsOpen=true;this.cancel();this.state='rejected';return false}
      this.state=this.closedAt===null?'closing':'reopening-transition';this.lastReason=this.closedAt===null?'waiting-for-full-closure':'waiting-for-full-reopening'
      return false
    }
    if(this.closedAt!==null){
      this.reopenAt??=e.timestamp
      const duration=this.reopenAt-this.closedAt;this.lastDuration=duration
      if(duration<350){this.outcomes.ordinary++;this.lastReason='ordinary-blink-too-short';this.cancel();this.state='ordinary';return false}
      if(duration>850){this.outcomes.rejected++;this.lastReason='closure-too-long';this.cancel();this.state='rejected';return false}
      if(!reopenedEligible){this.eligibleReopenAt=null;this.state='awaiting-tracking-recovery';this.lastReason='waiting-for-eligible-same-target-recovery';return false}
      this.eligibleReopenAt??=e.timestamp
      if(e.timestamp-this.eligibleReopenAt>=80){this.outcomes.confirmed++;this.accepted=true;this.lastReason='intentional-blink-accepted';this.cooldownUntil=now+1500;this.cancel();this.state='confirmed-inferred';return true}
      this.state='reopening';this.lastReason='waiting-for-stable-reopening';return false
    }
    if(this.closingAt!==null){this.lastReason='closure-not-deep-enough';this.cancel();this.state='ready'}
    return false
  }
  summary() { this.prepare();return { reason:this.lastReason,durationMs:this.lastDuration,closureDetected:this.closureObserved,accepted:this.accepted, ready: this.ready, state: this.state, outcomes: { ...this.outcomes }, interpretation: 'Provisional blink gesture inference; intention and physical recognition accuracy are unverified. Baselines stay in memory.' } }
}
