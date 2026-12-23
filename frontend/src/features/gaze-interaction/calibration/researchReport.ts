import type { CalibrationSession } from './session'
import type { RegressionDataset, ModelComparison } from '../regression/contracts'
import type { HeadGazeReport } from '../validation/gazeHeadValidation'
import type { IndependentReport } from './independentValidation'

/** Allowlist only. No target presentation history, feature vectors or coefficients. */
export function calibrationMethodReport(session: CalibrationSession, dataset: RegressionDataset, comparison: ModelComparison, validation: IndependentReport | null, headValidation: HeadGazeReport | null = null) {
  const summary = session.summary(), bins = new Set<string>()
  let staticSamples = 0, continuousSamples = 0, headAwareSamples = 0
  for (const sample of dataset.samples) {
    const point = sample.metadata.targetNormalized
    bins.add(`${Math.min(3, Math.floor(point.x * 4))}:${Math.min(3, Math.floor(point.y * 4))}`)
    if (sample.metadata.provenance?.source === 'head-aware') headAwareSamples++; else if (sample.metadata.provenance?.source === 'continuous') continuousSamples++; else staticSamples++
  }
  return { schema: 'omnisign.gaze.calibration-method.report.v1', trainingStrategy: dataset.trainingStrategy ?? 'legacy-balanced', sessionId: session.id, method: session.method, layout: session.protocol.layout,
    durationMs: summary.elapsedMs, acceptedObservations: summary.acceptedObservations, rejectedObservations: summary.rejectedObservations,
    rejectionReasons: summary.rejectionReasons, staticSamples, continuousSamples, headAwareSamples, fittingSamples: dataset.samples.length, excludedSamples: dataset.excludedCount,
    spatialCoverage: { occupiedBins: bins.size, totalBins: 16, binDefinition: '4 by 4 normalized viewport bins; occupancy is not accuracy.' },
    timing: summary.motion, sampling: session.method === 'headAware' ? 'All common eligible crossed-condition cells by default; optional research strategy is recorded separately.' : session.method === 'static' ? 'Original static cohort, unchanged.' : 'At most 10 Hz continuous observations; equal occupied spatial-bin quotas capped at 24 per bin, then equal source counts in hybrid; no weighted ridge modification.',
    evaluation: session.method === 'headAware' ? 'Leave-one-screen-location-out, all head conditions at the same point held out together.' : session.method === 'static' ? 'Grouped leave-one-static-target-out.' : 'Grouped target/trajectory-block holdout, adjacent trajectory blocks excluded, plus 2-second temporal purge around the held-out block; training-only standardization.',
    profiles: comparison.profiles ? Object.entries(comparison.profiles).map(([profile, result]) => ({ profile, modelSchema: result.fit.model?.schema ?? null, transformation: result.fit.model?.transformation ?? null, dimension: result.fit.model?.order.length ?? null, computationalTiming: result.timing ?? null, fitStatus: result.fit.status, fitReason: result.fit.reason,
      trainingSamples: result.fit.model?.trainingSamples ?? 0, trainingMetrics: result.training.metrics,
      heldOutStatus: result.heldOut.status, heldOutReason: result.heldOut.reason, heldOutMetrics: result.heldOut.metrics })) : [],
    headMovementValidation: headValidation ? { protocol: headValidation.protocol, status: headValidation.status, profiles: headValidation.profiles, perCondition: headValidation.perCondition, landmark152: headValidation.landmark152, trainingStrategyComparison: headValidation.trainingStrategyComparison, sharedComparisonStatus: headValidation.sharedComparisonStatus } : null, independentValidation: validation, interpretation: 'Intended targets; fixation/pursuit and physical accuracy are unverified. No demonstrated improvement or resolved live out-of-bounds failure.' }
}
export type CalibrationMethodReport = ReturnType<typeof calibrationMethodReport>
