/** Distinct, fresh compatible observations must support the instruction continuously.
 * This is readiness evidence, not a delay substituted for feature validation. */
export class MovementReadiness {
  private key = ''
  private first = 0
  private last = -Infinity
  private frame = -1
  private count = 0
  reset() { this.key = ''; this.last = -Infinity; this.frame = -1; this.count = 0 }
  observe(key: string, frame: number, timestamp: number, now: number, achieved: boolean) {
    if (!achieved || !Number.isFinite(timestamp) || timestamp > now || now - timestamp > 250) { this.reset(); return false }
    if (key !== this.key || timestamp - this.last > 250) { this.reset(); this.key = key; this.first = timestamp }
    if (frame <= this.frame || timestamp <= this.last) return false
    this.frame = frame; this.last = timestamp; this.count++
    return this.count >= 5 && timestamp - this.first >= 500
  }
}
