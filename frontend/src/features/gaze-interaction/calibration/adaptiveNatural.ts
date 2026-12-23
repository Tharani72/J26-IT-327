import { HEAD_CALIBRATION_CONDITIONS, HEAD_CALIBRATION_LIMITS as L, headConditionEvidence } from './headAware'
import { observedHeadCondition, type PoseDirections } from './continuousHead'
import type { CalibrationSample } from './session'
import { poseFromMatrix } from '../geometry/headPose'

export const ADAPTIVE_PROTOCOL = 'omnisign.adaptive-natural.v2'
/** Finite learner UX bounds, not sample-quality or accuracy thresholds. */
export const ADAPTIVE_SESSION_LIMITS = Object.freeze({ maxElapsedMs: 180000, maxInvalidMs: 20000, maxRecoveryEvents: 12, maxRetriesPerSweep: 2 })
// Seven independent sweeps leave four training groups after holding out a
// middle sweep and purging its two neighbours in the existing evaluation.
export function adaptiveNaturalProtocol() {
  return Object.freeze({ version: 'omnisign.gaze.calibration.protocol.v1' as const, layout: 'continuousHeadAware' as const, margin: .08,
    order: ADAPTIVE_PROTOCOL, targets: Object.freeze(Array.from({ length: 7 }, (_, i) => Object.freeze({ id: `trajectory-${i + 1}`, point: Object.freeze({ x: .5, y: .46 }), headCondition: 'natural', instruction: 'Follow the butterfly comfortably.' }))) })
}
/** Reconstruct Rz(roll) Ry(yaw) Rx(pitch), inverse of the existing ZYX
 * extractor. Inputs are native camera degrees; preview mirroring never enters. */
export function orientationMatrix(angles: readonly number[]) {
  const [yaw, pitch, roll] = angles.map(n => n * Math.PI / 180)
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll)
  return [cr * cy, cr * sy * sp - sr * cp, cr * sy * cp + sr * sp, sr * cy, sr * sy * sp + cr * cp, sr * sy * cp - cr * sp, -sy, cy * sp, cy * cp]
}
export function neutralRelativeAngles(neutral: readonly number[], current: readonly number[]) {
  const a = orientationMatrix(neutral), b = orientationMatrix(current)
  const r = Array.from({ length: 9 }, (_, i) => { const row = Math.floor(i / 3), col = i % 3; return a[row] * b[col] + a[row + 3] * b[col + 3] + a[row + 6] * b[col + 6] })
  const pose = poseFromMatrix({ rows: 4, columns: 4, layout: 'column-major', data: [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, 0, 0, 0, 1] })
  return pose.valid ? [pose.angles.yawDeg, pose.angles.pitchDeg, pose.angles.rollDeg] : null
}
export function adaptiveEvidence(condition: string, vector: readonly number[] | null, baseline: readonly number[] | null, directions: PoseDirections) {
  if (!vector || !baseline) return headConditionEvidence(condition, vector, baseline)
  const angles = neutralRelativeAngles(baseline.slice(0, 3), vector.slice(0, 3))
  if (!angles) return headConditionEvidence(condition, null, null)
  if (/^(yaw|pitch)-/.test(condition) && !directions.verified) return { achieved: false, status: 'direction-unverified', reason: 'Anatomical pose signs require facilitator attestation.', progress: 0 }
  return observedHeadCondition(condition, [...angles, ...vector.slice(3)], [0, 0, 0, ...baseline.slice(3)], directions)
}
type NeutralRow = { frame: number; at: number; vector: readonly number[] }
export class NaturalNeutralWindow {
  private rows: NeutralRow[] = []
  add(frame: number, at: number, vector: readonly number[] | null) {
    if (!Number.isSafeInteger(frame) || frame < 0 || !Number.isFinite(at) || at < 0 || !vector || vector.length !== 6 || !vector.every(Number.isFinite)) { this.rows = []; return }
    const last = this.rows[this.rows.length - 1]
    if (last?.frame === frame) return
    if (last && frame < last.frame) { this.rows = []; return }
    if (last && (at <= last.at || at - last.at > 250)) this.rows = []
    this.rows = [...this.rows.filter(r => at - r.at <= 800), { frame, at, vector: [...vector] }]
  }
  get reference() {
    if (this.rows.length < 8 || this.rows[this.rows.length - 1]!.at - this.rows[0].at < 500) return null
    const first = this.rows[0].vector
    if (this.rows.some(r => !headConditionEvidence('neutral', r.vector, first).achieved)) return null
    // SO(3) medoid: an actual synchronized observation, not independent axis means.
    const distance = (a: NeutralRow, b: NeutralRow) => { const ra = orientationMatrix(a.vector.slice(0, 3)), rb = orientationMatrix(b.vector.slice(0, 3)); return Math.acos(Math.max(-1, Math.min(1, (ra.reduce((s, n, i) => s + n * rb[i], 0) - 1) / 2))) }
    return this.rows.reduce((best, r) => this.rows.reduce((s, other) => s + distance(r, other), 0) < this.rows.reduce((s, other) => s + distance(best, other), 0) ? r : best).vector
  }
  get progress() { const spanMs=this.rows.length?this.rows[this.rows.length-1].at-this.rows[0].at:0,stable=this.rows.every(r=>headConditionEvidence('neutral',r.vector,this.rows[0].vector).achieved);return {count:this.rows.length,spanMs,ready:!!this.reference,reason:!stable?'head-motion-exceeds-existing-temporal-stability-envelope':this.rows.length<8?'insufficient-distinct-head-frames':spanMs<500?'insufficient-head-stability-span':'ready'} }
  freshReference(now: number) { const last = this.rows[this.rows.length - 1]; return last && now >= last.at && now - last.at <= 250 ? this.reference : null }
  clear() { this.rows = [] }
}
/** Summary only: coverage is measured from retained eligible training samples,
 * never inferred from the requested instruction or a single transient frame. */
