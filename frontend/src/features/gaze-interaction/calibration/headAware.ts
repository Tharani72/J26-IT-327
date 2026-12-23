import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { calibrationProtocol } from './protocol'
export const HEAD_CALIBRATION_CONDITIONS = [
  ['neutral', 'Sit comfortably at neutral.'], ['yaw-left', 'Gently turn your head left.'], ['yaw-right', 'Gently turn your head right.'],
  ['pitch-up', 'Gently tilt your face upward.'], ['pitch-down', 'Gently tilt your face downward.'],
  ['translate-left', 'Move slightly left without deliberately turning.'], ['translate-right', 'Move slightly right without deliberately turning.'],
  ['translate-up', 'Move slightly upward without deliberately tilting.'], ['translate-down', 'Move slightly downward without deliberately tilting.'],
  ['closer', 'Move a little closer with the whole face visible.'], ['farther', 'Move a little farther away with the whole face visible.'],
] as const
export type HeadCalibrationCondition = typeof HEAD_CALIBRATION_CONDITIONS[number][0]
export const HEAD_CALIBRATION_LIMITS = Object.freeze({ rotationMinDeg: 5, rotationMaxDeg: 20, translationMin: .05, translationMax: .25, scaleMin: .05, scaleMax: .20, neutralAngle: 5, neutralPosition: .05, neutralScale: .05 })
export function headAwareProtocol() {
  const base = calibrationProtocol('cross5')
  return Object.freeze({ ...base, layout: 'headAware' as const, order: 'condition-blocks-crossed-with-five-screen-regions',
    targets: Object.freeze(HEAD_CALIBRATION_CONDITIONS.flatMap(([headCondition, instruction], condition) => base.targets.map((target, i) => Object.freeze({
      id: `head-${headCondition}-${i + 1}`, point: base.targets[(i + condition) % base.targets.length].point, headCondition,
      instruction: `Keep looking at the dot. Return to neutral first, then: ${instruction} Use comfortable moderate motion, never force a pose.`,
    })))) })
}
export function headCalibrationVector(features: UnifiedFeatures) {
  if (!features.profiles.full.available || !features.profiles.full.provisionalCalibrationSuitable || !features.metadata.openEyeGuard) return null
  const pose = features.groups.headPose.values, head = features.groups.headPosition.values
  return pose && head ? [pose[0], pose[1], pose[2], head[0], head[1], head[4]] : null
}
/** Native image X increases rightward: anatomical left is native +X.
 * Pose signs have not been physically established; rotation direction remains
 * an explicit developer confirmation, never inferred from preview mirroring. */
export function headConditionEvidence(condition: string, vector: readonly number[] | null, baseline: readonly number[] | null) {
  const result = (achieved: boolean, status: string, reason: string, progress = 0) => ({ achieved, status, reason, progress: Math.max(0, Math.min(1, progress)) })
  if (!vector || vector.length !== 6 || !vector.every(Number.isFinite)) return result(false, 'tracking-unavailable', 'Tracking temporarily unavailable. Restore fresh Full-profile observations.')
  if (!baseline) return condition === 'neutral'
    ? result(true, 'ready', 'Ready to collect. Sit comfortably neutral; confirmation records the neutral movement baseline.', 1)
    : result(false, 'baseline-required', 'A neutral movement baseline is required. Cancel and prepare a new calibration.')
  if (baseline.length !== 6 || !baseline.every(Number.isFinite) || baseline[5] <= 0) return result(false, 'baseline-required', 'Neutral movement baseline is invalid. Cancel and prepare again.')
  const delta = vector.map((value, i) => value - baseline[i]), limits = HEAD_CALIBRATION_LIMITS
  if (condition === 'neutral') {
    const ratio = Math.max(...delta.slice(0, 3).map(value => Math.abs(value) / limits.neutralAngle), ...delta.slice(3, 5).map(value => Math.abs(value) / limits.neutralPosition), Math.abs(delta[5] / baseline[5]) / limits.neutralScale)
    return ratio <= 1 ? result(true, 'ready', 'Correct head condition detected. Hold position; ready to collect.', 1)
      : result(false, 'return-neutral', 'Return to your initial comfortable neutral position.', 1 / ratio)
  }
  if (!HEAD_CALIBRATION_CONDITIONS.some(([name]) => name === condition)) return result(false, 'unsupported', 'Unsupported head condition.')
  const axis = condition.startsWith('yaw') ? 0 : condition.startsWith('pitch') ? 1 : ['translate-left', 'translate-right'].includes(condition) ? 3 : ['translate-up', 'translate-down'].includes(condition) ? 4 : 5
  const sign = ['translate-right', 'translate-up', 'farther'].includes(condition) ? -1 : 1
  const value = axis < 3 ? Math.abs(delta[axis]) : sign * (axis === 5 ? delta[5] / baseline[5] : delta[axis])
  const min = axis < 3 ? limits.rotationMinDeg : axis < 5 ? limits.translationMin : limits.scaleMin, max = axis < 3 ? limits.rotationMaxDeg : axis < 5 ? limits.translationMax : limits.scaleMax
  if (value < -min * .2) return result(false, 'wrong-direction', 'Incorrect movement direction. Return toward neutral, then follow the arrow in your anatomical direction.')
  if (value < min) return result(false, value <= min * .1 ? 'waiting' : 'more', value <= min * .1 ? 'Waiting for movement. Follow the illustrated action.' : 'Move slightly more, comfortably; the required minimum is not reached.', value / min)
  if (value > max) return result(false, 'too-far', 'Movement exceeds the provisional comfortable range. Move slightly back toward neutral.', 1)
  return result(true, 'ready', axis < 3 ? 'Correct rotation magnitude detected. Confirm that you moved in the illustrated anatomical direction; hold position.' : 'Correct head condition detected. Hold position; ready to collect.', 1)
}
