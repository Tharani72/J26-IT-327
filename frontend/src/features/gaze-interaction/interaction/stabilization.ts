export interface ScreenPoint { x: number; y: number }
const alpha = (dt: number, hz: number) => dt / (dt + 1 / (2 * Math.PI * hz))
/** Timestamp-aware One-Euro-style adaptive EMA. No bounding, snapping or prediction correction. */
export class PointerStabilizer {
  private previous: ScreenPoint | null = null
  private filtered: ScreenPoint | null = null
  private at = -Infinity
  private velocity = { x: 0, y: 0 }
  private count = 0
  private rawSquared = 0
  private stabilizedSquared = 0
  private lag = 0
  private delay = 0
  constructor(readonly options = { minHz: 1.2, velocityHz: 1, beta: .008, maxGapMs: 250 }) {}
  reset() { this.previous = this.filtered = null; this.at = -Infinity; this.velocity = { x: 0, y: 0 } }
  update(raw: ScreenPoint, timestamp: number) {
    if (![raw.x, raw.y, timestamp].every(Number.isFinite) || timestamp <= this.at) return null
    if (!this.previous || !this.filtered || timestamp - this.at > this.options.maxGapMs) { this.previous = { ...raw }; this.filtered = { ...raw }; this.at = timestamp; return { ...raw } }
    if(typeof this.velocity==='number')this.velocity={x:0,y:0}
    const dt = (timestamp - this.at) / 1000, distance = Math.hypot(raw.x - this.previous.x, raw.y - this.previous.y)
    // Filter signed derivatives before taking speed: alternating fixation noise
    // must not be rectified into sustained movement that opens the cutoff.
    const derivativeAlpha = alpha(dt, this.options.velocityHz)
    this.velocity.x += derivativeAlpha * ((raw.x-this.previous.x)/dt-this.velocity.x)
    this.velocity.y += derivativeAlpha * ((raw.y-this.previous.y)/dt-this.velocity.y)
    const cutoff = this.options.minHz + this.options.beta * Math.hypot(this.velocity.x,this.velocity.y), a = alpha(dt, cutoff), old = this.filtered
    const next = { x: old.x + a * (raw.x - old.x), y: old.y + a * (raw.y - old.y) }
    this.count++; this.rawSquared += distance ** 2; this.stabilizedSquared += (next.x - old.x) ** 2 + (next.y - old.y) ** 2
    this.lag += Math.hypot(raw.x - next.x, raw.y - next.y); this.delay += 1000 / (2 * Math.PI * cutoff)
    this.previous = { ...raw }; this.filtered = next; this.at = timestamp; return { ...next }
  }
  summary() { return { observations: this.count, rawStepRmsCssPx: this.count ? Math.sqrt(this.rawSquared / this.count) : null,
    stabilizedStepRmsCssPx: this.count ? Math.sqrt(this.stabilizedSquared / this.count) : null, meanFilterLagCssPx: this.count ? this.lag / this.count : null,
    meanNominalFilterDelayMs: this.count ? this.delay / this.count : null, interpretation: 'Frame-to-frame movement RMS includes intentional motion; nominal filter time constant/lag is not gaze accuracy or end-to-end latency.' } }
}
