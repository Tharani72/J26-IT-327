import { isFresh, sameContext, validateObservation, type CaptureContext, type FaceObservation } from '../contracts'
import { extractEyeFeatures } from '../geometry/extractEyeFeatures'
import { measureHead } from '../geometry/faceGeometry'
import { extractHeadPose } from '../geometry/headPose'
import { relativeHead, type HeadReference } from '../geometry/relativeHead'
import { FEATURE_SCHEMA_VERSION } from '../geometry/featureSchema'
import { HEAD_FEATURE_SCHEMA_VERSION } from '../geometry/headFeatureSchema'
import { HEAD_POSE_SCHEMA_VERSION } from '../geometry/headPoseSchema'
import { FEATURE_PROFILES, GAZE_FEATURE_ORDER, GAZE_FEATURE_SCHEMA_VERSION, type FeatureProfile } from './featureSchema'

export function computeFrameFeatures(observation: FaceObservation | null, context: CaptureContext | null, now: number) {
  return { eye: extractEyeFeatures(observation, context, now), headMeasurement: measureHead(observation, context, now),
    pose: extractHeadPose(observation, context, now),
    source: observation ? Object.freeze({ sessionId: observation.context.sessionId, revision: observation.context.revision,
      frameId: observation.frameId, timestampMs: observation.timestampMs, mediaTimeSeconds: observation.mediaTimeSeconds,
      context: Object.freeze({ ...observation.context }) }) : null }
}
export type FrameFeatures = ReturnType<typeof computeFrameFeatures>
const referenceIds = new WeakMap<HeadReference, string>()
let referenceSequence = 0
/** Opaque, memory-only capture identity. A reset/new reference gets a different ID. */
export function headReferenceId(reference: HeadReference | null): string | null {
  if (!reference) return null
  let id = referenceIds.get(reference)
  if (!id) { id = `head-reference-${++referenceSequence}`; referenceIds.set(reference, id) }
  return id
}
export interface FeatureIdentity {
  readonly sessionId: number; readonly frameId: number; readonly timestampMs: number
  readonly revision: number; readonly mediaTimeSeconds: number; readonly context: CaptureContext
}
export interface FeatureGroupInput {
  readonly schema: string
  readonly identity: FeatureIdentity | null
  readonly values: readonly number[] | null
  readonly geometryValid: boolean
  readonly reason: string | null
  readonly referenceId?: string | null
}
export type FeatureGroups = Record<'eye' | 'headPosition' | 'headPose', FeatureGroupInput>
export function featureGroupInputs(parts: FrameFeatures, observation: FaceObservation | null, reference: HeadReference | null): FeatureGroups {
  const stamp = (frame: { sessionId: number; revision: number; frameId: number; timestampMs: number } | null,
    context: CaptureContext | null): FeatureIdentity | null => frame && context && observation
      ? { ...frame, mediaTimeSeconds: parts.source?.mediaTimeSeconds ?? observation.mediaTimeSeconds, context: { ...context } } : null
  const head = relativeHead(parts.headMeasurement, reference)
  const eyeGeometryReasons = [parts.eye.left && !parts.eye.left.valid ? `left:${parts.eye.left.reason}` : null,
    parts.eye.right && !parts.eye.right.valid ? `right:${parts.eye.right.reason}` : null].filter(Boolean).join('|')
  return {
    eye: { schema: parts.eye.schema, identity: stamp(parts.eye.frame, parts.source?.context ?? null), values: parts.eye.vector,
      geometryValid: parts.eye.geometryValid, reason: parts.eye.reason ?? (!parts.eye.geometryValid ? eyeGeometryReasons || 'invalid-eye-geometry' : null) },
    headPosition: { schema: head.schema, identity: stamp(parts.headMeasurement.frame, parts.headMeasurement.context), values: head.vector,
      geometryValid: parts.headMeasurement.valid, reason: head.reason, referenceId: headReferenceId(reference) },
    headPose: { schema: parts.pose.schema, identity: stamp(parts.pose.frame, parts.pose.context), values: parts.pose.valid ? Object.freeze([parts.pose.angles.yawDeg, parts.pose.angles.pitchDeg, parts.pose.angles.rollDeg]) : null,
      geometryValid: parts.pose.valid, reason: parts.pose.reason },
  }
}
export function combineFeatureGroups(observation: FaceObservation | null, context: CaptureContext | null, reference: HeadReference | null,
  now: number, inputs: FeatureGroups, openEyeGuard: boolean) {
  let anchorReason: string | null = null
  if (!observation || !context) anchorReason = 'no-current-observation'
  else {
    try { validateObservation(observation) } catch { anchorReason = 'invalid-observation' }
    if (!anchorReason && (!Number.isFinite(now) || !isFresh(observation, context, now))) anchorReason = 'stale-or-changed-context'
    if (!anchorReason && !observation.landmarks.length) anchorReason = 'no-face'
  }
  const matches = (identity: FeatureIdentity | null) => !!identity && !!observation && !!context
    && identity.frameId === observation.frameId && identity.timestampMs === observation.timestampMs
    && identity.sessionId === context.sessionId && identity.revision === context.revision
    && identity.mediaTimeSeconds === observation.mediaTimeSeconds && sameContext(identity.context, context)
  const referenceReason = !reference ? 'no-head-reference' : reference.schema !== HEAD_FEATURE_SCHEMA_VERSION ? 'reference-schema-mismatch'
    : !Number.isFinite(reference.capturedAtMs) || reference.capturedAtMs < 0 ? 'invalid-reference-time'
      : reference.capturedAtMs > now ? 'future-reference' : !context || !sameContext(reference.context, context) ? 'reference-context-mismatch' : null
  const referenceCompatible = referenceReason === null
  const definitions = { eye: [10, FEATURE_SCHEMA_VERSION], headPosition: [5, HEAD_FEATURE_SCHEMA_VERSION], headPose: [3, HEAD_POSE_SCHEMA_VERSION] } as const
  const group = (name: keyof FeatureGroups) => {
    const input = inputs[name], [dimension, schema] = definitions[name]
    const synchronized = !anchorReason && (!input.identity || matches(input.identity))
    const reason = anchorReason ?? (input.schema !== schema ? 'component-schema-mismatch'
      : !synchronized ? 'component-frame-or-context-mismatch'
        : name === 'headPosition' && !reference ? 'no-head-reference'
          : name === 'headPosition' && !referenceCompatible ? referenceReason
            : name === 'headPosition' && input.referenceId !== headReferenceId(reference) ? 'component-reference-mismatch'
            : !input.geometryValid ? input.reason ?? 'invalid-geometry'
              : !input.values ? input.reason ?? 'missing-features'
                : !input.identity ? 'missing-component-identity'
                  : input.values.length !== dimension ? 'invalid-feature-dimension'
                    : !Array.from(input.values).every(Number.isFinite) ? 'nonfinite-features' : null)
    return Object.freeze({ schema: input.schema, synchronized: !!synchronized,
      geometryValid: !anchorReason && !!synchronized && input.geometryValid, valid: reason === null, reason,
      identity: input.identity ? Object.freeze({ ...input.identity, context: Object.freeze({ ...input.identity.context }) }) : null,
      referenceId: name === 'headPosition' ? input.referenceId ?? null : null,
      values: reason === null ? Object.freeze([...input.values!]) : null })
  }
  const groups = Object.freeze({ eye: group('eye'), headPosition: group('headPosition'), headPose: group('headPose') })
  const candidateValues = Object.freeze([
    ...(groups.eye.values ?? Array(10).fill(null)), ...(groups.headPosition.values ?? Array(5).fill(null)), ...(groups.headPose.values ?? Array(3).fill(null)),
  ]) as readonly (number | null)[]
  const profile = (name: FeatureProfile) => {
    const definition = FEATURE_PROFILES[name]
    const required = name === 'eyeOnly' ? ['eye'] as const : name === 'eyeRotation' ? ['eye', 'headPose'] as const : ['eye', 'headPosition', 'headPose'] as const
    const reasons = required.flatMap(key => groups[key].reason ? [`${key}:${groups[key].reason}`] : [])
    const available = reasons.length === 0
    return Object.freeze({ dimension: definition.dimension, order: definition.order, available, reasons: Object.freeze(reasons),
      vector: available ? Object.freeze(definition.indices.map(i => candidateValues[i] as number)) : null,
      referenceId: name === 'full' && available ? headReferenceId(reference) : null,
      provisionalCalibrationSuitable: available && openEyeGuard,
      suitabilityReasons: Object.freeze([...reasons, ...(!openEyeGuard ? ['provisional-open-eye-guard-not-passed'] : [])]),
      predictionEligibility: 'not-defined' as const })
  }
  return Object.freeze({ schema: GAZE_FEATURE_SCHEMA_VERSION, order: GAZE_FEATURE_ORDER, candidateValues,
    availableFeatureCount: candidateValues.filter(value => value !== null).length, totalCandidateFeatureCount: 18,
    metadata: Object.freeze({ identity: (!anchorReason || anchorReason === 'no-face') && observation && context ? Object.freeze({ sessionId: context.sessionId,
      frameId: observation.frameId, timestampMs: observation.timestampMs, mediaTimeSeconds: observation.mediaTimeSeconds,
      revision: context.revision, context: Object.freeze({ ...context }) }) : null,
      reference: Object.freeze({ id: headReferenceId(reference), available: referenceCompatible, reason: referenceReason }),
      componentSchemas: Object.freeze({ eye: inputs.eye.schema, headPosition: inputs.headPosition.schema, headPose: inputs.headPose.schema }),
      openEyeGuard: groups.eye.valid && openEyeGuard,
      sameFrameConsistent: !anchorReason && Object.values(groups).every(g => g.synchronized), reason: anchorReason }),
    groups, profiles: Object.freeze({ eyeOnly: profile('eyeOnly'), eyeRotation: profile('eyeRotation'), full: profile('full') }) })
}
export function buildUnifiedFeatures(observation: FaceObservation | null, context: CaptureContext | null, reference: HeadReference | null,
  now: number, parts = computeFrameFeatures(observation, context, now)) {
  return combineFeatureGroups(observation, context, reference, now, featureGroupInputs(parts, observation, reference), parts.eye.eyeOpenForFeatures)
}
export type UnifiedFeatures = ReturnType<typeof buildUnifiedFeatures>
