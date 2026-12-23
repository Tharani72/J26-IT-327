import type { CalibrationSample } from '../calibration/session'
import { GAZE_FEATURE_ORDER } from '../features/featureSchema'
import { screenBin } from '../calibration/trainingStrategies'

export function featureMoments(rows: readonly (readonly number[])[]) {
  return GAZE_FEATURE_ORDER.map((name, i) => {
    const values = rows.map(row => row[i]).filter(Number.isFinite), mean = values.reduce((sum, value) => sum + value / values.length, 0)
    const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2 / values.length, 0))
    return { name, units: name.endsWith('Deg') ? 'degrees' : name.includes('FaceWidths') ? 'reference-face-widths' : name.includes('FaceHeights') ? 'reference-face-heights' : 'dimensionless-ratio', count: values.length, mean: values.length ? mean : null, sd: values.length ? sd : null,
      min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null,
      nearConstant: values.length ? sd <= 1e-4 * Math.max(1, Math.abs(mean)) : null }
  })
}
export function sampleCoverage(samples: readonly CalibrationSample[], timeline?: { start: number; end: number }) {
  const times = samples.map(sample => sample.metadata.identity.timestampMs).sort((a, b) => a - b), low = times[0] ?? 0, high = times[times.length - 1] ?? 0
  const start = timeline?.start ?? low, end = timeline?.end ?? high
  if (![start, end].every(Number.isFinite) || end < start || samples.some(sample => sample.metadata.identity.timestampMs < start || sample.metadata.identity.timestampMs > end)) throw new Error('incompatible-coverage-timeline')
  const bins: Record<string, number> = {}, segments: Record<string, number> = {}, cells: Record<string, number> = {}
  const temporalQuartiles = [0, 0, 0, 0]
  for (const sample of samples) {
    const bin = screenBin(sample), segment = sample.metadata.provenance?.segment, condition = sample.metadata.provenance?.headCondition ?? 'unguided'
    bins[bin] = (bins[bin] ?? 0) + 1
    if (segment !== null && segment !== undefined) segments[`trajectory-${segment + 1}`] = (segments[`trajectory-${segment + 1}`] ?? 0) + 1
    const cell = `${condition}|${bin}`; cells[cell] = (cells[cell] ?? 0) + 1
    temporalQuartiles[end > start ? Math.min(3, Math.floor((sample.metadata.identity.timestampMs - start) / (end - start) * 4)) : 0]++
  }
  return { observations: samples.length, spatialBins: bins, occupiedSpatialBins: Object.keys(bins).length, totalSpatialBins: 16, trajectorySegments: segments,
    observedSegmentCount: Object.keys(segments).length, targetHeadConditionCells: cells, temporalQuartiles,
    timelineSpanMs: end - start, observationSpanMs: high - low, startLagMs: samples.length ? low - start : null, endLagMs: samples.length ? end - high : null, temporalSpanFraction: samples.length > 1 && end > start ? (high - low) / (end - start) : null,
    observedHeadConditions: [...new Set(samples.map(sample => sample.metadata.provenance?.headCondition ?? 'unguided'))].map(condition => ({ condition, headFeatureMoments: featureMoments(samples.filter(sample => (sample.metadata.provenance?.headCondition ?? 'unguided') === condition).flatMap(sample => sample.profiles.full ? [sample.profiles.full.vector] : [])).slice(10) })), largestObservedGapMs: times.length > 1 ? Math.max(...times.slice(1).map((at, i) => at - times[i])) : null }
}
/** Jacobi eigenvalue iteration on the standardized correlation matrix, strictly
 * diagnostic. It never enters the ridge solver or changes feature normalization. */
export function correlationDiagnostics(rows: readonly (readonly number[])[]) {
  const moments = featureMoments(rows), active = moments.flatMap((row, i) => row.sd !== null && row.sd > 1e-12 * Math.max(1, Math.abs(row.mean!)) ? [i] : [])
  if (!rows.length || !active.length) return { activeDimensions: 0, effectiveRank: 0, rankDeficient: true, conditionEstimate: null, stronglyCorrelatedPairs: [] as { first: string; second: string; correlation: number }[] }
  const matrix = active.map(i => active.map(j => rows.reduce((sum, row) => sum + ((row[i] - moments[i].mean!) / moments[i].sd!) * ((row[j] - moments[j].mean!) / moments[j].sd!) / rows.length, 0)))
  const pairs: { first: string; second: string; correlation: number }[] = []
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) if (Math.abs(matrix[i][j]) >= .95) pairs.push({ first: GAZE_FEATURE_ORDER[active[i]], second: GAZE_FEATURE_ORDER[active[j]], correlation: matrix[i][j] })
  for (let step = 0; step < active.length * active.length * 50; step++) {
    let p = 0, q = 0, largest = 0
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) if (Math.abs(matrix[i][j]) > largest) { largest = Math.abs(matrix[i][j]); p = i; q = j }
    if (largest < 1e-10) break
    const angle = .5 * Math.atan2(2 * matrix[p][q], matrix[q][q] - matrix[p][p]), c = Math.cos(angle), s = Math.sin(angle)
    const pp = matrix[p][p], qq = matrix[q][q], pq = matrix[p][q]
    for (let k = 0; k < active.length; k++) if (k !== p && k !== q) {
      const a = matrix[k][p], b = matrix[k][q]; matrix[k][p] = matrix[p][k] = c * a - s * b; matrix[k][q] = matrix[q][k] = s * a + c * b
    }
    matrix[p][p] = c * c * pp - 2 * s * c * pq + s * s * qq; matrix[q][q] = s * s * pp + 2 * s * c * pq + c * c * qq; matrix[p][q] = matrix[q][p] = 0
  }
  const eigen = matrix.map((row, i) => Math.max(0, row[i])), max = Math.max(...eigen), nonzero = eigen.filter(value => value > max * 1e-8)
  return { basis: 'unregularized standardized input design; rank deficiency does not imply ridge QR failure', activeDimensions: active.length, effectiveRank: nonzero.length, rankDeficient: nonzero.length < active.length,
    conditionEstimate: nonzero.length === active.length ? Math.sqrt(max / Math.min(...nonzero)) : null, stronglyCorrelatedPairs: pairs }
}
