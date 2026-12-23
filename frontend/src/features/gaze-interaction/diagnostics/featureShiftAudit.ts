import type { CalibrationSample } from '../calibration/session'
import { GAZE_FEATURE_ORDER, FEATURE_PROFILES, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { ValidationModels } from '../calibration/independentValidation'
import { featureMoments } from './trainingCoverage'
const zone = (value: number) => value < -1 ? -1 : value > 1 ? 1 : 0
export class FeatureShiftAudit {
  private training: ReturnType<typeof featureMoments>
  private summaries = GAZE_FEATURE_ORDER.map(() => ({ count: 0, mean: 0, m2: 0, min: Infinity, max: -Infinity, maxAbsZ: 0, above3: 0, above6: 0, constantTrainingDeviation: 0 }))
  private contributions: Record<string, { count: number; meanAbsX: number; meanAbsY: number; maxAbsX: number; maxAbsY: number; extremeCount: number; maxExtremeAbsX: number; maxExtremeAbsY: number }> = {}
  private dominance: Record<string, { outOfBoundsFrames: number; headDominantFrames: number; meanHeadAbsoluteFraction: number }> = {}
  private combinations = new Set<string>()
  private unseenCombinations = 0
  private featureCombinations = new Set<string>()
  private unseenFeatureCombinations = 0
  private commonFrames = 0
  private commonFrameIds = new Set<string>()
  private orderMismatches = 0
  constructor(samples: readonly CalibrationSample[], private models: ValidationModels) {
    const rows = samples.flatMap(sample => sample.profiles.full ? [sample.profiles.full.vector] : [])
    this.training = featureMoments(rows)
    for (const row of rows) { this.combinations.add(this.signature(row)); this.featureCombinations.add(this.signature(row, true)) }
  }
  private signature(row: readonly number[], includeEyes = false) { return (includeEyes ? row : row.slice(10)).map((value, i) => { const stats = this.training[includeEyes ? i : i + 10]; return zone(stats.sd ? (value - stats.mean!) / stats.sd : 0) }).join(':') }
  observe(features: UnifiedFeatures, profileAvailable: Readonly<Record<FeatureProfile, boolean>>, predictions?: Readonly<Record<FeatureProfile, { x: number; y: number } | null>>) {
    if (features.order.join('|') !== GAZE_FEATURE_ORDER.join('|')) { this.orderMismatches++; return }
    for (let i = 0; i < 18; i++) {
      const group = features.groups[i < 10 ? 'eye' : i < 15 ? 'headPosition' : 'headPose'], value = features.candidateValues[i]
      if (!group.valid || !group.synchronized || value === null || !Number.isFinite(value)) continue
      const summary = this.summaries[i], stats = this.training[i]
      summary.count++; const delta = value - summary.mean; summary.mean += delta / summary.count; summary.m2 += delta * (value - summary.mean)
      summary.min = Math.min(summary.min, value); summary.max = Math.max(summary.max, value)
      if (stats.sd && stats.sd > 1e-12 * Math.max(1, Math.abs(stats.mean!))) {
        const z = Math.abs((value - stats.mean!) / stats.sd); summary.maxAbsZ = Math.max(summary.maxAbsZ, z); if (z > 3) summary.above3++; if (z > 6) summary.above6++
      } else if (stats.mean !== null && Math.abs(value - stats.mean) > 1e-6 * Math.max(1, Math.abs(stats.mean))) summary.constantTrainingDeviation++
    }
    if (features.profiles.full.vector && Object.values(profileAvailable).every(Boolean)) {
      this.commonFrames++; const id = features.metadata.identity!; this.commonFrameIds.add(`${id.sessionId}:${id.revision}:${id.frameId}:${id.timestampMs}`); if (!this.combinations.has(this.signature(features.profiles.full.vector))) this.unseenCombinations++; if (!this.featureCombinations.has(this.signature(features.profiles.full.vector, true))) this.unseenFeatureCombinations++
    }
    for (const name of Object.keys(FEATURE_PROFILES) as FeatureProfile[]) {
      if (!profileAvailable[name] || !features.profiles[name].vector) continue
      const model = this.models[name]
      let eyeAbsolute = 0, headAbsolute = 0
      features.profiles[name].vector!.forEach((value, i) => {
        const key = `${name}:${model.order[i]}`, row = this.contributions[key] ?? { count: 0, meanAbsX: 0, meanAbsY: 0, maxAbsX: 0, maxAbsY: 0, extremeCount: 0, maxExtremeAbsX: 0, maxExtremeAbsY: 0 }
        const z = model.parameters.constant[i] ? 0 : (value - model.parameters.means[i]) / model.parameters.scales[i]
        const x = Math.abs(z * model.parameters.coefficientsX[i]), y = Math.abs(z * model.parameters.coefficientsY[i])
        const raw = predictions?.[name]; if (raw && (raw.x < 0 || raw.x > 1 || raw.y < 0 || raw.y > 1)) { row.extremeCount++; row.maxExtremeAbsX = Math.max(row.maxExtremeAbsX, x); row.maxExtremeAbsY = Math.max(row.maxExtremeAbsY, y) }
        if (i < 10) eyeAbsolute += x + y; else headAbsolute += x + y
        row.count++; row.meanAbsX += (x - row.meanAbsX) / row.count; row.meanAbsY += (y - row.meanAbsY) / row.count; row.maxAbsX = Math.max(row.maxAbsX, x); row.maxAbsY = Math.max(row.maxAbsY, y); this.contributions[key] = row
      })
      const raw = predictions?.[name]
      if (raw && (raw.x < 0 || raw.x > 1 || raw.y < 0 || raw.y > 1)) {
        const item = this.dominance[name] ?? { outOfBoundsFrames: 0, headDominantFrames: 0, meanHeadAbsoluteFraction: 0 }
        item.outOfBoundsFrames++; if (headAbsolute > eyeAbsolute) item.headDominantFrames++
        const fraction = headAbsolute + eyeAbsolute ? headAbsolute / (headAbsolute + eyeAbsolute) : 0
        item.meanHeadAbsoluteFraction += (fraction - item.meanHeadAbsoluteFraction) / item.outOfBoundsFrames; this.dominance[name] = item
      }
    }
  }
  sameCommonFrames(other: FeatureShiftAudit) { return this.commonFrameIds.size === other.commonFrameIds.size && [...this.commonFrameIds].every(id => other.commonFrameIds.has(id)) }
  clear() { this.commonFrameIds.clear(); this.commonFrames = 0; this.unseenCombinations = 0; this.unseenFeatureCombinations = 0; this.orderMismatches = 0; this.contributions = {}; this.dominance = {}; for (const row of this.summaries) Object.assign(row, { count: 0, mean: 0, m2: 0, min: Infinity, max: -Infinity, maxAbsZ: 0, above3: 0, above6: 0, constantTrainingDeviation: 0 }) }
  report() {
    return { schema: 'omnisign.feature-shift.summary.v1', training: this.training, validation: this.summaries.map((row, i) => ({ name: GAZE_FEATURE_ORDER[i], count: row.count,
      mean: row.count ? row.mean : null, sd: row.count ? Math.sqrt(row.m2 / row.count) : null, min: row.count ? row.min : null, max: row.count ? row.max : null,
      maxAbsTrainingZ: row.maxAbsZ, above3TrainingSd: row.above3, above6TrainingSd: row.above6, constantTrainingDeviation: row.constantTrainingDeviation })),
      outOfBoundsTermDominance: Object.entries(this.dominance).map(([profile, summary]) => ({ profile, ...summary })),
      featureContributions: Object.entries(this.contributions).map(([feature, summary]) => ({ feature, ...summary })).sort((a, b) => b.maxAbsX + b.maxAbsY - a.maxAbsX - a.maxAbsY),
      commonFrames: this.commonFrames, unseenCoarseHeadCombinations: this.unseenCombinations, unseenCoarseEyeHeadCombinations: this.unseenFeatureCombinations, orderMismatches: this.orderMismatches,
      interpretation: 'Summary moments and absolute normalized-output linear terms, not raw vectors/coefficients or causal importance. Z thresholds 3/6 and near-constant thresholds are provisional diagnostics, never prediction corrections. Joint bins are coarse training-SD zones, not an OOD guarantee. Includes measured frames from all attempts; no validation-based tuning.' }
  }
}
