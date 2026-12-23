import { COMPARISON_PROFILES, regressionVector, sourceProfile, type RegressionProfile } from './interactionFeatures'
import type { TrainingStrategy } from '../calibration/trainingStrategies'
import type { CalibrationSession } from '../calibration/session'
import type { Point2, ViewportContext } from '../coordinates/contracts'
import type { FeatureProfile } from '../features/featureSchema'
import { completedRegressionData } from './dataset'
import { fitRidgeModel } from './model'
import { predictVector } from './ridgeMath'
import { REGRESSION_PROFILES, RIDGE_DEFAULT_LAMBDA, type ErrorMetrics, type Evaluation, type ModelComparison, type PredictionRow, type RegressionDataset } from './contracts'

export const unavailableEvaluation = (reason: string): Evaluation => Object.freeze({ status: 'unavailable', reason, metrics: null, perTarget: [], folds: [] })
function quantile(sorted: readonly number[], fraction: number) {
  const index = (sorted.length - 1) * fraction, low = Math.floor(index), weight = index - low
  return sorted[low] * (1 - weight) + sorted[Math.ceil(index)] * weight
}
export function errorMetrics(rows: readonly PredictionRow[], width: number, height: number): ErrorMetrics {
  if (!rows.length || ![width, height].every(value => Number.isFinite(value) && value > 0)) throw new Error('insufficient-or-invalid-evaluation-data')
  let normalized = 0, xx = 0, yy = 0, out = 0
  const pixels: number[] = []
  for (const row of rows) {
    if (![row.expected.x, row.expected.y, row.predicted.x, row.predicted.y].every(Number.isFinite)) throw new Error('nonfinite-evaluation')
    const dx = row.predicted.x - row.expected.x, dy = row.predicted.y - row.expected.y
    normalized += Math.hypot(dx, dy); xx += dx * dx; yy += dy * dy; pixels.push(Math.hypot(dx * width, dy * height))
    if (row.predicted.x < 0 || row.predicted.x > 1 || row.predicted.y < 0 || row.predicted.y > 1) out++
  }
  pixels.sort((a, b) => a - b)
  const metrics = { sampleCount: rows.length, targetCount: new Set(rows.map(row => row.targetId)).size,
    meanEuclideanNormalized: normalized / rows.length, rmseXNormalized: Math.sqrt(xx / rows.length), rmseYNormalized: Math.sqrt(yy / rows.length),
    meanEuclideanCssPx: pixels.reduce((sum, value) => sum + value / rows.length, 0), medianEuclideanCssPx: quantile(pixels, .5), p90EuclideanCssPx: quantile(pixels, .9), outOfBoundsCount: out }
  if (!Object.values(metrics).every(Number.isFinite)) throw new Error('evaluation-numerical-overflow')
  return Object.freeze(metrics)
}
export function summarizePredictionGroups(rows: readonly PredictionRow[], viewport: ViewportContext, folds: Evaluation['folds'] = []): Evaluation {
  const perTarget = [...new Set(rows.map(row => row.targetId))].map(targetId => {
    const target = rows.filter(row => row.targetId === targetId)
    const meanPredicted: Point2 = Object.freeze({ x: target.reduce((sum, row) => sum + row.predicted.x / target.length, 0), y: target.reduce((sum, row) => sum + row.predicted.y / target.length, 0) })
    return Object.freeze({ targetId, expected: target.every(row => row.expected.x === target[0].expected.x && row.expected.y === target[0].expected.y) ? target[0].expected : Object.freeze({ x: target.reduce((sum, row) => sum + row.expected.x / target.length, 0), y: target.reduce((sum, row) => sum + row.expected.y / target.length, 0) }), meanPredicted, metrics: errorMetrics(target, viewport.width, viewport.height) })
  })
  return Object.freeze({ status: 'available', reason: null, metrics: errorMetrics(rows, viewport.width, viewport.height), perTarget: Object.freeze(perTarget), folds: Object.freeze(folds) })
}
/** Grouped leave-one-target-out; no repeated target frames cross the fold boundary. */
export function evaluateProfile(dataset: RegressionDataset, profile: RegressionProfile, lambda: number, now: number, heldOut: boolean): Evaluation {
  try {
    const headAware = dataset.samples.some(sample => sample.metadata.provenance?.source === 'head-aware')
    const group = (sample: typeof dataset.samples[number]) => sample.metadata.provenance?.strategyId ? sample.metadata.provenance.source==='continuous'?`trajectory-${sample.metadata.provenance.segment}`:`screen-${sample.metadata.targetNormalized.x}:${sample.metadata.targetNormalized.y}` : headAware ? `screen-${sample.metadata.targetNormalized.x}:${sample.metadata.targetNormalized.y}` : sample.metadata.targetId
    const targets = [...new Set(dataset.samples.map(group))]
    if (heldOut && targets.length < 5) return unavailableEvaluation('at-least-five-common-targets-required-for-grouped-evaluation')
    const rows: PredictionRow[] = [], folds: Evaluation['folds'][number][] = []
    for (const target of heldOut ? targets : [null]) {
      const validation = target ? dataset.samples.filter(sample => group(sample) === target) : dataset.samples
      const continuous = dataset.samples.some(sample => sample.metadata.provenance?.source === 'continuous')
      const heldSegment = validation[0]?.metadata.provenance?.segment
      const start = Math.min(...validation.map(sample => sample.metadata.identity.timestampMs)), end = Math.max(...validation.map(sample => sample.metadata.identity.timestampMs))
      const training = target ? dataset.samples.filter(sample => group(sample) !== target
        && (!continuous || (sample.metadata.identity.timestampMs < start - 2000 || sample.metadata.identity.timestampMs > end + 2000)
          && (heldSegment == null || sample.metadata.provenance?.segment == null || Math.abs(sample.metadata.provenance.segment - heldSegment) > 1))) : dataset.samples
      const fit = fitRidgeModel({ ...dataset, samples: training }, profile, now, lambda)
      if (fit.status !== 'fitted') return unavailableEvaluation(`${target ? `held-out-${target}` : 'training'}:${fit.reason}`)
      for (const sample of validation) rows.push(Object.freeze({ targetId: sample.metadata.targetId, expected: sample.metadata.targetNormalized,
        predicted: predictVector(fit.model.parameters, regressionVector(profile, sample.profiles[sourceProfile(profile)]!.vector)) }))
      if (target) folds.push(Object.freeze({ heldOutTarget: target, trainingTargets: Object.freeze([...new Set(training.map(group))]), trainingSamples: training.length, validationSamples: validation.length }))
    }
    return summarizePredictionGroups(rows, dataset.context.viewport, folds)
  } catch (error) { return unavailableEvaluation(error instanceof Error ? error.message : 'evaluation-failed') }
}
export function fitCalibrationModels(session: CalibrationSession, viewport: ViewportContext, now: number, lambda = RIDGE_DEFAULT_LAMBDA, strategy: TrainingStrategy = 'legacy-balanced'): ModelComparison {
  try {
    if (!Number.isFinite(lambda) || lambda <= 0) throw new Error('regularization-must-be-positive-finite')
    const dataset = completedRegressionData(session, viewport, strategy)
    const profiles = Object.fromEntries(COMPARISON_PROFILES.map(profile => {
      const started = performance.now(), fit = fitRidgeModel(dataset, profile, now, lambda), fitEnd = performance.now()
      const training = fit.status === 'fitted' ? evaluateProfile(dataset, profile, lambda, now, false) : unavailableEvaluation(fit.reason), trainingEnd = performance.now()
      const heldOut = fit.status === 'fitted' ? evaluateProfile(dataset, profile, lambda, now, true) : unavailableEvaluation(fit.reason)
      return [profile, Object.freeze({ fit, training, heldOut, timing: Object.freeze({ fitMs: fitEnd - started, trainingEvaluationMs: trainingEnd - fitEnd, groupedEvaluationMs: performance.now() - trainingEnd }) })]
    })) as unknown as NonNullable<ModelComparison['profiles']>
    const fitted = REGRESSION_PROFILES.every(profile => profiles[profile].fit.status === 'fitted')
    return Object.freeze({ status: fitted ? 'ready' : 'failed', reason: fitted ? null : 'one-or-more-model-fits-failed', sessionId: session.id,
      sourceSamples: dataset.sourceCount, commonSamples: dataset.samples.length, excludedSamples: dataset.excludedCount,
      distinctTargets: new Set(dataset.samples.map(sample => sample.metadata.targetId)).size, lambda, profiles: Object.freeze(profiles) })
  } catch (error) {
    return Object.freeze({ status: 'failed', reason: error instanceof Error ? error.message : 'model-comparison-failed', sessionId: session.id,
      sourceSamples: session.getCompletedSamples().length, commonSamples: 0, excludedSamples: session.getCompletedSamples().length, distinctTargets: 0, lambda, profiles: null })
  }
}
/** Explicit allowlist; never serializes coefficients, statistics, input vectors or reference geometry. */
export function modelReport(comparison: ModelComparison) {
  return JSON.stringify({ schema: 'omnisign.gaze.regression.report.v1', status: comparison.status, reason: comparison.reason,
    sessionId: comparison.sessionId, sourceSamples: comparison.sourceSamples, commonSamples: comparison.commonSamples,
    excludedSamples: comparison.excludedSamples, distinctTargets: comparison.distinctTargets, lambda: comparison.lambda,
    interpretation: 'Preliminary training/grouped-target diagnostics; no independent physical accuracy or confidence claim.',
    profiles: comparison.profiles ? COMPARISON_PROFILES.filter(profile => !!comparison.profiles?.[profile]).map(profile => {
      const result = comparison.profiles![profile]!
      return { profile, modelSchema: result.fit.model?.schema ?? null, transformation: result.fit.model?.transformation ?? null, dimension: result.fit.model?.order.length ?? null, fittingSamples: result.fit.model?.trainingSamples ?? null, timing: result.timing ?? null, fitStatus: result.fit.status, fitReason: result.fit.reason,
        training: { status: result.training.status, reason: result.training.reason, metrics: result.training.metrics },
        heldOut: { status: result.heldOut.status, reason: result.heldOut.reason, metrics: result.heldOut.metrics } }
    }) : [] }, null, 2)
}
