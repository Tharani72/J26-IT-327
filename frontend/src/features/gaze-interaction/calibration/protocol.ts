import type { Point2 } from '../coordinates/contracts'
export type Layout = 'cross5' | 'grid9' | 'grid16'
export interface Target { readonly id: string; readonly point: Point2; readonly headCondition?: string; readonly instruction?: string }
export function calibrationProtocol(layout: Layout = 'grid9', margin = .1) {
  if (!Number.isFinite(margin) || margin < .03 || margin >= .5) throw new Error('Safe margin must be >= .03 and < .5')
  if (!['cross5', 'grid9', 'grid16'].includes(layout)) throw new Error('Unknown layout')
  const points: Point2[] = layout === 'cross5' ? [{ x: .5, y: .5 }, { x: margin, y: .5 }, { x: 1 - margin, y: .5 }, { x: .5, y: margin }, { x: .5, y: 1 - margin }]
    : Array.from({ length: layout === 'grid9' ? 9 : 16 }, (_, index) => {
      const n = layout === 'grid9' ? 3 : 4
      const axis = (position: number) => position === n - 1 ? 1 - margin : margin + position * (1 - 2 * margin) / (n - 1)
      return { x: axis(index % n), y: axis(Math.floor(index / n)) }
    })
  return Object.freeze({ version: 'omnisign.gaze.calibration.protocol.v1' as const, layout, margin,
    order: layout === 'cross5' ? 'center-left-right-top-bottom' : 'row-major-top-left',
    targets: Object.freeze(points.map((point, index) => Object.freeze({ id: `target-${index + 1}`, point: Object.freeze(point) }))) })
}
