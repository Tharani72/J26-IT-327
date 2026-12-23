import type { Point2 } from '../coordinates/contracts'

export interface ErrorAccumulator { errors: number[]; normalizedErrors: number[]; normalizedXSquared: number; normalizedYSquared: number; xSquared: number; ySquared: number; jitterSquared: number; n: number; out: number }
export function summarizePredictions(points: readonly Point2[], target: Point2, width: number, height: number) {
  if (!points.length) return null
  const mean = { x: points.reduce((sum, p) => sum + p.x / points.length, 0), y: points.reduce((sum, p) => sum + p.y / points.length, 0) }
  const stats: ErrorAccumulator = { errors: [], normalizedErrors: [], normalizedXSquared: 0, normalizedYSquared: 0, xSquared: 0, ySquared: 0, jitterSquared: 0, n: points.length, out: 0 }
  for (const point of points) {
    const x = (point.x - target.x) * width, y = (point.y - target.y) * height
    stats.normalizedErrors.push(Math.hypot(point.x - target.x, point.y - target.y)); stats.normalizedXSquared += (point.x - target.x) ** 2; stats.normalizedYSquared += (point.y - target.y) ** 2
    stats.errors.push(Math.hypot(x, y)); stats.xSquared += x * x; stats.ySquared += y * y
    stats.jitterSquared += ((point.x - mean.x) * width) ** 2 + ((point.y - mean.y) * height) ** 2
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) stats.out++
  }
  if (![mean.x, mean.y, stats.xSquared, stats.ySquared, stats.jitterSquared, ...stats.errors].every(Number.isFinite)) return null
  return { mean, stats }
}
export function mergeErrorMetrics(values: readonly ErrorAccumulator[]) {
  const n = values.reduce((sum, value) => sum + value.n, 0)
  if (!n) return null
  const errors = values.flatMap(value => value.errors).sort((a, b) => a - b)
  const quantile = (fraction: number) => { const at = (errors.length - 1) * fraction, low = Math.floor(at); return errors[low] * (1 - at + low) + errors[Math.ceil(at)] * (at - low) }
  return { observations: n, meanErrorNormalized: values.reduce((sum, value) => sum + value.normalizedErrors.reduce((a, b) => a + b / n, 0), 0), rmseXNormalized: Math.sqrt(values.reduce((sum, value) => sum + value.normalizedXSquared / n, 0)), rmseYNormalized: Math.sqrt(values.reduce((sum, value) => sum + value.normalizedYSquared / n, 0)), meanErrorCssPx: errors.reduce((sum, value) => sum + value / n, 0), medianErrorCssPx: quantile(.5), p90ErrorCssPx: quantile(.9),
    rmseXCssPx: Math.sqrt(values.reduce((sum, value) => sum + value.xSquared / n, 0)), rmseYCssPx: Math.sqrt(values.reduce((sum, value) => sum + value.ySquared / n, 0)),
    withinWindowJitterRmsCssPx: Math.sqrt(values.reduce((sum, value) => sum + value.jitterSquared / n, 0)),
    outOfBoundsCount: values.reduce((sum, value) => sum + value.out, 0), outOfBoundsRate: values.reduce((sum, value) => sum + value.out / n, 0) }
}
export function neutralDisplacement(current: Point2 | null, baseline: Point2 | null, width: number, height: number) {
  if (!current || !baseline) return null
  const dxCssPx = (current.x - baseline.x) * width, dyCssPx = (current.y - baseline.y) * height
  return { dxCssPx, dyCssPx, magnitudeCssPx: Math.hypot(dxCssPx, dyCssPx) }
}
