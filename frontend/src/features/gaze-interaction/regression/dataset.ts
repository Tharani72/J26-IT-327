import { CALIBRATION_SAMPLE_SCHEMA, type CalibrationSession } from '../calibration/session'
import { reservedForValidation } from '../calibration/motion'
import { selectTrainingStrategy, type TrainingStrategy } from '../calibration/trainingStrategies'
import { sameContext } from '../contracts'
import { compatibleViewportContexts, validateNormalized } from '../coordinates/conversions'
import type { ViewportContext } from '../coordinates/contracts'
import { FEATURE_PROFILES, GAZE_FEATURE_SCHEMA_VERSION } from '../features/featureSchema'
import { FEATURE_SCHEMA_VERSION } from '../geometry/featureSchema'
import { HEAD_FEATURE_SCHEMA_VERSION } from '../geometry/headFeatureSchema'
import { HEAD_POSE_SCHEMA_VERSION } from '../geometry/headPoseSchema'
import { REGRESSION_PROFILES, type RegressionDataset } from './contracts'

export const currentComponentSchemas = (schemas: { eye: string; headPosition: string; headPose: string }) => schemas.eye === FEATURE_SCHEMA_VERSION && schemas.headPosition === HEAD_FEATURE_SCHEMA_VERSION && schemas.headPose === HEAD_POSE_SCHEMA_VERSION

