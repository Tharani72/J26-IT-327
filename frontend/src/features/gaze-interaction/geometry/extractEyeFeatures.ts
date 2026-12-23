import { isFresh, validateObservation, type CaptureContext, type FaceObservation } from '../contracts'
import { calculateEyeFeatures, type EyeResult } from './eyeFeatures'
import { FEATURE_SCHEMA_VERSION, orderedFeatures } from './featureSchema'
export function extractEyeFeatures(observation: FaceObservation | null, context: CaptureContext | null, now: number) {
  const unavailable = (reason: string) => ({ schema: FEATURE_SCHEMA_VERSION, available: false as const,
    reason, frame: null, left: null, right: null, vector: null, geometryValid: false, eyeOpenForFeatures: false, gazePredictionEligible: false as const })
  if (!observation || !context) return unavailable('no-current-observation')
  try { validateObservation(observation) } catch { return unavailable('invalid-observation') }
  if (!Number.isFinite(now) || !isFresh(observation, context, now)) return unavailable('stale-or-changed-context')
  if (!observation.landmarks.length) return unavailable('no-face')
  const { width, height } = observation.context
  const left: EyeResult = calculateEyeFeatures(observation.landmarks, width, height, 'left')
  const right: EyeResult = calculateEyeFeatures(observation.landmarks, width, height, 'right')
  return { schema: FEATURE_SCHEMA_VERSION, available: true as const, reason: null,
    frame: { frameId: observation.frameId, sessionId: context.sessionId, revision: context.revision, timestampMs: observation.timestampMs },
    left, right, geometryValid: left.valid && right.valid,
    vector: left.valid && right.valid ? orderedFeatures(left.features, right.features) : null,
    eyeOpenForFeatures: left.eyeOpenForFeatures && right.eyeOpenForFeatures,
    // No prediction model/eligibility policy exists in DEV-003.2.
    gazePredictionEligible: false as const }
}
