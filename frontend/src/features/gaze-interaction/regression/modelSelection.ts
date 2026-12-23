import type { ModelComparison } from './contracts'
import { COMPARISON_PROFILES } from './interactionFeatures'

/** Predeclared development-only rule. No independent validation report is accepted.
 * Every eligible evaluation must cover the same complete grouped/purged folds. */
export function selectDevelopmentModel(comparison: ModelComparison) {
  const candidates = COMPARISON_PROFILES.map(profile => {
    const result = comparison.profiles?.[profile], evaluation = result?.heldOut
    const metrics = evaluation?.metrics
    const eligible = comparison.status === 'ready' && result?.fit.status === 'fitted' && evaluation?.status === 'available'
      && !!metrics && evaluation.folds.length >= 5 && metrics.sampleCount === comparison.commonSamples
      && Number.isFinite(metrics.meanEuclideanCssPx) && metrics.meanEuclideanCssPx >= 0
    return { profile, modelId: result?.fit.model?.id ?? null, eligible: !!eligible, reason: eligible ? null : result?.fit.reason ?? evaluation?.reason ?? 'complete-grouped-development-evaluation-required',
      meanErrorCssPx: eligible ? metrics!.meanEuclideanCssPx : null, p90ErrorCssPx: eligible ? metrics!.p90EuclideanCssPx : null,
      outOfBoundsCount: eligible ? metrics!.outOfBoundsCount : null, observations: metrics?.sampleCount ?? 0,
      foldCount: evaluation?.folds.length ?? 0, signature: eligible ? JSON.stringify(evaluation!.folds) : null }
  })
  const available = candidates.filter(row => row.eligible)
  const sameFolds = new Set(available.map(row => row.signature)).size <= 1
  const ranked = [...available].sort((a, b) => a.meanErrorCssPx! - b.meanErrorCssPx! || COMPARISON_PROFILES.indexOf(a.profile) - COMPARISON_PROFILES.indexOf(b.profile))
  const selected = sameFolds ? ranked[0]?.profile ?? null : null
  return Object.freeze({ schema: 'omnisign.gaze.development-selection.v1', sessionId: comparison.sessionId, lambda: comparison.lambda,
    selectedSampleCount: comparison.commonSamples, identicalDevelopmentFolds: sameFolds, status: selected ? 'selected' as const : 'unavailable' as const,
    selectedProfile: selected, reason: selected ? null : sameFolds ? 'no-compatible-grouped-development-candidate' : 'development-fold-cohort-mismatch',
    policy: 'Minimum mean raw CSS-pixel error across complete identical grouped development folds; exact ties prefer A/B/C/D order. Fixed existing lambda and sampling strategy. No training-error fallback.',
    independentValidationUsedForSelection: false, candidates: Object.freeze(candidates.map(({ signature: _signature, ...row }) => Object.freeze(row))),
    interpretation: 'Provisional development selection, not demonstrated physical superiority. Freeze before independent validation; never reselect from its outcomes.' })
}
export type DevelopmentSelection = ReturnType<typeof selectDevelopmentModel>
