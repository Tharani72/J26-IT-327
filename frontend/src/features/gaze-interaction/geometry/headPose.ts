import { isFresh, validateObservation, type CaptureContext, type FaceObservation, type FacialTransformation } from '../contracts'
import { HEAD_POSE_SCHEMA_VERSION, type HeadPoseAngles } from './headPoseSchema'

export const POSE_TOLERANCES = Object.freeze({ affine: 1e-5, scaleMin: 1e-8, similarity: .02, singularCosYaw: 1e-4 })
type Vec3 = readonly [number, number, number]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: Vec3) => Math.hypot(...a)
const divide = (a: Vec3, n: number): Vec3 => [a[0] / n, a[1] / n, a[2] / n]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export type PoseRotationResult =
  | { valid: true; rotationValid: true; singular: false; reason: null; angles: HeadPoseAngles; rotation: readonly number[] }
  | { valid: false; rotationValid: boolean; singular: boolean; reason: string; angles: null; rotation: null }
/** Pure native similarity-transform validation and independent ZYX Euler decomposition. */
export function poseFromMatrix(matrix: FacialTransformation | null | undefined): PoseRotationResult {
  const unavailable = (reason: string, rotationValid = false, singular = false): PoseRotationResult =>
    ({ valid: false, rotationValid, singular, reason, angles: null, rotation: null })
  if (!matrix) return unavailable('missing-transformation-matrix')
  if (matrix.rows !== 4 || matrix.columns !== 4 || !Array.isArray(matrix.data) || matrix.data.length !== 16) return unavailable('invalid-matrix-dimensions')
  if (matrix.layout !== 'column-major') return unavailable('unsupported-matrix-layout')
  const m = matrix.data
  if (!Array.from(m).every(Number.isFinite)) return unavailable('nonfinite-matrix')
  if ([m[3], m[7], m[11], m[15] - 1].some(n => Math.abs(n) > POSE_TOLERANCES.affine)) return unavailable('non-affine-matrix')
  const columns: Vec3[] = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]]
  const lengths = columns.map(norm), scale = lengths.reduce((sum, n) => sum + n / 3, 0)
  if (!Number.isFinite(scale) || lengths.some(n => !Number.isFinite(n) || n <= POSE_TOLERANCES.scaleMin)) return unavailable('degenerate-scale')
  if (lengths.some(n => Math.abs(n / scale - 1) > POSE_TOLERANCES.similarity)) return unavailable('nonuniform-scale')
  const normalized = columns.map(c => divide(c, scale))
  if (dot(cross(normalized[0], normalized[1]), normalized[2]) <= 0) return unavailable('reflected-or-degenerate-rotation')
  if (Math.max(Math.abs(dot(normalized[0], normalized[1])), Math.abs(dot(normalized[0], normalized[2])), Math.abs(dot(normalized[1], normalized[2]))) > POSE_TOLERANCES.similarity) return unavailable('excessive-shear')
  // Gram-Schmidt repairs only already-small similarity deviations, not arbitrary affine input.
  const x = divide(columns[0], lengths[0]), projection = dot(columns[1], x)
  const yRaw: Vec3 = [columns[1][0] - projection * x[0], columns[1][1] - projection * x[1], columns[1][2] - projection * x[2]]
  if (norm(yRaw) <= POSE_TOLERANCES.scaleMin) return unavailable('degenerate-rotation')
  const y = divide(yRaw, norm(yRaw)), z = cross(x, y)
  const corrected = [x, y, z]
  if (corrected.some((c, i) => c.some((value, j) => !Number.isFinite(value) || Math.abs(value - normalized[i][j]) > POSE_TOLERANCES.similarity))) return unavailable('excessive-rotation-correction')
  const cosYaw = Math.hypot(x[0], x[1])
  if (cosYaw < POSE_TOLERANCES.singularCosYaw) return unavailable('euler-singularity-or-near-singularity', true, true)
  const degrees = 180 / Math.PI
  const angles: HeadPoseAngles = Object.freeze({ yawDeg: Math.atan2(-x[2], cosYaw) * degrees,
    pitchDeg: Math.atan2(y[2], z[2]) * degrees, rollDeg: Math.atan2(x[1], x[0]) * degrees })
  if (!Object.values(angles).every(Number.isFinite)) return unavailable('nonfinite-angles')
  // Internal row-major 3×3 for diagnostics/reconstruction; input remains explicitly column-major.
  return { valid: true, rotationValid: true, singular: false, reason: null, angles,
    rotation: Object.freeze([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]) }
}
export function extractHeadPose(observation: FaceObservation | null, context: CaptureContext | null, now: number) {
  const metadata = { schema: HEAD_POSE_SCHEMA_VERSION, convention: 'canonical-to-runtime.RzRyRx.native.v1' as const }
  const unavailable = (reason: string) => ({ ...metadata, valid: false as const, rotationValid: false, singular: false, reason,
    angles: null, rotation: null, frame: null, context: null })
  if (!observation || !context) return unavailable('no-current-observation')
  try { validateObservation(observation) } catch { return unavailable('invalid-observation') }
  if (!Number.isFinite(now) || !isFresh(observation, context, now)) return unavailable('stale-or-changed-context')
  if (!observation.landmarks.length) return unavailable('no-face')
  const result = observation.poseMatrixReason
    ? { valid: false as const, rotationValid: false, singular: false, reason: observation.poseMatrixReason, angles: null, rotation: null }
    : poseFromMatrix(observation.facialTransformation)
  return { ...metadata, ...result, frame: Object.freeze({ sessionId: context.sessionId, revision: context.revision,
    frameId: observation.frameId, timestampMs: observation.timestampMs }), context: Object.freeze({ ...context }) }
}
