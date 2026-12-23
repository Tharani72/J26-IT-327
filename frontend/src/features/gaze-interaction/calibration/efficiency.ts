import type { Point2 } from '../coordinates/contracts'
export type HeadPathVersion = 'm01-original' | 'm01a-efficient'
export const CONTINUATION = Object.freeze({ extensionMs: 90000, maxExtensions: 1, retentionMs: 300000 })
/** Shorter open perimeter/centre route, repeated identically for every condition.
 * Quadratic corners stay inside the waypoint hull. This changes planned stimuli,
 * never input coordinates, eligibility, response delay or regression mathematics. */
export function efficientHeadTrajectory(width: number, height: number, speed: number) {
  if (![width, height, speed].every(Number.isFinite) || Math.min(width, height) < 100 || speed < 40 || speed > 600) throw new Error('invalid-motion-configuration')
  const way: Point2[] = [{ x: .5, y: .46 }, { x: .08, y: .46 }, { x: .08, y: .2164 }, { x: .92, y: .2164 }, { x: .92, y: .7036 }, { x: .08, y: .7036 }]
  const mix = (a: Point2, b: Point2, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  const points: Point2[] = [way[0]]
  const line = (end: Point2) => { const start = points[points.length - 1]; for (let i = 1; i <= 100; i++) points.push(mix(start, end, i / 100)) }
  for (let i = 1; i < way.length - 1; i++) {
    const enter = mix(way[i], way[i - 1], .12), exit = mix(way[i], way[i + 1], .12)
    line(enter)
    for (let j = 1; j <= 40; j++) { const t = j / 40; points.push(mix(mix(enter, way[i], t), mix(way[i], exit, t), t)) }
  }
  line(way[way.length - 1])
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot((points[i].x - points[i - 1].x) * width, (points[i].y - points[i - 1].y) * height))
  const lengthCssPx = lengths[lengths.length - 1]
  return Object.freeze({ lengthCssPx, durationMs: lengthCssPx / speed * 1000, margin: .08, point(progress: number) {
    if (!Number.isFinite(progress) || progress < 0 || progress > 1) throw new Error('invalid-trajectory-progress')
    const distance = progress * lengthCssPx
    let low = 0, high = lengths.length - 1
    while (low + 1 < high) { const mid = (low + high) >> 1; if (lengths[mid] < distance) low = mid; else high = mid }
    return Object.freeze(mix(points[low], points[high], (distance - lengths[low]) / (lengths[high] - lengths[low])))
  } })
}

export type TimingBucket = 'setup' | 'guidance' | 'readiness' | 'settling' | 'collectionWall' | 'trackingInterruption' | 'recovery' | 'transition' | 'rest'
export const emptyTiming = (): Record<TimingBucket, number> => ({ setup: 0, guidance: 0, readiness: 0, settling: 0, collectionWall: 0, trackingInterruption: 0, recovery: 0, transition: 0, rest: 0 })
