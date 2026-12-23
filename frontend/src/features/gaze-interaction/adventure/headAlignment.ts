import { HEAD_CALIBRATION_LIMITS as L } from '../calibration/headAware'
import type { PoseDirections } from '../calibration/continuousHead'
import type { HeadMeasurement } from '../geometry/faceGeometry'
import type { HeadReference } from '../geometry/relativeHead'
import type { CalibrationSession } from '../calibration/session'

export type AlignmentReadiness = Pick<ReturnType<CalibrationSession['headReadiness']>, 'achieved' | 'status' | 'reason' | 'progress'>
/** Presentation only. Full eligibility and direction attestation remain separate mandatory gates. */
export function movementGuidance(condition: string, gate: AlignmentReadiness, movement: AlignmentReadiness | null | undefined, verified: boolean, stable: boolean, fallback = condition) {
  const motion = movement ?? gate
  const answer = (action: string, correction: string, showArrows = false, holdAvatar = false) => ({ action, correction, showArrows, holdAvatar })
  if (movement?.status === 'too-far') return answer('turn-back', verified ? ({ 'yaw-left': 'yaw-right', 'yaw-right': 'yaw-left', 'pitch-up': 'pitch-down', 'pitch-down': 'pitch-up', 'roll-left': 'roll-right', 'roll-right': 'roll-left' } as Record<string, string>)[condition] ?? 'neutral' : 'neutral', true)
  if (movement?.status === 'wrong-direction') return answer('change-direction', condition, true)
  if (movement?.status === 'return-neutral') return answer('return-neutral', verified ? fallback : 'neutral', true)
  if (movement && !movement.achieved && ['waiting', 'more'].includes(movement.status)) return answer('turn-more', condition, true)
  if (movement?.achieved && !gate.achieved) return answer(gate.status === 'face-outside' ? 'recognized-face-outside' : 'recognized-eligibility-blocked', gate.status === 'face-outside' ? 'farther' : condition, gate.status === 'face-outside', true)
  if (motion.status === 'tracking-unavailable' || motion.status === 'baseline-required' || motion.status === 'unsupported') return answer('restore-tracking', 'neutral')
  if (gate.achieved) return answer(!verified ? 'confirm-direction' : !stable ? 'hold' : 'ready', condition, false, true)
  return answer('existing-guidance', fallback, !['tracking-unavailable', 'baseline-required'].includes(gate.status))
}
export function correctionDirection(condition: string, back = false, mirrored = true) {
  const left = condition.endsWith('left'), right = condition.endsWith('right'), up = condition.endsWith('up'), down = condition.endsWith('down')
  let direction = left ? 'left' : right ? 'right' : up ? 'up' : down ? 'down' : condition === 'closer' ? 'expand' : condition === 'farther' ? 'contract' : 'center'
  if (!mirrored && (left || right)) direction = left ? 'right' : 'left'
  if (back) direction = ({ left: 'right', right: 'left', up: 'down', down: 'up', expand: 'contract', contract: 'expand', center: 'center' } as Record<string, string>)[direction]
  return direction
}
/** Illustrative target only: never used to admit samples, infer depth or change landmarks.
 * Existing threshold midpoints provide a comfortable example, not a new acceptance gate. */
