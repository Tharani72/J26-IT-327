import { type CalibrationSession, type CalibrationSample } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import { FEATURE_PROFILES, GAZE_FEATURE_ORDER, GAZE_FEATURE_SCHEMA_VERSION, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { headReferenceId } from '../features/unifiedFeatures'
import type { HeadReference } from '../geometry/relativeHead'
import { sameContext } from '../contracts'
import { completedRegressionData } from '../regression/dataset'
import { predictVector } from '../regression/ridgeMath'
import { REGRESSION_PROFILES } from '../regression/contracts'
import { LiveGazeController, type LiveModels } from './liveGaze'

export const REPLAY_TOLERANCE = 1e-10
/** Reconstitutes already-collected numerical groups/identities, not landmarks or new extraction. */
export function replayFeatureObservation(sample: CalibrationSample): UnifiedFeatures {
  const identity = sample.metadata.identity, full = sample.profiles.full
  if (!full || !sample.metadata.allProfilesEligible) throw new Error('replay-requires-all-profile-sample')
  const group = (schema: string, values: readonly number[], referenceId: string | null = null) => ({ schema, values, referenceId,
    identity, synchronized: true, geometryValid: sample.metadata.geometryValid, valid: sample.metadata.geometryValid, reason: null })
  const profile = (name: FeatureProfile) => ({ dimension: FEATURE_PROFILES[name].dimension, order: sample.profiles[name]!.order,
    available: true, reasons: [], vector: sample.profiles[name]!.vector, referenceId: sample.profiles[name]!.referenceId,
    provisionalCalibrationSuitable: sample.metadata.openEyeGuard, suitabilityReasons: [], predictionEligibility: 'not-defined' as const })
  return { schema: sample.metadata.featureSchema as typeof GAZE_FEATURE_SCHEMA_VERSION, order: GAZE_FEATURE_ORDER,
    candidateValues: full.vector, availableFeatureCount: 18, totalCandidateFeatureCount: 18,
    metadata: { identity, reference: { id: sample.metadata.referenceId, available: true, reason: null }, componentSchemas: sample.metadata.componentSchemas,
      openEyeGuard: sample.metadata.openEyeGuard, sameFrameConsistent: true, reason: null },
    groups: { eye: group(sample.metadata.componentSchemas.eye, full.vector.slice(0, 10)), headPosition: group(sample.metadata.componentSchemas.headPosition, full.vector.slice(10, 15), sample.metadata.referenceId),
      headPose: group(sample.metadata.componentSchemas.headPose, full.vector.slice(15)) },
    profiles: { eyeOnly: profile('eyeOnly'), eyeRotation: profile('eyeRotation'), full: profile('full') } }
}
export function createLiveAudit(session: CalibrationSession, viewport: ViewportContext, models: LiveModels) {
  try {
    const data = completedRegressionData(session, viewport)
    const replay = REGRESSION_PROFILES.map(profile => {
      const controller = new LiveGazeController(models, 'replay'); controller.start(profile)
      let compared = 0, failures = 0, maxAbsoluteDifference = 0
      const reasons = new Set<string>()
      for (const sample of data.samples) {
        const expected = predictVector(models[profile].parameters, sample.profiles[profile]!.vector)
        const actual = controller.update(replayFeatureObservation(sample), { viewport, calibrationSessionId: session.id,
          calibrationStatus: session.phase, trackingContext: sample.metadata.identity.context, running: true }, sample.metadata.identity.timestampMs)
        if (!actual.raw) { failures++; reasons.add(actual.reason ?? actual.phase); continue }
        compared++
        const difference = Math.max(Math.abs(expected.x - actual.raw.x), Math.abs(expected.y - actual.raw.y))
        maxAbsoluteDifference = Math.max(maxAbsoluteDifference, difference)
        if (difference > REPLAY_TOLERANCE * Math.max(1, Math.abs(expected.x), Math.abs(expected.y))) { failures++; reasons.add('numerical-prediction-divergence') }
      }
      controller.dispose()
      return { profile, compared, failures, maxAbsoluteDifference, reasons: [...reasons] }
    })
    const ranges = Object.fromEntries(REGRESSION_PROFILES.map(profile => [profile, FEATURE_PROFILES[profile].order.map((name, index) => {
      const values = data.samples.map(sample => sample.profiles[profile]!.vector[index])
      return { name, minimum: Math.min(...values), maximum: Math.max(...values), mean: models[profile].parameters.means[index], scale: models[profile].parameters.scales[index], constant: models[profile].parameters.constant[index] }
    })])) as Record<FeatureProfile, FeatureRange[]>
    return { status: replay.every(result => result.failures === 0 && result.compared === data.samples.length) ? 'equivalent' as const : 'divergent' as const,
      reason: null, tolerance: REPLAY_TOLERANCE, replay, ranges, sampleCount: data.samples.length }
  } catch (error) { return { status: 'unavailable' as const, reason: error instanceof Error ? error.message : 'audit-unavailable', tolerance: REPLAY_TOLERANCE,
    replay: [], ranges: null, sampleCount: 0 } }
}
interface FeatureRange { name: string; minimum: number; maximum: number; mean: number; scale: number; constant: boolean }
export function featureDeviations(ranges: readonly FeatureRange[], features: UnifiedFeatures, profile: FeatureProfile, models: LiveModels) {
  const model = models[profile]
  const compatible = features.schema === model.featureSchema && features.profiles[profile].order.join('|') === model.order.join('|')
    && Object.keys(model.context.componentSchemas).every(name => features.metadata.componentSchemas[name as keyof typeof model.context.componentSchemas] === model.context.componentSchemas[name as keyof typeof model.context.componentSchemas])
  const values = compatible ? features.profiles[profile].vector : null
  const rows = ranges.map((range, index) => {
    const value = values?.[index] ?? null, finite = value !== null && Number.isFinite(value)
    const z = finite ? range.constant ? 0 : (value - range.mean) / range.scale : null
    const outside = finite && (value < range.minimum - 1e-12 || value > range.maximum + 1e-12)
    return { ...range, value, nonfinite: value !== null && (!Number.isFinite(value) || (z !== null && !Number.isFinite(z))), unavailable: value === null, z, outside,
      excessive: z !== null && Math.abs(z) > 6, contributionX: z === null ? null : z * model.parameters.coefficientsX[index], contributionY: z === null ? null : z * model.parameters.coefficientsY[index] }
  })
  const dominating = rows.filter(row => row.contributionX !== null).sort((a, b) => Math.hypot(b.contributionX!, b.contributionY!) - Math.hypot(a.contributionX!, a.contributionY!)).slice(0, 3).map(row => row.name)
  return { compatible, rows, outsideNames: rows.filter(row => row.outside).map(row => row.name), excessiveNames: rows.filter(row => row.excessive).map(row => row.name),
    constantNames: rows.filter(row => row.constant).map(row => row.name), nonfiniteCount: rows.filter(row => row.nonfinite).length,
    unavailableCount: rows.filter(row => row.unavailable).length, dominating }
}
export function referenceAudit(expected: HeadReference | null, current: HeadReference | null, modelReferenceId: string) {
  if (!expected || !current) return { available: false, compatible: false, sameObject: false, sameValues: false, reason: 'reference-value-baseline-or-current-reference-unavailable' }
  const values = (reference: HeadReference) => { const g = reference.geometry; return [reference.capturedAtMs, reference.windowStartMs, reference.windowEndMs, reference.sampleCount,
    g.imageWidth, g.imageHeight, g.faceWidthPx, g.faceHeightPx, g.centerPx.x, g.centerPx.y, g.nosePx.x, g.nosePx.y] }
  const before = values(expected), after = values(current)
  const sameValues = expected.schema === current.schema && sameContext(expected.context, current.context) && before.every((value, index) => value === after[index])
  return { available: true, compatible: sameValues && headReferenceId(expected) === modelReferenceId && headReferenceId(current) === modelReferenceId,
    sameObject: expected === current, sameValues, reason: sameValues ? null : 'reference-values-or-context-changed' }
}
export function outOfBoundsReason(raw: { x: number; y: number } | null) {
  if (!raw) return 'prediction-unavailable'
  return [raw.x < 0 ? 'X below 0' : raw.x > 1 ? 'X above 1' : '', raw.y < 0 ? 'Y below 0' : raw.y > 1 ? 'Y above 1' : ''].filter(Boolean).join('; ') || 'within normalized viewport'
}
