import type { DevelopmentSelection } from '../regression/modelSelection'
import type { HeadGazeReport } from '../validation/gazeHeadValidation'
import type { LiveGazeSnapshot } from './liveGaze'

/** Reuses existing completed-window/coverage decisions; introduces no new numerical
 * calibration threshold and never selects a different model from final outcomes. */
export function calibrationQuality(selection: Pick<DevelopmentSelection, 'selectedProfile'> | null, report: HeadGazeReport | null, coverage?: { headCoverageComplete: boolean; missingConditions: string[] }) {
  const selected = report?.profiles.find(row => row.profile === selection?.selectedProfile)
  const reasons: string[] = []
  if (!selection?.selectedProfile) reasons.push('development-selection-unavailable')
  if (!report || report.status !== 'completed' || report.completedWindows !== report.totalWindows) reasons.push('independent-validation-incomplete')
  if (report?.windows.some(window => window.comparisonStatus !== 'measured')) reasons.push('independent-window-or-head-coverage-inconclusive')
  if (!selected?.commonFrameMetrics) reasons.push('selected-model-independent-common-metrics-unavailable')
  const blocked = reasons.length > 0
  if (selected?.commonFrameMetrics?.outOfBoundsCount) reasons.push('raw-out-of-bounds-observed-review-and-recalibrate')
  return Object.freeze({ schema: 'omnisign.gaze.calibration-quality.v1', status: blocked ? !selection?.selectedProfile ? 'recalibration-required' as const : 'validation-required' as const : reasons.length ? 'review-recommended' as const : 'ready-provisional' as const,
    activationAllowed: !blocked, progressiveReadiness: blocked ? !selection?.selectedProfile ? 'insufficient-calibration' : 'recalibration-required' : coverage ? 'basic-gaze-readiness' : 'controlled-validation-complete', headMovementReadiness: coverage ? 'limited-head-movement-coverage' : 'not-established-by-workflow-alone', missingConditions: coverage?.missingConditions ?? [], headMovementRobustnessEstablished: false, selectedProfile: selection?.selectedProfile ?? null, reasons,
    independentValidationUsedForSelection: false, thresholds: 'Existing window validity and head-coverage requirements, unchanged. No new pixel-error or OOB-rate cutoff.',
    interpretation: 'Ready means workflow/context readiness, not scientifically validated accuracy. Independent outcomes check readiness; they never replace the frozen selected model.' })
}
export function liveQuality(snapshot: LiveGazeSnapshot | null) {
  if (!snapshot || snapshot.phase === 'stopped' || snapshot.phase === 'waiting') return 'waiting' as const
  if (snapshot.phase === 'invalidated') return 'recalibration-required' as const
  if (snapshot.phase === 'unavailable') return 'restore-tracking' as const
  return snapshot.prediction?.outOfBounds ? 'review-recommended' as const : 'ready-provisional' as const
}
