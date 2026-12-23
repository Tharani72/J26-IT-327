import { sameContext } from '../contracts'
import { FEATURE_PROFILES, GAZE_FEATURE_SCHEMA_VERSION, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { FEATURE_SCHEMA_VERSION } from '../geometry/featureSchema'
import { HEAD_FEATURE_SCHEMA_VERSION } from '../geometry/headFeatureSchema'
import { HEAD_POSE_SCHEMA_VERSION } from '../geometry/headPoseSchema'

/** Status-only projection: never retains numerical vectors, landmarks or geometry. */
export function describeCalibrationFeatures(features: UnifiedFeatures, required: FeatureProfile, expectedReference: string | null, now: number, maxAgeMs: number) {
  const identity = features.metadata.identity
  const fresh = !!identity && Number.isFinite(identity.timestampMs) && identity.timestampMs >= 0 && identity.timestampMs <= now && now - identity.timestampMs <= maxAgeMs
  const groups = Object.fromEntries(Object.entries(features.groups).map(([name, group]) => [name, {
    valid: group.valid, geometryValid: group.geometryValid, synchronized: group.synchronized, reason: group.reason,
  }])) as Record<keyof UnifiedFeatures['groups'], { valid: boolean; geometryValid: boolean; synchronized: boolean; reason: string | null }>
  const reference = { available: features.metadata.reference.available,
    compatible: features.metadata.reference.available && (!expectedReference || features.metadata.reference.id === expectedReference),
    reason: expectedReference && features.metadata.reference.id !== expectedReference ? 'reference-identity-mismatch' : features.metadata.reference.reason }
  const profiles = Object.fromEntries((Object.keys(FEATURE_PROFILES) as FeatureProfile[]).map(name => {
    const profile = features.profiles[name], definition = FEATURE_PROFILES[name]
    const requiredGroups = name === 'eyeOnly' ? ['eye'] as const : name === 'eyeRotation' ? ['eye', 'headPose'] as const : ['eye', 'headPosition', 'headPose'] as const
    const reasons: string[] = []
    if (features.schema !== GAZE_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.eye !== FEATURE_SCHEMA_VERSION
      || features.metadata.componentSchemas.headPosition !== HEAD_FEATURE_SCHEMA_VERSION || features.metadata.componentSchemas.headPose !== HEAD_POSE_SCHEMA_VERSION) reasons.push('feature-schema-changed')
    for (const key of requiredGroups) {
      const group = features.groups[key]
      if (group.reason) reasons.push(`${key}:${group.reason}`)
      else if (!group.geometryValid || !group.valid) reasons.push(`${key}:invalid-geometry`)
      if (!group.synchronized) reasons.push(`${key}:component-frame-or-context-mismatch`)
      if (!group.identity) { if (!group.reason) reasons.push(`${key}:missing-component-identity`) }
      else if (identity && (group.identity.frameId !== identity.frameId || group.identity.timestampMs !== identity.timestampMs
        || group.identity.sessionId !== identity.sessionId || group.identity.revision !== identity.revision
        || group.identity.mediaTimeSeconds !== identity.mediaTimeSeconds || !sameContext(group.identity.context, identity.context))) reasons.push(`${key}:component-frame-or-context-mismatch`)
    }
    reasons.push(...profile.reasons)
    if (!profile.available && !reasons.length) reasons.push(`${name}:profile-unavailable`)
    if (profile.vector && profile.vector.length !== definition.dimension) reasons.push(`${name}:invalid-feature-dimension`)
    if (profile.vector && !profile.vector.every(Number.isFinite)) reasons.push(`${name}:nonfinite-features`)
    if (!profile.vector && !reasons.length) reasons.push(`${name}:missing-features`)
    if (profile.order.join('|') !== definition.order.join('|')) reasons.push(`${name}:feature-order-mismatch`)
    if (name === 'full' && !reference.compatible) reasons.push(`reference:${reference.reason ?? 'no-compatible-head-reference'}`)
    if (name === 'full' && profile.available && (!expectedReference || profile.referenceId !== expectedReference)) reasons.push('headPosition:component-reference-mismatch')
    if (!identity) reasons.push(features.metadata.reason ?? 'tracking-loss-or-invalid-identity')
    else if (!fresh) reasons.push('stale-or-invalid-observation')
    if (!features.metadata.openEyeGuard) reasons.push('provisional-open-eye-guard')
    if (!profile.provisionalCalibrationSuitable && profile.available && features.metadata.openEyeGuard) reasons.push(`${name}:not-provisionally-suitable`)
    return [name, { available: profile.available, eligible: reasons.length === 0, reasons: [...new Set(reasons)] }]
  })) as Record<FeatureProfile, { available: boolean; eligible: boolean; reasons: string[] }>
  return { requiredProfile: required, groups, profiles, reference, fresh, openEyeGuard: features.metadata.openEyeGuard,
    anchorReason: features.metadata.reason, reasons: profiles[required].reasons,
    source: identity ? { sessionId: identity.sessionId, revision: identity.revision, frameId: identity.frameId, timestampMs: identity.timestampMs } : null }
}
export type CalibrationFeatureStatus = ReturnType<typeof describeCalibrationFeatures>
export function refreshFeatureStatus(status: CalibrationFeatureStatus, now: number, maxAgeMs: number): CalibrationFeatureStatus {
  if (!status.source || (now >= status.source.timestampMs && now - status.source.timestampMs <= maxAgeMs)) return status
  const profiles = Object.fromEntries(Object.entries(status.profiles).map(([name, profile]) => [name, { ...profile, eligible: false,
    reasons: [...new Set([...profile.reasons, 'stale-or-invalid-observation'])] }])) as CalibrationFeatureStatus['profiles']
  return { ...status, fresh: false, profiles, reasons: profiles[status.requiredProfile].reasons }
}
export function calibrationRecoveryGuidance(reasons: readonly string[], phase: string) {
  if (phase === 'cancelled') return 'Cancelled: samples were cleared. Start a new calibration to collect training data.'
  if (phase === 'invalidated' || reasons.some(reason => /reference-(identity|context|schema)|context-changed|schema-mismatch/.test(reason))) return 'Context/reference is incompatible. Use Reset Calibration and recalibrate; do not replace the reference inside this session.'
  const advice = reasons.some(reason => reason.includes('out-of-frame-landmark')) ? 'Keep the entire face, including chin, inside the camera frame. Move slightly farther from the camera if needed.'
    : reasons.some(reason => /no-face|no-current-observation|tracking-loss/.test(reason)) ? 'Bring the face fully into view and wait for fresh tracking.'
      : reasons.some(reason => /stale|frame-or-context|missing-component-identity/.test(reason)) ? 'Wait for fresh synchronized observations. If tracking stays stalled, cancel and restart the camera, then recalibrate.'
        : reasons.some(reason => /outside-collection-window|duplicate-frame|out-of-order-observation/.test(reason)) ? 'Wait for the next distinct observation belonging to this target\'s active collection window.'
        : reasons.some(reason => /provisional-open-eye/.test(reason)) ? 'Look naturally at the target with eyes open; invalid eye geometry can also fail this guard.'
          : reasons.some(reason => reason.startsWith('headPose:')) ? 'Return the face to a visible comfortable orientation and wait for a valid pose result.'
            : reasons.length ? 'Restore valid face/eye geometry. If the cause persists, pause and inspect the exact component reason.' : 'Required features are eligible.'
  return `${advice} ${phase === 'target-retry-required' ? 'Click Retry Target to start a new settling/collection window; completed targets are preserved.'
    : phase === 'paused' ? 'Click Resume Calibration when ready; the current target restarts and completed targets are preserved.'
      : phase === 'collecting' ? 'Fresh valid compatible frames resume collection automatically while this window remains open.' : 'No observations are collected outside the collection phase.'}`
}
