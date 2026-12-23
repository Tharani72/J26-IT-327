export const HEAD_FEATURE_SCHEMA_VERSION = 'omnisign.head.v1' as const
export const HEAD_FEATURE_ORDER = Object.freeze([
  'centerDxFaceWidths', 'centerDyFaceHeights', 'noseDxFaceWidths', 'noseDyFaceHeights', 'scaleRatio',
] as const)
export type HeadFeatureName = typeof HEAD_FEATURE_ORDER[number]
export type HeadFeatures = Readonly<Record<HeadFeatureName, number>>
export const orderedHeadFeatures = (features: HeadFeatures): readonly number[] =>
  Object.freeze(HEAD_FEATURE_ORDER.map(name => features[name]))
