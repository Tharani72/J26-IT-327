import { HEAD_CALIBRATION_LIMITS as L } from './headAware'
import type { PoseDirections } from './continuousHead'

/** Pose-only feedback/comparison. Never authorizes a gaze sample or changes Full eligibility. */
export function rotationEvidence(delta: readonly number[] | null, condition: string, directions: PoseDirections) {
  const result = (achieved: boolean, status: string, reason: string, progress = 0) => ({ achieved, status, reason, progress: Math.max(0, Math.min(1, progress)) })
  if (!delta || delta.length !== 3 || !delta.every(Number.isFinite)) return result(false, 'tracking-unavailable', 'pose-recognition-unavailable')
  if (condition === 'neutral' || condition === 'return-neutral') {
    const ratio = Math.max(...delta.map(n => Math.abs(n) / L.neutralAngle))
    return result(ratio <= 1, ratio <= 1 ? 'ready' : 'return-neutral', ratio <= 1 ? 'neutral-orientation-within-existing-limits' : 'neutral-orientation-outside-existing-limits', ratio <= 1 ? 1 : 1 / ratio)
  }
  if (!/^(yaw|pitch)-(left|right|up|down)$/.test(condition)) return result(false, 'unsupported', 'unsupported-rotation-condition')
  const axis = condition.startsWith('yaw') ? 0 : 1
  const sign = axis === 0 ? directions.yawLeft * (condition.endsWith('left') ? 1 : -1) : directions.pitchUp * (condition.endsWith('up') ? 1 : -1)
  const magnitude = Math.abs(delta[axis])
  if (directions.verified && delta[axis] * sign < -L.rotationMinDeg * .2) return result(false, 'wrong-direction', 'signed-relative-pose-opposite-requested-direction')
  if (magnitude < L.rotationMinDeg) return result(false, magnitude <= L.rotationMinDeg * .1 ? 'waiting' : 'more', 'rotation-below-existing-minimum', magnitude / L.rotationMinDeg)
  if (magnitude > L.rotationMaxDeg) return result(false, 'too-far', 'rotation-above-existing-maximum', 1)
  return result(true, 'ready', 'rotation-recognized', 1)
}
