import { type RegressionProfile } from '../regression/interactionFeatures'
import type { ModelComparison } from '../regression/contracts'
import type { CalibrationSession } from './session'
import { REGRESSION_PROFILES, type RegressionModel, type PredictionRow } from '../regression/contracts'
import { errorMetrics } from '../regression/evaluation'
import { predictGaze } from '../regression/model'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { compatibleViewportContexts } from '../coordinates/conversions'
import { sameContext } from '../contracts'
import type { ViewportContext } from '../coordinates/contracts'
import type { FeatureProfile } from '../features/featureSchema'

export type ValidationModels = Readonly<Record<FeatureProfile, RegressionModel> & Partial<Record<'interaction', RegressionModel>>>
export const validationProfiles = (models: ValidationModels): readonly RegressionProfile[] => [...REGRESSION_PROFILES, ...(models.interaction ? ['interaction' as const] : [])]
export function comparisonModels(comparison: ModelComparison): ValidationModels {
  if (comparison.status !== 'ready' || !comparison.profiles) throw new Error('baseline-models-not-ready')
  const p = comparison.profiles
  return Object.freeze({ eyeOnly: p.eyeOnly.fit.model!, eyeRotation: p.eyeRotation.fit.model!, full: p.full.fit.model!, ...(p.interaction?.fit.model ? { interaction: p.interaction.fit.model } : {}) })
}
/** Held-out observations remain in the collector only. Projection to prediction
 * input reuses the unchanged production validator and ridge predictor. */
export function independentValidationReport(validation: CalibrationSession, training: CalibrationSession, models: ValidationModels, viewport: ViewportContext, now: number) {
  if (validation.purpose !== 'validation' || validation.phase !== 'completed' || training.purpose !== 'training' || training.phase !== 'completed'
    || !validation.compatibleViewport(viewport) || !training.compatibleViewport(viewport)) throw new Error('independent-validation-not-completed-or-compatible')
  const samples = validation.getCompletedSamples(), first = samples[0]?.metadata
  if (!first || REGRESSION_PROFILES.some(name => models[name].context.calibrationSessionId !== training.id
    || models[name].context.referenceId !== first.referenceId || !sameContext(models[name].context.capture, first.identity.context)
    || !compatibleViewportContexts(models[name].context.viewport, viewport))) throw new Error('independent-validation-model-context-mismatch')
  const trainingFrames = new Set(training.getCompletedSamples().map(sample => sample.metadata.identity.frameId))
  if (samples.some(sample => trainingFrames.has(sample.metadata.identity.frameId) || sample.metadata.provenance?.source !== 'validation')) throw new Error('validation-training-frame-overlap')
  const rejected = validation.summary().rejectedObservations
  const byFrame = new Map<RegressionProfile, Map<number, PredictionRow>>()
  const profiles = validationProfiles(models).map(profile => {
    const rows: PredictionRow[] = []
    const frames = new Map<number, PredictionRow>(); byFrame.set(profile, frames)
    for (const sample of samples) {
      const identity = sample.metadata.identity
      const groups = Object.fromEntries(['eye', 'headPosition', 'headPose'].map(key => [key, { valid: true, geometryValid: true, synchronized: true, identity, reason: null }]))
      // This is a retained eligible sample, not a reconstruction of facial geometry.
      const features = { schema: sample.metadata.featureSchema, metadata: { identity, reference: { id: sample.metadata.referenceId }, componentSchemas: sample.metadata.componentSchemas, openEyeGuard: true }, groups,
        profiles: Object.fromEntries(REGRESSION_PROFILES.map(name => [name, { ...sample.profiles[name], available: !!sample.profiles[name], provisionalCalibrationSuitable: !!sample.profiles[name] }])) } as unknown as UnifiedFeatures
      const prediction = predictGaze(models[profile]!, features, { viewport, calibrationSessionId: training.id, calibrationStatus: training.phase }, identity.timestampMs)
      if (prediction.available) { const row = { targetId: sample.metadata.targetId, expected: sample.metadata.targetNormalized, predicted: prediction.raw }; rows.push(row); frames.set(identity.frameId, row) }
    }
    const metrics = rows.length ? errorMetrics(rows, viewport.width, viewport.height) : null
    return { profile, modelId: models[profile]!.id, metrics, rmseXCssPx: metrics ? metrics.rmseXNormalized * viewport.width : null,
      rmseYCssPx: metrics ? metrics.rmseYNormalized * viewport.height : null,
      validPredictionRate: samples.length + rejected ? rows.length / (samples.length + rejected) : null,
      outOfBoundsPredictionRate: rows.length ? rows.filter(row => row.predicted.x < 0 || row.predicted.x > 1 || row.predicted.y < 0 || row.predicted.y > 1).length / rows.length : null,
      perTarget: validation.protocol.targets.map(target => { const selected = rows.filter(row => row.targetId === target.id); return { targetId: target.id, metrics: selected.length ? errorMetrics(selected, viewport.width, viewport.height) : null } }) }
  })
  const commonFrames = samples.map(sample => sample.metadata.identity.frameId).filter(frame => validationProfiles(models).every(name => byFrame.get(name)!.has(frame)))
  return { schema: 'omnisign.gaze.independent-validation.v1', protocol: 'fixed-independent-six-v1', trainingSessionId: training.id, validationSessionId: validation.id, atMs: now,
    acceptedObservations: samples.length, rejectedObservations: rejected, durationMs: validation.summary().elapsedMs,
    validityRateDenominator: 'Retained eligible validation observations plus collection-window rejections across attempts; settling observations are excluded.',
    tuningPolicy: 'Validation observations are never fitted or used to tune lambda/delay. Retrying/refitting after viewing results requires a new independent study.',
    comparisonProfiles: validationProfiles(models), commonFrameObservations: commonFrames.length,
    profiles: profiles.map(row => ({ ...row, commonFrameMetrics: commonFrames.length ? errorMetrics(commonFrames.map(frame => byFrame.get(row.profile)!.get(frame)!), viewport.width, viewport.height) : null })) }
}
export type IndependentReport = ReturnType<typeof independentValidationReport>
