import { INTERACTION_LIMITS as L } from './policies'
export interface ReliabilityInput {
  developmentTesting?: boolean
  tracking: boolean; fresh: boolean; compatible: boolean; validated: boolean; quality: boolean
  eye: boolean; open: boolean; head: boolean; supported: boolean; finite: boolean; inBounds: boolean; stable: boolean
}
export type ReliabilityState = 'reliable' | 'limited' | 'unreliable' | 'unavailable'
export interface Reliability { schema: 'omnisign.interaction.reliability.v1'; state: ReliabilityState; reason: string; eligible: boolean }
/** Explicit provisional rules, not a probability of correctness. */
export function assessReliability(i: ReliabilityInput): Reliability {
  const fail = (state: ReliabilityState, reason: string, eligible = false): Reliability => ({ schema: 'omnisign.interaction.reliability.v1', state, reason, eligible })
  if (!i.compatible) return fail('unavailable', 'context-or-model-incompatible')
  if (!i.validated && !i.developmentTesting) return fail('unavailable', 'independent-validation-required')
  if (!i.tracking) return fail('unavailable', 'tracking-unavailable')
  if (!i.fresh) return fail('unavailable', 'observation-stale-or-mismatched')
  if (!i.eye || !i.open) return fail('unreliable', 'eye-geometry-or-openness')
  if (!i.head || !i.supported) return fail('unreliable', 'head-outside-demonstrated-support')
  if (!i.finite || !i.inBounds) return fail('unreliable', 'prediction-invalid-or-out-of-bounds')
  if (!i.quality && !i.developmentTesting) return fail('unreliable', 'independent-quality-insufficient')
  if (!i.stable) return fail('limited', 'pointer-moving', true)
  return fail('reliable', i.developmentTesting ? 'adult-development-only-not-accuracy-validated' : 'eligible-provisional', true)
}
export function validationQuality(p90Fraction: number | null, oobRate: number | null) {
  return p90Fraction !== null && oobRate !== null && Number.isFinite(p90Fraction) && Number.isFinite(oobRate)
    && p90Fraction >= 0 && p90Fraction <= L.maxP90DiagonalFraction && oobRate >= 0 && oobRate <= L.maxValidationOobRate
}
