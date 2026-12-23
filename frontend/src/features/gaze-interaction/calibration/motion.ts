import type { Point2 } from '../coordinates/contracts'

export type CalibrationMethod = 'static' | 'continuous' | 'hybrid' | 'headAware' | 'continuousHeadAware'
export const MOTION_SEGMENTS = 12
export const VALIDATION_TARGETS = Object.freeze([
  { x: .22, y: .27 }, { x: .58, y: .22 }, { x: .78, y: .38 },
  { x: .27, y: .62 }, { x: .62, y: .58 }, { x: .73, y: .78 },
].map((point, index) => Object.freeze({ id: `validation-${index + 1}`, point: Object.freeze(point) })))
/** Fixed holdout neighbourhoods are never admitted to the fitting cohort. */
export const reservedForValidation = (point: Point2) => VALIDATION_TARGETS.some(target => Math.hypot(target.point.x - point.x, target.point.y - point.y) < .025)

/** Smooth five-sweep serpentine. Arc-length lookup makes speed approximately constant
 * in CSS pixels, including on wide screens. No coordinates are clamped. */
export function createTrajectory(width: number, height: number, speedPxPerSecond: number, margin = .08, sweeps = 5, levelRows = false) {
  if (![width, height, speedPxPerSecond, margin].every(Number.isFinite) || Math.min(width, height) < 100
    || ![3, 5].includes(sweeps) || speedPxPerSecond < 40 || speedPxPerSecond > 600 || margin < .04 || margin > .2) throw new Error('invalid-motion-configuration')
  const smooth = (u: number) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t) }
  const curve = (u: number): Point2 => ({ x: margin + (1 - 2 * margin) * (.5 - .5 * Math.cos(sweeps * Math.PI * u)),
    y: margin + (1 - 2 * margin) * (levelRows ? .5 * smooth((u - .27) / .12) + .5 * smooth((u - .60) / .12) : u * u * (3 - 2 * u)) })
  const points = Array.from({ length: 2401 }, (_, i) => curve(i / 2400)), lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot((points[i].x - points[i - 1].x) * width, (points[i].y - points[i - 1].y) * height))
  const length = lengths[lengths.length - 1]
  return Object.freeze({ durationMs: length / speedPxPerSecond * 1000, lengthCssPx: length, margin,
    point(progress: number) {
      if (!Number.isFinite(progress) || progress < 0 || progress > 1) throw new Error('invalid-trajectory-progress')
      const distance = progress * length
      let low = 0, high = lengths.length - 1
      while (low + 1 < high) { const mid = (low + high) >> 1; if (lengths[mid] < distance) low = mid; else high = mid }
      const weight = (distance - lengths[low]) / (lengths[high] - lengths[low])
      return Object.freeze({ x: points[low].x + weight * (points[high].x - points[low].x), y: points[low].y + weight * (points[high].y - points[low].y) })
    } })
}
export interface PresentedTarget { readonly atMs: number; readonly point: Point2; readonly epoch: number; readonly segment: number; readonly progress?: number }
/** Piecewise-constant presentation record, never a latest-position or future-frame label. */
export class TargetPresentationHistory {
  private frames: PresentedTarget[] = []
  record(frame: PresentedTarget) {
    if (!Number.isFinite(frame.atMs) || frame.atMs < 0 || this.frames.length && frame.atMs <= this.frames[this.frames.length - 1].atMs) return false
    this.frames.push(Object.freeze({ ...frame, point: Object.freeze({ ...frame.point }) }))
    if (this.frames.length > 20000) this.frames.shift()
    return true
  }
  at(observationMs: number, delayMs: number, epoch: number, segment: number) {
    if (![observationMs, delayMs].every(Number.isFinite) || delayMs < 0 || delayMs > 1000) return null
    const labelMs = observationMs - delayMs
    let low = 0, high = this.frames.length
    while (low < high) { const mid = (low + high) >> 1; if (this.frames[mid].atMs <= labelMs) low = mid + 1; else high = mid }
    const frame = this.frames[low - 1]
    return frame && frame.epoch === epoch && frame.segment === segment && labelMs - frame.atMs <= 100 ? frame : null
  }
  clear() { this.frames = [] }
}
