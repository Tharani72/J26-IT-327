import { FEATURE_ORDER } from '../geometry/featureSchema'
import { HEAD_FEATURE_ORDER } from '../geometry/headFeatureSchema'
import { HEAD_POSE_ORDER } from '../geometry/headPoseSchema'
export const GAZE_FEATURE_SCHEMA_VERSION = 'omnisign.gaze.features.v1' as const
export const GAZE_FEATURE_ORDER = Object.freeze([...FEATURE_ORDER, ...HEAD_FEATURE_ORDER, ...HEAD_POSE_ORDER])
export const FEATURE_PROFILES = Object.freeze({
  eyeOnly: Object.freeze({ dimension: 10, order: Object.freeze([...FEATURE_ORDER]), indices: Object.freeze(Array.from({ length: 10 }, (_, i) => i)) }),
  eyeRotation: Object.freeze({ dimension: 13, order: Object.freeze([...FEATURE_ORDER, ...HEAD_POSE_ORDER]), indices: Object.freeze([...Array.from({ length: 10 }, (_, i) => i), 15, 16, 17]) }),
  full: Object.freeze({ dimension: 18, order: GAZE_FEATURE_ORDER, indices: Object.freeze(Array.from({ length: 18 }, (_, i) => i)) }),
})
export type FeatureProfile = keyof typeof FEATURE_PROFILES