export function alignmentTarget(condition: string, reference: HeadReference | null | undefined, directions: PoseDirections, neutralPose: readonly number[] | null = null) {
  const r = reference?.geometry
  let x = r ? r.centerPx.x / r.imageWidth : .5, y = r ? r.centerPx.y / r.imageHeight : .5
  let width = r ? r.faceWidthPx / r.imageWidth : .32, height = r ? r.faceHeightPx / r.imageHeight : .5
  const shift = (L.translationMin + L.translationMax) / 2, scale = (L.scaleMin + L.scaleMax) / 2, angle = (L.rotationMinDeg + L.rotationMaxDeg) / 2
  if (condition === 'translate-left') x += shift * width
  if (condition === 'translate-right') x -= shift * width
  if (condition === 'translate-up') y -= shift * height
  if (condition === 'translate-down') y += shift * height
  if (condition === 'closer' || condition === 'farther') { const factor = condition === 'closer' ? 1 + scale : 1 - scale; width *= factor; height *= factor }
  return { x, y, width, height, yaw: (neutralPose?.[0] ?? 0) + (condition === 'yaw-left' ? directions.yawLeft * angle : condition === 'yaw-right' ? -directions.yawLeft * angle : 0),
    pitch: (neutralPose?.[1] ?? 0) + (condition === 'pitch-up' ? directions.pitchUp * angle : condition === 'pitch-down' ? -directions.pitchUp * angle : 0),
    kind: /^(yaw|pitch)/.test(condition) ? 'rotation' : condition.startsWith('translate') ? 'translation' : ['closer', 'farther'].includes(condition) ? 'distance' : 'neutral' }
}
export function alignmentState(readiness: AlignmentReadiness, stable: boolean, directionVerified: boolean) {
  const bad = ['tracking-unavailable', 'face-outside', 'baseline-required', 'unsupported', 'too-far'].includes(readiness.status)
  return bad ? 'red' as const : readiness.achieved && stable && directionVerified ? 'green' as const : 'amber' as const
}
export function measuredFrame(measurement: HeadMeasurement | null | undefined) {
  if (!measurement?.valid) return null
  const g = measurement.geometry
  return { x: g.centerPx.x / g.imageWidth, y: g.centerPx.y / g.imageHeight, width: g.faceWidthPx / g.imageWidth, height: g.faceHeightPx / g.imageHeight }
}
/** Return-to-neutral feedback uses the existing reference and angle signs. No
 * unverified anatomical pose sign is inferred from a mirrored display. */
export function correctionCue(condition: string, readiness: AlignmentReadiness, measurement: HeadMeasurement | undefined, reference: HeadReference | null | undefined, pose: readonly number[] | null | undefined, directions: PoseDirections, neutralPose: readonly number[] | null = null) {
  if (readiness.status === 'face-outside') return 'farther'
  if (['tracking-unavailable', 'baseline-required', 'unsupported'].includes(readiness.status)) return 'neutral'
  if (readiness.status === 'too-far') return ({ 'yaw-left': 'yaw-right', 'yaw-right': 'yaw-left', 'pitch-up': 'pitch-down', 'pitch-down': 'pitch-up', 'roll-left': 'roll-right', 'roll-right': 'roll-left', 'translate-left': 'translate-right', 'translate-right': 'translate-left', 'translate-up': 'translate-down', 'translate-down': 'translate-up', closer: 'farther', farther: 'closer' } as Record<string, string>)[condition] ?? 'neutral'
  if (readiness.achieved || !['neutral', 'return-neutral'].includes(condition)) return condition
  const options: { amount: number; condition: string }[] = []
  if (measurement?.valid && reference) {
    const current = measurement.geometry, r = reference.geometry
    const dx = (current.centerPx.x - r.centerPx.x) / r.faceWidthPx, dy = (current.centerPx.y - r.centerPx.y) / r.faceHeightPx, scale = current.faceWidthPx / r.faceWidthPx - 1
    options.push({ amount: Math.abs(dx) / L.neutralPosition, condition: dx > 0 ? 'translate-right' : 'translate-left' }, { amount: Math.abs(dy) / L.neutralPosition, condition: dy > 0 ? 'translate-up' : 'translate-down' }, { amount: Math.abs(scale) / L.neutralScale, condition: scale > 0 ? 'farther' : 'closer' })
  }
  if (pose && directions.verified) {
    const yaw = pose[0] - (neutralPose?.[0] ?? 0), pitch = pose[1] - (neutralPose?.[1] ?? 0)
    options.push({ amount: Math.abs(yaw) / L.neutralAngle, condition: yaw * directions.yawLeft > 0 ? 'yaw-right' : 'yaw-left' }, { amount: Math.abs(pitch) / L.neutralAngle, condition: pitch * directions.pitchUp > 0 ? 'pitch-down' : 'pitch-up' })
  }
  const strongest = options.sort((a, b) => b.amount - a.amount)[0]
  return strongest && strongest.amount > 1 ? strongest.condition : 'neutral'
}
