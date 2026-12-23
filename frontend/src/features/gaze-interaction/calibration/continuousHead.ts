import { createTrajectory } from './motion'
import { HEAD_CALIBRATION_CONDITIONS, HEAD_CALIBRATION_LIMITS, headConditionEvidence } from './headAware'
import type { CalibrationSample } from './session'
export const SMART_LIMITS = Object.freeze({ minDurationMs: 8000, maxDurationMs: 16000, maxActiveMs: 180000, maxRetries: 2, minSpatialBins: 10, minQuartileSamples: 3, minEyeRange: .0001 })
export interface PoseDirections { verified: boolean; yawLeft: 1 | -1; pitchUp: 1 | -1 }
export const UNVERIFIED_DIRECTIONS: PoseDirections = Object.freeze({ verified: false, yawLeft: 1, pitchUp: -1 })
export function continuousHeadProtocol() {
  return Object.freeze({ version: 'omnisign.gaze.calibration.protocol.v1' as const, layout: 'continuousHeadAware' as const, margin: .08,
    order: 'same-complete-trajectory-under-eleven-observed-head-conditions', targets: Object.freeze(HEAD_CALIBRATION_CONDITIONS.map(([headCondition, instruction], i) => Object.freeze({ id: `trajectory-${i + 1}`, point: Object.freeze({ x: .08, y: .08 }), headCondition, instruction }))) })
}
export function observedHeadCondition(condition: string, vector: readonly number[] | null, baseline: readonly number[] | null, directions: PoseDirections) {
  const base = headConditionEvidence(condition === 'return-neutral' ? 'neutral' : condition, vector, baseline)
  if (!/^(yaw|pitch)-/.test(condition) || !vector || !baseline || !directions.verified) return base
  const axis = condition.startsWith('yaw') ? 0 : 1, sign = axis === 0 ? directions.yawLeft * (condition.endsWith('left') ? 1 : -1) : directions.pitchUp * (condition.endsWith('up') ? 1 : -1)
  if ((vector[axis] - baseline[axis]) * sign < -HEAD_CALIBRATION_LIMITS.rotationMinDeg * .2) return { achieved: false, status: 'wrong-direction', reason: 'signed-relative-pose-opposite-requested-direction', progress: 0 }
  return base
}
export function continuousCoverage(rows: readonly CalibrationSample[]) {
  const bins = new Set(rows.map(row => `${Math.min(3, Math.floor(row.metadata.targetNormalized.x * 4))}:${Math.min(3, Math.floor(row.metadata.targetNormalized.y * 4))}`)), quartiles = [0, 0, 0, 0]
  for (const row of rows) if (row.metadata.provenance?.trajectoryProgress != null) quartiles[Math.min(3, Math.floor(row.metadata.provenance.trajectoryProgress * 4))]++
  const eyeRanges = [0, 1].map(i => { const values = rows.flatMap(row => row.profiles.full ? [row.profiles.full.vector[i]] : []); return values.length ? Math.max(...values) - Math.min(...values) : 0 })
  return { spatialBins: bins.size, totalSpatialBins: 16, temporalQuartiles: quartiles, eyeRanges,
    sufficient: bins.size >= SMART_LIMITS.minSpatialBins && quartiles.every(n => n >= SMART_LIMITS.minQuartileSamples) && eyeRanges.every(n => n >= SMART_LIMITS.minEyeRange) }
}

/** A planned play area, not a correction to observations/predictions. Leaves fixed UI lanes. */
export function continuousHeadTrajectory(width: number, height: number, speed: number) {
  const path = createTrajectory(width, height * .58, speed, .08, 3, true)
  return Object.freeze({ ...path, point(progress: number) { const p = path.point(progress); return Object.freeze({ x: p.x, y: .17 + p.y * .58 }) } })
}
