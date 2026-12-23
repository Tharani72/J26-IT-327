import { sameContext, type CaptureContext } from '../contracts'
import type { HeadMeasurement } from '../geometry/faceGeometry'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
/** Additional automatic-preparation guards, not physical distance measurements
 * or modifications to the existing reference/feature eligibility requirements. */
export const POSITION_LIMITS = Object.freeze({ minCenterX: .32, maxCenterX: .68, minCenterY: .30, maxCenterY: .70, minHeightFraction: .25, maxHeightFraction: .75, maxYawPitchDeg: 10, maxRollDeg: 8 })
export function initialPosition(measurement: HeadMeasurement | null | undefined, features: UnifiedFeatures, context: CaptureContext | null, now: number) {
  const result = (ready: boolean, condition: string, reason: string) => ({ ready, condition, reason })
  if (!context || !measurement?.valid || !measurement.frame || !measurement.context) return result(false, measurement?.reason?.includes('out-of-frame') ? 'farther' : 'neutral', measurement?.reason ?? 'no-current-observation')
  const identity = features.metadata.identity, frame = measurement.frame
  if (!identity || identity.sessionId !== context.sessionId || identity.revision !== context.revision || frame.sessionId !== context.sessionId || frame.revision !== context.revision || !sameContext(context, measurement.context) || !sameContext(context, identity.context) || frame.frameId !== identity.frameId || frame.timestampMs !== identity.timestampMs
    || now < frame.timestampMs || now - frame.timestampMs > 250) return result(false, 'neutral', 'fresh-matching-position-observation-required')
  if (!features.groups.eye.valid || !features.metadata.openEyeGuard) return result(false, 'neutral', 'valid-open-eye-features-required-for-auto-preparation')
  const geometry = measurement.geometry, limits = POSITION_LIMITS
  const x = geometry.centerPx.x / geometry.imageWidth, y = geometry.centerPx.y / geometry.imageHeight, height = geometry.faceHeightPx / geometry.imageHeight
  if (![x, y, height].every(Number.isFinite) || geometry.imageWidth !== context.width || geometry.imageHeight !== context.height) return result(false, 'neutral', 'incompatible-native-image-geometry')
  if (height > limits.maxHeightFraction) return result(false, 'farther', 'apparent-face-too-large-not-metric-distance')
  if (height < limits.minHeightFraction) return result(false, 'closer', 'apparent-face-too-small-not-metric-distance')
  if (x > limits.maxCenterX) return result(false, 'translate-right', 'face-native-right-of-alignment-zone')
  if (x < limits.minCenterX) return result(false, 'translate-left', 'face-native-left-of-alignment-zone')
  if (y > limits.maxCenterY) return result(false, 'translate-up', 'face-below-alignment-zone')
  if (y < limits.minCenterY) return result(false, 'translate-down', 'face-above-alignment-zone')
  const pose = features.groups.headPose
  if (!pose.valid || !pose.synchronized || !pose.identity || pose.identity.frameId !== identity.frameId || pose.identity.timestampMs !== identity.timestampMs || pose.identity.mediaTimeSeconds !== identity.mediaTimeSeconds || pose.identity.sessionId !== identity.sessionId || pose.identity.revision !== identity.revision || !sameContext(pose.identity.context, context)
    || !pose.values || !pose.values.every(Number.isFinite)) return result(false, 'neutral', 'fresh-valid-orientation-required')
  if (Math.abs(pose.values[0]) > limits.maxYawPitchDeg || Math.abs(pose.values[1]) > limits.maxYawPitchDeg || Math.abs(pose.values[2]) > limits.maxRollDeg) return result(false, 'neutral', 'look-forward-with-comfortable-neutral-orientation')
  return result(true, 'neutral', 'aligned-await-existing-stable-reference-window')
}
