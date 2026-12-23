import type { Landmark } from '../contracts'
import { EYE_CONVENTIONS, type EyeSide } from './eyeConventions'
import type { EyeFeatures } from './featureSchema'
export interface Point { readonly x: number; readonly y: number }
export interface EyeGeometry {
  readonly width: number
  readonly center: Point
  readonly horizontalAxis: Point
  readonly verticalAxis: Point
  readonly irisDisplacement: Point
  readonly eyelidOpening: number
  readonly meanIrisRadius: number
}
export type EyeResult =
  | { readonly valid: false; readonly reason: string; readonly features: null; readonly geometry: null; readonly eyeOpenForFeatures: false }
  | { readonly valid: true; readonly reason: null; readonly features: EyeFeatures; readonly geometry: EyeGeometry; readonly eyeOpenForFeatures: boolean }
// Numerical tolerance only; the separate 0.02 guard is provisional, not a blink classifier.
export const GEOMETRY_EPSILON = 1e-9
export const MIN_OPENNESS = 0.02
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const invalid = (reason: string): EyeResult => ({ valid: false, reason, features: null, geometry: null, eyeOpenForFeatures: false })
/** Pure 2D pixel-plane geometry; z is validated but is not interpreted as depth. */
export function calculateEyeFeatures(points: readonly Landmark[], width: number, height: number, side: EyeSide): EyeResult {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) return invalid('invalid-image-dimensions')
  const c = EYE_CONVENTIONS[side]
  const indices = [...c.corners, c.upper, c.lower, c.irisCenter, ...c.irisBoundary]
  for (const index of indices) {
    const p = points[index]
    if (!p) return invalid(`missing-landmark:${index}`)
    if (![p.x, p.y, p.z].every(Number.isFinite)) return invalid(`nonfinite-landmark:${index}`)
  }
  const pixel = (index: number): Point => ({ x: points[index].x * width, y: points[index].y * height })
  const a = pixel(c.corners[0]), b = pixel(c.corners[1]), upper = pixel(c.upper), lower = pixel(c.lower), iris = pixel(c.irisCenter)
  const delta = sub(b, a), w = Math.hypot(delta.x, delta.y)
  if (!Number.isFinite(w) || w <= GEOMETRY_EPSILON) return invalid('degenerate-eye-width')
  const h = { x: delta.x / w, y: delta.y / w }, v = { x: -h.y, y: h.x }
  const center = { x: a.x / 2 + b.x / 2, y: a.y / 2 + b.y / 2 }
  const displacement = sub(iris, center), opening = dot(sub(lower, upper), v)
  // Signed opening rejects crossed lids; never flip the axis to manufacture validity.
  if (!Number.isFinite(opening) || opening <= GEOMETRY_EPSILON * w) return invalid('closed-or-inverted-eyelids')
  const radius = c.irisBoundary.reduce((sum, index) => {
    const d = sub(pixel(index), iris)
    return sum + Math.hypot(d.x, d.y) / 4
  }, 0)
  if (radius <= GEOMETRY_EPSILON * w) return invalid('degenerate-iris-radius')
  const features: EyeFeatures = {
    irisX: dot(displacement, h) / w, irisY: dot(displacement, v) / w,
    openness: opening / w, irisRadius: radius / w,
    verticalRatio: dot(sub(iris, upper), v) / opening,
  }
  if (!Object.values(features).every(Number.isFinite)) return invalid('nonfinite-calculation')
  return { valid: true, reason: null, features, eyeOpenForFeatures: features.openness > MIN_OPENNESS,
    geometry: { width: w, center, horizontalAxis: h, verticalAxis: v,
      irisDisplacement: { x: dot(displacement, h), y: dot(displacement, v) }, eyelidOpening: opening, meanIrisRadius: radius } }
}
