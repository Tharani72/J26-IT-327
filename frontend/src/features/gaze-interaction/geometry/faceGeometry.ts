import { isFresh, validateObservation, type CaptureContext, type FaceObservation, type Landmark } from '../contracts'

/** Index facts: pinned MediaPipe face oval and canonical mesh, Apache-2.0.
 * Nose is a midline anterior reference, not a claim of a physical nose-tip location.
 */
export const FACE_ANCHORS = Object.freeze({ sideA: 234, sideB: 454, top: 10, bottom: 152, nose: 1 })
export interface FacePoint { readonly x: number; readonly y: number }
export interface FaceGeometry {
  readonly imageWidth: number
  readonly imageHeight: number
  readonly centerPx: FacePoint
  readonly nosePx: FacePoint
  readonly faceWidthPx: number
  readonly faceHeightPx: number
}
export type LandmarkValidity = Readonly<Record<number, 'valid' | 'missing' | 'nonfinite' | 'out-of-frame'>>
export type FaceGeometryResult =
  | { readonly valid: true; readonly geometry: FaceGeometry; readonly reason: null; readonly landmarkValidity: LandmarkValidity }
  | { readonly valid: false; readonly geometry: null; readonly reason: string; readonly landmarkValidity: LandmarkValidity }
export type HeadMeasurement = FaceGeometryResult & {
  readonly frame: Readonly<{ sessionId: number; revision: number; frameId: number; timestampMs: number }> | null
  readonly context: CaptureContext | null
}
const invalid = (reason: string, landmarkValidity: LandmarkValidity = {}): FaceGeometryResult =>
  ({ valid: false, geometry: null, reason, landmarkValidity })
/** Independently specified 2D Euclidean pixel geometry; no SDK objects or metric depth. */
export function calculateFaceGeometry(points: readonly Landmark[], width: number, height: number): FaceGeometryResult {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) return invalid('invalid-image-dimensions')
  const validity: Record<number, 'valid' | 'missing' | 'nonfinite' | 'out-of-frame'> = {}
  for (const index of Object.values(FACE_ANCHORS)) {
    const p = points[index]
    validity[index] = !p ? 'missing' : ![p.x, p.y, p.z].every(Number.isFinite) ? 'nonfinite'
      : p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 'out-of-frame' : 'valid'
  }
  const bad = Object.entries(validity).find(([, status]) => status !== 'valid')
  if (bad) return invalid(`${bad[1]}-landmark:${bad[0]}`, Object.freeze(validity))
  const pixel = (index: number): FacePoint => ({ x: points[index].x * width, y: points[index].y * height })
  const a = pixel(FACE_ANCHORS.sideA), b = pixel(FACE_ANCHORS.sideB)
  const top = pixel(FACE_ANCHORS.top), bottom = pixel(FACE_ANCHORS.bottom)
  const faceWidthPx = Math.hypot(b.x - a.x, b.y - a.y)
  const faceHeightPx = Math.hypot(bottom.x - top.x, bottom.y - top.y)
  if (faceWidthPx <= 1e-6 || faceHeightPx <= 1e-6) return invalid('degenerate-face-geometry', Object.freeze(validity))
  const geometry: FaceGeometry = Object.freeze({ imageWidth: width, imageHeight: height,
    centerPx: Object.freeze({ x: (a.x + b.x + top.x + bottom.x) / 4, y: (a.y + b.y + top.y + bottom.y) / 4 }),
    nosePx: Object.freeze(pixel(FACE_ANCHORS.nose)), faceWidthPx, faceHeightPx })
  return { valid: true, geometry, reason: null, landmarkValidity: Object.freeze(validity) }
}
export function measureHead(observation: FaceObservation | null, context: CaptureContext | null, now: number): HeadMeasurement {
  const unavailable = (reason: string): HeadMeasurement => ({ ...invalid(reason), frame: null, context: null })
  if (!observation || !context) return unavailable('no-current-observation')
  try { validateObservation(observation) } catch { return unavailable('invalid-observation') }
  if (!Number.isFinite(now) || !isFresh(observation, context, now)) return unavailable('stale-or-changed-context')
  if (!observation.landmarks.length) return unavailable('no-face')
  const result = calculateFaceGeometry(observation.landmarks, context.width, context.height)
  return { ...result, context: Object.freeze({ ...context }), frame: Object.freeze({ sessionId: context.sessionId,
    revision: context.revision, frameId: observation.frameId, timestampMs: observation.timestampMs }) }
}
