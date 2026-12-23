import type { CalibrationSample } from './session'
import type { CalibrationMethod } from './motion'
import { calibrationSelection } from './sampling'
export const TRAINING_STRATEGIES = ['legacy-balanced', 'all-eligible', 'representative'] as const
export type TrainingStrategy = typeof TRAINING_STRATEGIES[number]
export const screenBin = (sample: CalibrationSample) => `${Math.min(3, Math.floor(sample.metadata.targetNormalized.x * 4))}:${Math.min(3, Math.floor(sample.metadata.targetNormalized.y * 4))}`

/** Provisional alternative, chosen before validation. Covers every observed
 * screen/source/condition/trajectory stratum, then adds evenly timed observations.
 * No vector synthesis, weighting, or change to ridge mathematics. */
export function representativeSamples(samples: readonly CalibrationSample[], method: CalibrationMethod): CalibrationSample[] {
  const choose = (pool: readonly CalibrationSample[], budget?: number) => {
    const buckets = new Map<string, CalibrationSample[]>()
    for (const sample of pool) {
      const provenance = sample.metadata.provenance
      const key = `${provenance?.source ?? 'static'}|${provenance?.headCondition ?? 'unguided'}|${screenBin(sample)}|${provenance?.segment ?? sample.metadata.targetId}`
      const values = buckets.get(key) ?? []; values.push(sample); buckets.set(key, values)
    }
    const groups = [...buckets.values()].map(values => [...values].sort((a, b) => a.metadata.identity.timestampMs - b.metadata.identity.timestampMs))
    const limit = Math.min(pool.length, budget ?? Math.max(256, groups.length * 2)), quotas = groups.map(() => 0)
    let left = limit
    while (left) { let changed = false; for (let i = 0; i < groups.length && left; i++) if (quotas[i] < groups[i].length) { quotas[i]++; left--; changed = true } if (!changed) break }
    return groups.flatMap((group, index) => Array.from({ length: quotas[index] }, (_, i) => group[Math.floor((i + .5) * group.length / quotas[index])]))
  }
  if (method !== 'hybrid') return choose(samples)
  const fixed = samples.filter(sample => sample.metadata.provenance?.source === 'static'), motion = samples.filter(sample => sample.metadata.provenance?.source === 'continuous')
  const count = Math.min(fixed.length, motion.length, 256)
  return [...choose(fixed, count), ...choose(motion, count)]
}
export function selectTrainingStrategy(samples: readonly CalibrationSample[], method: CalibrationMethod, strategy: TrainingStrategy) {
  if (!TRAINING_STRATEGIES.includes(strategy)) throw new Error('unknown-training-strategy')
  if (strategy === 'legacy-balanced') return calibrationSelection(samples, method)
  const selected = strategy === 'all-eligible' ? [...samples] : representativeSamples(samples, method)
  return { samples: selected, exclusions: { [`${strategy}-selection`]: samples.length - selected.length } }
}
