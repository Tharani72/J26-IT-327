import { MovementReadiness } from './readiness'
/** Presentation latch only. Collection is paused using existing controller APIs.
 * Exit requires the unchanged distinct/fresh five-frame, 500-ms movement gate. */
export class AlignmentRecovery {
  active = false
  private gate = new MovementReadiness()
  enter() { if (!this.active) { this.active = true; this.gate.reset() } }
  resetProof() { this.gate.reset() }
  observe(key: string, frame: number, timestamp: number, now: number, achieved: boolean) {
    return this.active && this.gate.observe(key, frame, timestamp, now, achieved)
  }
  clear() { this.active = false; this.gate.reset() }
}
