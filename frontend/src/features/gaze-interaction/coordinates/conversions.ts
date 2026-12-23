import type { Bounds, CoordinateResult, Point2, ViewportContext } from './contracts'
const fail = (reason: string) => ({ valid: false as const, reason })
const success = <T>(value: T): CoordinateResult<T> => ({ valid: true, value })
const dimensionsValid = (width: number, height: number) => [width, height].every(n => Number.isFinite(n) && n > 0)
const pointFinite = (point: Point2) => [point.x, point.y].every(Number.isFinite)
export function validateNormalized(point: Point2): CoordinateResult<Point2> {
  if (!pointFinite(point)) return fail('nonfinite-point')
  if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return fail('normalized-point-out-of-range')
  return success(Object.freeze({ x: point.x, y: point.y }))
}
export function pointInViewport(point: Point2, width: number, height: number): CoordinateResult<boolean> {
  if (!dimensionsValid(width, height)) return fail('invalid-viewport-dimensions')
  if (!pointFinite(point)) return fail('nonfinite-point')
  return success(point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height)
}
export function normalizedToCss(point: Point2, width: number, height: number): CoordinateResult<Point2> {
  if (!dimensionsValid(width, height)) return fail('invalid-viewport-dimensions')
  const checked = validateNormalized(point)
  return checked.valid ? success(Object.freeze({ x: point.x * width, y: point.y * height })) : checked
}
export function cssToNormalized(point: Point2, width: number, height: number): CoordinateResult<Point2> {
  const inside = pointInViewport(point, width, height)
  if (!inside.valid) return inside
  return inside.value ? success(Object.freeze({ x: point.x / width, y: point.y / height })) : fail('css-point-out-of-range')
}
export function validateBounds(bounds: Bounds): CoordinateResult<Bounds> {
  if (![bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite)) return fail('nonfinite-bounds')
  if (bounds.width <= 0 || bounds.height <= 0 || !Number.isFinite(bounds.left + bounds.width) || !Number.isFinite(bounds.top + bounds.height)) return fail('invalid-bounds')
  return success(Object.freeze({ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height }))
}
export function boundsToNormalized(bounds: Bounds, width: number, height: number): CoordinateResult<Bounds> {
  const checked = validateBounds(bounds)
  if (!checked.valid) return checked
  const start = cssToNormalized({ x: bounds.left, y: bounds.top }, width, height)
  const end = cssToNormalized({ x: bounds.left + bounds.width, y: bounds.top + bounds.height }, width, height)
  if (!start.valid) return start
  if (!end.valid) return end
  return success(Object.freeze({ left: start.value.x, top: start.value.y, width: bounds.width / width, height: bounds.height / height }))
}
/** Half-open element bounds match adjoining hit-test regions: right/bottom are excluded. */
export function pointInBounds(point: Point2, bounds: Bounds): CoordinateResult<boolean> {
  if (!pointFinite(point)) return fail('nonfinite-point')
  const checked = validateBounds(bounds)
  if (!checked.valid) return checked
  return success(point.x >= bounds.left && point.y >= bounds.top && point.x < bounds.left + bounds.width && point.y < bounds.top + bounds.height)
}
/** Explicit optional display-only clipping; strict conversion functions never call this. */
export function clampNormalizedForDisplay(point: Point2): CoordinateResult<{ point: Point2; wasClamped: boolean }> {
  if (!pointFinite(point)) return fail('nonfinite-point')
  const bounded = { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) }
  return success({ point: Object.freeze(bounded), wasClamped: bounded.x !== point.x || bounded.y !== point.y })
}
export function compatibleViewportContexts(a: ViewportContext, b: ViewportContext): boolean {
  return a.valid && b.valid && a.schema === b.schema && a.id === b.id && a.revision === b.revision
    && a.width === b.width && a.height === b.height && a.devicePixelRatio === b.devicePixelRatio
    && a.fullscreen === b.fullscreen && a.surfaceFullscreen === b.surfaceFullscreen
    && a.orientation === b.orientation && ((!a.visual && !b.visual) || (!!a.visual && !!b.visual
      && a.visual.width === b.visual.width && a.visual.height === b.visual.height && a.visual.offsetLeft === b.visual.offsetLeft
      && a.visual.offsetTop === b.visual.offsetTop && a.visual.scale === b.visual.scale))
    && a.surface.left === b.surface.left && a.surface.top === b.surface.top && a.surface.width === b.surface.width && a.surface.height === b.surface.height
}
