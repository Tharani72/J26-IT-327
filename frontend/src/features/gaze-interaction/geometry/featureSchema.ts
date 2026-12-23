export const FEATURE_SCHEMA_VERSION = 'omnisign.eye.v1' as const
export const EYE_FEATURE_NAMES = ['irisX', 'irisY', 'openness', 'irisRadius', 'verticalRatio'] as const
export type EyeFeatureName = typeof EYE_FEATURE_NAMES[number]
export type EyeFeatures = Readonly<Record<EyeFeatureName, number>>
export const FEATURE_ORDER = Object.freeze(
  (['left', 'right'] as const).flatMap(side => EYE_FEATURE_NAMES.map(name => `${side}.${name}`)),
)
export function orderedFeatures(left: EyeFeatures, right: EyeFeatures): readonly number[] {
  return Object.freeze([left, right].flatMap(eye => EYE_FEATURE_NAMES.map(name => eye[name])))
}
