import { sameContext, type CaptureContext } from '../contracts'
import type { FaceGeometry, HeadMeasurement } from './faceGeometry'
import { HEAD_FEATURE_SCHEMA_VERSION, orderedHeadFeatures, type HeadFeatures } from './headFeatureSchema'

export interface HeadReference {
  readonly visualMask?: import('./alignmentMask').AlignmentMask
  readonly schema: typeof HEAD_FEATURE_SCHEMA_VERSION
  readonly context: CaptureContext
  readonly geometry: FaceGeometry
  readonly capturedAtMs: number
  readonly windowStartMs: number
  readonly windowEndMs: number
  readonly sampleCount: number
}
export function relativeHead(measurement: HeadMeasurement, reference: HeadReference | null) {
  const unavailable = (reason: string) => ({ schema: HEAD_FEATURE_SCHEMA_VERSION, valid: false as const, reason, features: null, vector: null })
  if (!measurement.valid || !measurement.context) return unavailable(measurement.reason ?? 'invalid-geometry')
  if (!reference) return unavailable('no-head-reference')
  if (reference.schema !== HEAD_FEATURE_SCHEMA_VERSION || !sameContext(measurement.context, reference.context)) return unavailable('reference-context-changed')
  const current = measurement.geometry, ref = reference.geometry
  if (current.imageWidth !== ref.imageWidth || current.imageHeight !== ref.imageHeight) return unavailable('reference-image-geometry-changed')
  if (![ref.faceWidthPx, ref.faceHeightPx].every(n => Number.isFinite(n) && n > 1e-6)) return unavailable('invalid-reference-geometry')
  const features: HeadFeatures = Object.freeze({
    centerDxFaceWidths: (current.centerPx.x - ref.centerPx.x) / ref.faceWidthPx,
    centerDyFaceHeights: (current.centerPx.y - ref.centerPx.y) / ref.faceHeightPx,
    noseDxFaceWidths: (current.nosePx.x - ref.nosePx.x) / ref.faceWidthPx,
    noseDyFaceHeights: (current.nosePx.y - ref.nosePx.y) / ref.faceHeightPx,
    scaleRatio: current.faceWidthPx / ref.faceWidthPx,
  })
  if (!Object.values(features).every(Number.isFinite) || features.scaleRatio <= 0) return unavailable('nonfinite-relative-features')
  return { schema: HEAD_FEATURE_SCHEMA_VERSION, valid: true as const, reason: null, features, vector: orderedHeadFeatures(features) }
}
