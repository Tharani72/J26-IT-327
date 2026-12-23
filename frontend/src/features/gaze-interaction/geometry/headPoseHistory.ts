import type { extractHeadPose } from './headPose'
import { HEAD_POSE_ORDER } from './headPoseSchema'
export class HeadPoseHistory {
  points: { timestamp: number; values: readonly number[] | null }[] = []
  private context = ''
  private lastFrame = ''
  private lastValues: readonly number[] | null = null
  push(pose: ReturnType<typeof extractHeadPose>, now: number) {
    if (!Number.isFinite(now)) return
    const scope = pose.context ? JSON.stringify(pose.context) : this.context
    if (scope !== this.context) { this.points = []; this.lastFrame = ''; this.lastValues = null; this.context = scope }
    const frame = pose.frame ? `${pose.frame.frameId}/${pose.frame.timestampMs}/${pose.reason}` : `unavailable/${pose.reason}`
    const values = pose.valid ? HEAD_POSE_ORDER.map(name => pose.angles[name]) : null
    if (frame !== this.lastFrame) {
      if (values && this.lastValues && values.some((value, i) => Math.abs(value - this.lastValues![i]) > 180)) this.points.push({ timestamp: now, values: null })
      this.points.push({ timestamp: now, values }); this.lastFrame = frame; this.lastValues = values
    }
    this.points = this.points.filter(point => now - point.timestamp <= 10000).slice(-150)
  }
}