export function naturalCoverage(samples: readonly CalibrationSample[], baseline: readonly number[] | null, directions: PoseDirections) {
  const counts = Object.fromEntries(HEAD_CALIBRATION_CONDITIONS.map(([name]) => [name, { eligibleSamples: 0, screenBins: new Set<string>(), sweeps: new Set<string>() }]))
  for (const s of samples) {
    if (s.metadata.identity.context.mirroredInference) continue // Native anatomical convention unavailable.
    const vector = s.profiles.full?.vector
    if (!vector) continue
    if (!baseline) continue
    const angles = neutralRelativeAngles(baseline.slice(0, 3), vector.slice(15, 18))
    if (!angles) continue
    const head = [...angles, vector[10], vector[11], vector[14]], neutral = [0, 0, 0, ...baseline.slice(3)]
    for (const [condition] of HEAD_CALIBRATION_CONDITIONS) if ((!/^(yaw|pitch)-/.test(condition) || directions.verified) && observedHeadCondition(condition, head, neutral, directions).achieved) {
      const row = counts[condition]; row.eligibleSamples++; row.screenBins.add(`${Math.min(3, Math.floor(s.metadata.targetNormalized.x * 4))}:${Math.min(3, Math.floor(s.metadata.targetNormalized.y * 4))}`); row.sweeps.add(s.metadata.targetId)
    }
  }
  const conditions = Object.entries(counts).map(([condition, row]) => ({ condition, eligibleSamples: row.eligibleSamples, spatialBins: row.screenBins.size, sweeps: row.sweeps.size,
    covered: row.eligibleSamples >= 20 && row.screenBins.size >= 10 && row.sweeps.size >= 2, directionVerified: !/^(yaw|pitch)-/.test(condition) || directions.verified }))
  return { schema: 'omnisign.adaptive-coverage.v1', conditions, missingConditions: conditions.filter(r => !r.covered).map(r => r.condition), headCoverageComplete: conditions.every(r => r.covered),
    thresholds: { minSamples: 20, minSpatialBins: 10, minSweeps: 2, movement: L }, interpretation: 'Conservative experimental coverage audit, not head robustness or verified fixation. Unverified anatomical rotations receive no coverage credit.' }
}