/** Only the completed DEV-005 interface is consumed; never accepts a partial UI sample buffer. */
export function completedRegressionData(session: CalibrationSession, viewport: ViewportContext, strategy: TrainingStrategy = 'legacy-balanced'): RegressionDataset {
  if (session.purpose !== 'training') throw new Error('independent-validation-cannot-be-used-for-training')
  if (session.phase !== 'completed') throw new Error('calibration-not-completed')
  const source = session.getCompletedSamples(), summary = session.summary()
  if (!viewport.valid || !source.length) throw new Error('no-compatible-completed-samples')
  if (summary.completedTargets !== session.protocol.targets.length) throw new Error('incomplete-calibration-protocol')
  const first = source[0].metadata, seen = new Set<string>(), targetPoints = new Map<string, { x: number; y: number }>(session.protocol.targets.map(target => [target.id, target.point]))
  const cohortExclusions: Record<string, number> = {}
  const samples = source.filter(sample => {
    const metadata = sample.metadata, identity = metadata.identity, point = targetPoints.get(metadata.targetId)
    if (sample.schema !== CALIBRATION_SAMPLE_SCHEMA || metadata.featureSchema !== GAZE_FEATURE_SCHEMA_VERSION || !currentComponentSchemas(metadata.componentSchemas)) throw new Error('calibration-feature-schema-mismatch')
    if (metadata.sessionId !== session.id || metadata.viewportId !== viewport.id || metadata.viewportRevision !== viewport.revision
      || !sameContext(identity.context, first.identity.context) || metadata.referenceId !== first.referenceId) throw new Error('mixed-calibration-context')
    if(session.strategyMetadata&&metadata.provenance?.strategyId!==session.strategyMetadata.id)throw Error('calibration-strategy-provenance-mismatch')
    const continuous = metadata.provenance?.source === 'continuous'
    if (continuous && (session.method === 'static' || metadata.provenance?.segment !== Number(metadata.targetId.split('-')[1]) - 1
      || metadata.provenance.pursuitDelayMs !== session.pursuitDelayMs || reservedForValidation(metadata.targetNormalized)
      || !Number.isFinite(metadata.provenance.presentedAtMs) || metadata.provenance.presentedAtMs > metadata.provenance.labelTimeMs
      || Math.abs(metadata.identity.timestampMs - metadata.provenance.labelTimeMs - session.pursuitDelayMs!) > 1e-6)) throw new Error('incompatible-motion-provenance')
    if (session.method === 'continuousHeadAware' && (metadata.provenance?.headCondition !== session.protocol.targets.find(target => target.id === metadata.targetId)?.headCondition || !(session.adaptiveNatural ? ['observed-natural-not-directed'] : ['signed-relative-or-neutral', 'magnitude-and-facilitator-direction']).includes(metadata.provenance?.conditionSupport ?? '') || (!Number.isFinite(metadata.provenance?.trajectoryProgress) || metadata.provenance!.trajectoryProgress! < 0 || metadata.provenance!.trajectoryProgress! > 1))) throw new Error('incompatible-observed-head-condition')
    if (metadata.provenance?.source === 'validation') throw new Error('validation-sample-in-training')
    if (!point || !validateNormalized(metadata.targetNormalized).valid || (!continuous && (point.x !== metadata.targetNormalized.x || point.y !== metadata.targetNormalized.y))
      || Math.abs(metadata.targetCss.x - metadata.targetNormalized.x * viewport.width) > 1e-8 || Math.abs(metadata.targetCss.y - metadata.targetNormalized.y * viewport.height) > 1e-8
      || ![metadata.targetCss.x, metadata.targetCss.y].every(Number.isFinite)) throw new Error('incompatible-target-label')
    if (identity.sessionId !== identity.context.sessionId || identity.revision !== identity.context.revision
      || ![identity.frameId, identity.sessionId, identity.revision].every(value => Number.isSafeInteger(value) && value >= 0)
      || ![identity.timestampMs, identity.mediaTimeSeconds].every(value => Number.isFinite(value) && value >= 0)
      || !metadata.presentationId.startsWith(`${session.id}:presentation-`)) throw new Error('invalid-calibration-frame-identity')
    const key = `${identity.sessionId}:${identity.revision}:${identity.frameId}`
    if (seen.has(key)) throw new Error('duplicate-calibration-frame')
    seen.add(key)
    const valid = metadata.geometryValid && metadata.openEyeGuard && metadata.allProfilesEligible && !!metadata.referenceId
      && REGRESSION_PROFILES.every(name => {
        const profile = sample.profiles[name], definition = FEATURE_PROFILES[name]
        return !!profile && profile.vector.length === definition.dimension && profile.vector.every(Number.isFinite)
          && profile.order.join('|') === definition.order.join('|') && (name === 'full' ? profile.referenceId === metadata.referenceId : profile.referenceId === null)
      })
    // A sample claiming all-three eligibility but carrying malformed numbers/order is an error, not silently repaired.
    if (metadata.allProfilesEligible && !valid) throw new Error('invalid-all-profile-calibration-sample')
    if (!valid) {
      const reason = !metadata.geometryValid ? 'invalid-sample-geometry' : !metadata.openEyeGuard ? 'open-eye-guard' : !metadata.referenceId ? 'missing-reference'
        : REGRESSION_PROFILES.find(name => !sample.profiles[name]) ? `missing-${REGRESSION_PROFILES.find(name => !sample.profiles[name])}-profile` : 'not-common-all-three-eligible'
      cohortExclusions[reason] = (cohortExclusions[reason] ?? 0) + 1
    }
    return valid
  })
  // Compare the full viewport snapshot retained by the collector, not just IDs or labels.
  if (!session.compatibleViewport(viewport)) throw new Error('calibration-viewport-mismatch')
  if (!samples.length || !first.referenceId) throw new Error('no-common-all-three-profile-cohort')
  const selection = selectTrainingStrategy(samples, session.method, strategy), selected = selection.samples
  if (!selected.length) throw new Error('insufficient-balanced-cohort')
  const viewportSnapshot = Object.freeze({ ...viewport, visual: viewport.visual ? Object.freeze({ ...viewport.visual }) : null, surface: Object.freeze({ ...viewport.surface }) })
  return Object.freeze({ context: Object.freeze({ calibrationSessionId: session.id, viewport: viewportSnapshot,
    capture: Object.freeze({ ...first.identity.context }), referenceId: first.referenceId,
    componentSchemas: Object.freeze({ ...first.componentSchemas }) }), trainingStrategy: strategy, samples: Object.freeze(selected), sourceCount: source.length, excludedCount: source.length - selected.length, selectionAudit: Object.freeze({ eligibleBeforeBalancing: samples.length, commonCohortExcluded: source.length - samples.length, exclusionReasons: Object.freeze({ ...cohortExclusions, ...selection.exclusions }) }) })
}
export function sameRegressionViewport(dataset: RegressionDataset, viewport: ViewportContext) { return compatibleViewportContexts(dataset.context.viewport, viewport) }
