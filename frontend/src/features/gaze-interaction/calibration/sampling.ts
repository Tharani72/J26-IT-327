import type { CalibrationSample } from './session'
import type { CalibrationMethod } from './motion'

/** Deterministic cohort selection, not a change to ridge mathematics. Equal spatial
 * bin quotas, then equal static/continuous source counts for hybrid. No replacement. */
export function calibrationSelection(samples: readonly CalibrationSample[], method: CalibrationMethod) {
  if (method === 'static' || method === 'headAware') return { samples: [...samples], exclusions: { 'spatial-bin-balancing': 0, 'hybrid-source-balancing': 0, 'unsupported-source-provenance': 0 } }
  const select = (source: 'static' | 'continuous') => {
    const bins = new Map<string, CalibrationSample[]>()
    for (const sample of samples) {
      if (sample.metadata.provenance?.source !== source) continue
      const p = sample.metadata.targetNormalized, key = `${Math.min(3, Math.floor(p.x * 4))}:${Math.min(3, Math.floor(p.y * 4))}`
      const bin = bins.get(key) ?? []; bin.push(sample); bins.set(key, bin)
    }
    if (!bins.size) return []
    const quota = Math.min(24, ...[...bins.values()].map(bin => bin.length))
    return [...bins.values()].flatMap(bin => Array.from({ length: quota }, (_, i) => bin[Math.floor((i + .5) * bin.length / quota)]))
  }
  const continuous = select('continuous')
  const matched = samples.filter(sample => (['continuous', 'continuousHeadAware'].includes(method) ? sample.metadata.provenance?.source === 'continuous' : ['static', 'continuous'].includes(sample.metadata.provenance?.source ?? ''))).length
  if (['continuous', 'continuousHeadAware'].includes(method)) return { samples: continuous, exclusions: { 'spatial-bin-balancing': matched - continuous.length, 'hybrid-source-balancing': 0, 'unsupported-source-provenance': samples.length - matched } }
  const fixed = select('static'), count = Math.min(fixed.length, continuous.length)
  const thin = (values: CalibrationSample[]) => Array.from({ length: count }, (_, i) => values[Math.floor((i + .5) * values.length / count)])
  return { samples: [...thin(fixed), ...thin(continuous)], exclusions: { 'spatial-bin-balancing': matched - fixed.length - continuous.length, 'hybrid-source-balancing': fixed.length + continuous.length - count * 2, 'unsupported-source-provenance': samples.length - matched } }
}

/** Compatibility wrapper: cohort selection and ordering are unchanged. */
export function balanceCalibrationSamples(samples: readonly CalibrationSample[], method: CalibrationMethod): CalibrationSample[] { return calibrationSelection(samples, method).samples }
