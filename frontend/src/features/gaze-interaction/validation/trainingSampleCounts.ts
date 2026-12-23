import { COMPARISON_PROFILES } from '../regression/interactionFeatures'
import type { TrainingStrategy } from '../calibration/trainingStrategies'
import type { CalibrationSession } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import type { ModelComparison } from '../regression/contracts'
import { REGRESSION_PROFILES } from '../regression/contracts'
import { completedRegressionData } from '../regression/dataset'

/** Read-only count projection; no biometric rows leave this function. */
export function reconcileTrainingSamples(session: CalibrationSession, viewport: ViewportContext, comparison: ModelComparison | null, strategy: TrainingStrategy = 'legacy-balanced') {
  const summary = session.summary(), dataset = completedRegressionData(session, viewport, strategy)
  const eligible = dataset.selectionAudit!.eligibleBeforeBalancing
  return { schema: 'omnisign.gaze.training-counts.v1', strategy, sessionId: session.id, method: session.method,
    historicalEligibleObservations: summary.historicalCollection.eligibleObservations,
    historicalDiscardedEligibleObservations: summary.historicalCollection.discardedEligibleObservations,
    retainedCalibrationObservations: dataset.sourceCount, retainedProfileEligibleCounts: summary.profileCounts,
    commonAllThreeEligibleBeforeBalancing: eligible, selectedAfterBalancing: dataset.samples.length,
    commonCohortExcluded: dataset.sourceCount - eligible, balancingExcluded: eligible - dataset.samples.length,
    totalExcludedRetainedObservations: dataset.excludedCount,
    exclusionReasons: { ...dataset.selectionAudit!.exclusionReasons },
    collectionRejectedObservations: summary.rejectedObservations, collectionRejectionReasons: summary.rejectionReasons,
    models: COMPARISON_PROFILES.filter(profile => profile !== 'interaction' || !!comparison?.profiles?.interaction).map(profile => {
      const fit = comparison?.sessionId === session.id ? comparison.profiles?.[profile]?.fit : null
      return { profile, fitStatus: fit?.status ?? 'not-fitted', finalFittingSampleCount: fit?.model?.trainingSamples ?? null,
        selectedCountMatchesFit: fit?.model ? fit.model.trainingSamples === dataset.samples.length : null }
    }),
    reported324: { reportedCount: 324, verifiedAsThisSessionFittingCount: false,
      possiblePureContinuousSelectedCountUnderCurrentRule: false,
      explanation: '324 is user-reported historical evidence, not imported data. It may be retained observations. Legacy-balanced pure Continuous selects B*Q rows, B<=16 occupied bins and Q<=24 equal rows per bin; 324 has no such legacy factorization; all-eligible and representative have different rules. Compare actual retained, eligible, selected and per-model fitting counts. Do not assume a historical session used this build or mode.' },
    meaning: 'Historical eligible counts observations accepted by the collector checks, including subsequently discarded attempts; it is not all camera frames. Thinned and outside-window observations are collection rejections. retained excludes discarded samples; collection rejections are separate from exclusions of retained rows. Exclusion reasons assign each excluded retained row to one stage; counts sum to totalExcludedRetainedObservations.' }
}
export type TrainingSampleCounts = ReturnType<typeof reconcileTrainingSamples>
