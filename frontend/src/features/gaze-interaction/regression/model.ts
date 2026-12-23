import { sameContext } from '../contracts'
import { CALIBRATION_SAMPLE_SCHEMA, type CalibrationPhase } from '../calibration/session'
import { clampNormalizedForDisplay, compatibleViewportContexts } from '../coordinates/conversions'
import type { Point2, ViewportContext } from '../coordinates/contracts'
import { FEATURE_PROFILES, GAZE_FEATURE_SCHEMA_VERSION, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { currentComponentSchemas } from './dataset'
import { REGRESSION_MODEL_SCHEMA, RIDGE_DEFAULT_LAMBDA, type FitOutcome, type RegressionDataset, type RegressionModel } from './contracts'
import { fitStandardizedRidge, predictVector } from './ridgeMath'
import { regressionDefinition, regressionVector, sourceProfile, INTERACTION_MODEL_SCHEMA, INTERACTION_TRANSFORM_SCHEMA, type RegressionProfile } from './interactionFeatures'
let modelSequence = 0
export function fitRidgeModel(dataset: RegressionDataset, profile: RegressionProfile, createdAtMs: number, lambda = RIDGE_DEFAULT_LAMBDA): FitOutcome {
  try {
    if (!Number.isFinite(createdAtMs) || createdAtMs < 0) throw new Error('invalid-model-creation-time')
    const definition = regressionDefinition(profile)
    if (!definition) throw new Error('unknown-feature-profile')
    if (!dataset.context.viewport.valid || !dataset.context.referenceId || !currentComponentSchemas(dataset.context.componentSchemas)) throw new Error('incompatible-training-context')
    const samples = dataset.samples, targets = new Set(samples.map(sample => sample.metadata.targetId))
    if (samples.length < Math.max(20, definition.dimension + 2)) throw new Error('insufficient-training-samples')
    if (targets.size < 4) throw new Error('insufficient-distinct-training-targets')
    const inputs = samples.map(sample => {
      const values = sample.profiles[sourceProfile(profile)]
      if (sample.metadata.provenance?.source === 'validation') throw new Error('independent-validation-sample-in-training')
      if (sample.schema !== CALIBRATION_SAMPLE_SCHEMA || sample.metadata.featureSchema !== GAZE_FEATURE_SCHEMA_VERSION
        || !currentComponentSchemas(sample.metadata.componentSchemas) || !sample.metadata.geometryValid || !sample.metadata.openEyeGuard
        || !sample.metadata.allProfilesEligible) throw new Error('invalid-training-schema-or-eligibility')
      if (!values || values.order.join('|') !== FEATURE_PROFILES[sourceProfile(profile)].order.join('|') || values.vector.length !== FEATURE_PROFILES[sourceProfile(profile)].dimension) throw new Error('incompatible-training-profile')
      if (sample.metadata.sessionId !== dataset.context.calibrationSessionId || sample.metadata.referenceId !== dataset.context.referenceId
        || sample.metadata.viewportId !== dataset.context.viewport.id || sample.metadata.viewportRevision !== dataset.context.viewport.revision
        || !sameContext(sample.metadata.identity.context, dataset.context.capture)) throw new Error('incompatible-training-sample-context')
      if (profile === 'interaction' && values.referenceId !== dataset.context.referenceId) throw new Error('incompatible-interaction-reference')
      return regressionVector(profile, values.vector)
    })
    const labels = samples.map(sample => [sample.metadata.targetNormalized.x, sample.metadata.targetNormalized.y])
    if (labels.some(point => point.some(value => !Number.isFinite(value) || value < 0 || value > 1))) throw new Error('invalid-training-labels')
    const mx = labels.reduce((sum, point) => sum + point[0] / labels.length, 0), my = labels.reduce((sum, point) => sum + point[1] / labels.length, 0)
    let xx = 0, xy = 0, yy = 0
    for (const point of labels) { const x = point[0] - mx, y = point[1] - my; xx += x * x; xy += x * y; yy += y * y }
    if (xx * yy - xy * xy <= 1e-12 * samples.length * samples.length) throw new Error('degenerate-target-label-geometry')
    const parameters = fitStandardizedRidge(inputs, labels, lambda)
    const model: RegressionModel = Object.freeze({ schema: profile === 'interaction' ? INTERACTION_MODEL_SCHEMA : REGRESSION_MODEL_SCHEMA, ...(profile === 'interaction' ? { transformation: INTERACTION_TRANSFORM_SCHEMA } : {}), id: `gaze-ridge-${++modelSequence}`, profile,
      featureSchema: GAZE_FEATURE_SCHEMA_VERSION, order: Object.freeze([...definition.order]), context: dataset.context,
      trainingSamples: samples.length, trainingTargets: targets.size, parameters,
      regularization: Object.freeze({ lambda, objective: 'mean-squared-error-plus-lambda-l2' as const, interceptPenalized: false as const }),
      solver: 'augmented-householder-qr', fitStatus: 'fitted', failureReason: null, createdAtMs })
    return Object.freeze({ status: 'fitted', model, reason: null })
  } catch (error) { return Object.freeze({ status: 'failed', model: null, reason: error instanceof Error ? error.message : 'model-fit-failed' }) }
}
export function predictGaze(model: RegressionModel, features: UnifiedFeatures,
  context: { viewport: ViewportContext; calibrationSessionId: string; calibrationStatus: CalibrationPhase }, now: number) {
  const identity = features.metadata.identity
  const base = { modelId: model.id, inputIdentity: identity }
  const fail = (reason: string, compatibility: 'compatible' | 'incompatible' | 'unavailable') => Object.freeze({ ...base, available: false as const,
    raw: null, outOfBounds: null, contextCompatibility: compatibility, reason })
  if ((model.profile === 'interaction' ? model.schema !== INTERACTION_MODEL_SCHEMA || model.transformation !== INTERACTION_TRANSFORM_SCHEMA : model.schema !== REGRESSION_MODEL_SCHEMA || model.transformation !== undefined) || model.fitStatus !== 'fitted' || model.featureSchema !== GAZE_FEATURE_SCHEMA_VERSION
    || features.schema !== model.featureSchema || !currentComponentSchemas(features.metadata.componentSchemas)
    || !currentComponentSchemas(model.context.componentSchemas)) return fail('feature-or-model-schema-mismatch', 'incompatible')
  if (context.calibrationStatus !== 'completed' || context.calibrationSessionId !== model.context.calibrationSessionId || !compatibleViewportContexts(model.context.viewport, context.viewport)
    || features.metadata.reference.id !== model.context.referenceId) return fail('calibration-viewport-or-reference-mismatch', 'incompatible')
  if (!identity) return fail('missing-observation-identity', 'unavailable')
  if (!sameContext(identity.context, model.context.capture) || identity.sessionId !== model.context.capture.sessionId || identity.revision !== model.context.capture.revision) return fail('camera-context-mismatch', 'incompatible')
  if (![identity.frameId, identity.sessionId, identity.revision].every(value => Number.isSafeInteger(value) && value >= 0)
    || !Number.isFinite(identity.mediaTimeSeconds) || identity.mediaTimeSeconds < 0 || !Number.isFinite(now) || !Number.isFinite(identity.timestampMs)
    || identity.timestampMs < 0 || identity.timestampMs > now || now - identity.timestampMs > 250) return fail('stale-or-invalid-observation', 'compatible')
  const inputProfile = sourceProfile(model.profile), profile = features.profiles[inputProfile], definition = regressionDefinition(model.profile)
  if (!profile || !definition || model.order.join('|') !== definition.order.join('|') || profile.order.join('|') !== FEATURE_PROFILES[inputProfile].order.join('|')
    || !profile.available || !profile.provisionalCalibrationSuitable || !features.metadata.openEyeGuard || !profile.vector
    || profile.vector.length !== FEATURE_PROFILES[inputProfile].dimension || (inputProfile === 'full' && profile.referenceId !== model.context.referenceId)) return fail('invalid-required-feature-profile', 'compatible')
  const groups = model.profile === 'eyeOnly' ? [features.groups.eye] : model.profile === 'eyeRotation' ? [features.groups.eye, features.groups.headPose] : Object.values(features.groups)
  if (!groups.every(group => group.valid && group.geometryValid && group.synchronized && group.identity
    && group.identity.frameId === identity.frameId && group.identity.timestampMs === identity.timestampMs && group.identity.mediaTimeSeconds === identity.mediaTimeSeconds
    && group.identity.sessionId === identity.sessionId && group.identity.revision === identity.revision && sameContext(group.identity.context, identity.context))) return fail('incompatible-component-frame', 'compatible')
  try {
    if (model.parameters.means.length !== definition.dimension) return fail('invalid-model-dimension', 'incompatible')
    const raw = predictVector(model.parameters, regressionVector(model.profile, profile.vector))
    return Object.freeze({ ...base, available: true as const, raw, outOfBounds: raw.x < 0 || raw.x > 1 || raw.y < 0 || raw.y > 1,
      contextCompatibility: 'compatible' as const, reason: null })
  } catch (error) { return fail(error instanceof Error ? error.message : 'prediction-failed', 'compatible') }
}
/** Optional future display operation, never used by the raw predictor or evaluation. */
export function boundedGazeCoordinates(raw: Point2) { return clampNormalizedForDisplay(raw) }
