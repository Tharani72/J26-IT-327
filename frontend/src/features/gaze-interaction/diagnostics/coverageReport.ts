import type { CalibrationSession } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import { TRAINING_STRATEGIES } from '../calibration/trainingStrategies'
import { completedRegressionData } from '../regression/dataset'
import { featureMoments, correlationDiagnostics, sampleCoverage } from './trainingCoverage'

export function coverageReport(session: CalibrationSession, viewport: ViewportContext) {
  const eligible = completedRegressionData(session, viewport, 'all-eligible'), retained = session.getCompletedSamples()
  const times = retained.map(sample => sample.metadata.identity.timestampMs), timeline = { start: Math.min(...times), end: Math.max(...times) }
  const retainedCoverage = sampleCoverage(retained, timeline), populations = Object.values(sampleCoverage(eligible.samples).spatialBins)
  return { schema: 'omnisign.training-coverage.v1', sessionId: session.id, method: session.method, protocolVariant: session.method === 'continuousHeadAware' ? session.pathVersion : null, calibrationDurationMs: session.summary().elapsedMs,
    suppliedPhysicalEvidence: { validationWindows: '14/14', retained: 324, selectedPerModel: 84, balancingExcluded: 240, commonValidationObservations: 366, independentlyReproduced: false },
    retained: retainedCoverage, eligible: sampleCoverage(eligible.samples, timeline), retainedFeatures: featureMoments(eligible.samples.map(sample => sample.profiles.full!.vector)),
    legacyQuota: ['continuous', 'continuousHeadAware'].includes(session.method) ? Math.min(24, ...populations) : null,
    legacyRule: ['continuous', 'continuousHeadAware'].includes(session.method) ? 'Equal occupied-bin quota = min(24, smallest occupied-bin count). Segment IDs are NOT used to assign static labels.' : 'Static and Head-Aware retain the eligible cohort; Hybrid balances each source spatially, then matches source totals.',
    strategies: TRAINING_STRATEGIES.map(strategy => {
      const data = completedRegressionData(session, viewport, strategy)
      return { strategy, selected: sampleCoverage(data.samples, timeline), exclusions: data.selectionAudit!.exclusionReasons, excluded: data.excludedCount,
        features: featureMoments(data.samples.map(sample => sample.profiles.full!.vector)), conditioning: correlationDiagnostics(data.samples.map(sample => sample.profiles.full!.vector)) }
    }),
    weighting: { implemented: false, reason: 'Weighted ridge changes the objective and solver contract. Diagnostic alternative: inverse screen/time/condition population weights with effective sample size, capped weights and training-only selection. No row duplication or silently changed solver. Requires a separately validated weighted solver before a fitted comparison.' },
    interpretation: 'Coverage is not physical accuracy. Marginal SDs do not prove joint coverage. In the reported 324 -> 84 case, possible pure Continuous factorizations are 4 bins*21, 6*14, 7*12, 12*7, 14*6; actual bin populations/quota are needed. Removing balancing is not assumed better.' }
}
export type CoverageReport = ReturnType<typeof coverageReport>
