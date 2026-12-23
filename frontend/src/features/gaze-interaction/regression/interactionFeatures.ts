import { FEATURE_PROFILES, type FeatureProfile } from '../features/featureSchema'

export const INTERACTION_TRANSFORM_SCHEMA = 'omnisign.gaze.selected-eye-head.v1' as const
export const INTERACTION_MODEL_SCHEMA = 'omnisign.gaze.regression.interaction-model.v1' as const
export type RegressionProfile = FeatureProfile | 'interaction'
export const COMPARISON_PROFILES = ['eyeOnly', 'eyeRotation', 'full', 'interaction'] as const
export const INTERACTION_ORDER = Object.freeze([...FEATURE_PROFILES.full.order,
  'meanBinocularIrisX*yawDeg', 'meanBinocularIrisY*pitchDeg',
  'meanBinocularIrisX*(scaleRatio-1)', 'meanBinocularIrisY*(scaleRatio-1)'])
export const INTERACTION_DEFINITION = Object.freeze({ dimension: 22, order: INTERACTION_ORDER })
export const regressionDefinition = (profile: RegressionProfile) => profile === 'interaction' ? INTERACTION_DEFINITION : FEATURE_PROFILES[profile]
export const sourceProfile = (profile: RegressionProfile): FeatureProfile => profile === 'interaction' ? 'full' : profile
const index = (name: string) => FEATURE_PROFILES.full.order.indexOf(name)
const [lx, ly, rx, ry, scale, yaw, pitch] = ['left.irisX', 'left.irisY', 'right.irisX', 'right.irisY', 'scaleRatio', 'yawDeg', 'pitchDeg'].map(index)
/** Both anatomical eyes use native image-right horizontal axes and corresponding
 * eye-local down axes (eyeConventions.ts). Preview mirroring never enters this basis.
 * Pure deterministic products: only subsequent Ridge standardization is fitted. */
export function selectedInteractions(full: readonly number[]): readonly number[] {
  if (full.length !== 18 || !full.every(Number.isFinite) || full[scale] <= 0) throw new Error('invalid-interaction-source-vector')
  const x = full[lx] / 2 + full[rx] / 2, y = full[ly] / 2 + full[ry] / 2, deltaScale = full[scale] - 1
  const vector = [...full, x * full[yaw], y * full[pitch], x * deltaScale, y * deltaScale]
  if (!vector.every(Number.isFinite)) throw new Error('nonfinite-interaction-transform')
  return Object.freeze(vector)
}
export const regressionVector = (profile: RegressionProfile, source: readonly number[]) => profile === 'interaction' ? selectedInteractions(source) : source
