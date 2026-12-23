import type { FaceObservation } from '../contracts'
import { VALIDATION_TARGETS } from '../calibration/motion'

export const HEAD_MOVEMENTS = [
  ['yaw-left', 'Gently turn your head left while keeping your intended gaze on the fixed dot.'],
  ['yaw-right', 'Gently turn your head right while keeping your intended gaze on the fixed dot.'],
  ['pitch-up', 'Gently tilt your face upward; keep looking at the fixed dot.'],
  ['pitch-down', 'Gently tilt your face downward; keep looking at the fixed dot.'],
  ['roll-left', 'Gently lean your head toward your left shoulder; keep looking at the fixed dot.'],
  ['roll-right', 'Gently lean your head toward your right shoulder; keep looking at the fixed dot.'],
  ['translate-left', 'Move your head slightly left without deliberately turning it; keep looking at the dot.'],
  ['translate-right', 'Move your head slightly right without deliberately turning it; keep looking at the dot.'],
  ['translate-up', 'Move your head slightly upward without deliberately tilting it; keep looking at the dot.'],
  ['translate-down', 'Move your head slightly downward without deliberately tilting it; keep looking at the dot.'],
  ['closer', 'Move a little closer, with your whole face in view; keep looking at the dot.'],
  ['farther', 'Move a little farther away; keep looking at the dot.'],
] as const
export type HeadCondition = typeof HEAD_MOVEMENTS[number][0] | 'neutral' | 'return-neutral'
export type HeadProtocol = 'feasibility' | 'extended' | 'm01' | 'adaptive-basic' | 'tolerance'
export const HEAD_VALIDATION_LIMITS = Object.freeze({ settlingMs: 1000, collectionMs: 2000, minSamples: 12, minCoverageMs: 1000, maxGapMs: 350, maxAgeMs: 250, maxRows: 240 })
export type HeadValidationLimits = { [K in keyof typeof HEAD_VALIDATION_LIMITS]: number }
export const HEAD_COVERAGE_LIMITS = Object.freeze({ yawDeg: 5, pitchDeg: 5, rollDeg: 3, centerX: .05, centerY: .05, scale: .05, neutralAngleDeg: 5, neutralPosition: .05, neutralScale: .05 })
export function headValidationProtocol(kind: HeadProtocol): readonly { readonly target: typeof VALIDATION_TARGETS[number]; readonly condition: HeadCondition; readonly instruction: string; readonly id: string }[] {
  if (kind === 'adaptive-basic') return Object.freeze(VALIDATION_TARGETS.map(target => Object.freeze({ target, condition: 'neutral' as const, instruction: 'Look at the flower comfortably.', id: `${target.id}:neutral` })))
  if (kind === 'm01') return Object.freeze([VALIDATION_TARGETS[0], VALIDATION_TARGETS[4]].flatMap(target => (['neutral', 'yaw-left', 'translate-left', 'closer', 'return-neutral'] as HeadCondition[]).map((condition, i) => Object.freeze({ target, condition, instruction: condition, id: `${target.id}:${i}:${condition}` }))))
  if (!['feasibility', 'extended'].includes(kind)) throw new Error('unknown-head-validation-protocol')
  const targets = kind === 'feasibility' ? [VALIDATION_TARGETS[4]] : VALIDATION_TARGETS
  return Object.freeze(targets.flatMap(target => {
    const steps: { target: typeof target; condition: HeadCondition; instruction: string }[] = [{ target, condition: 'neutral', instruction: 'Sit comfortably at neutral. Keep your intended gaze on the fixed dot. Confirm when ready.' }]
    for (const [condition, instruction] of HEAD_MOVEMENTS) {
      steps.push({ target, condition, instruction: `Return to neutral first. ${instruction}` })
      if (kind === 'extended') steps.push({ target, condition: 'return-neutral', instruction: 'Return to your neutral head position and keep looking at the same dot.' })
    }
    if (kind === 'feasibility') steps.push({ target, condition: 'return-neutral', instruction: 'Return to neutral and keep looking at the same dot. We will measure recovery.' })
    return steps.map((step, index) => Object.freeze({ ...step, id: `${target.id}:${index}:${step.condition}` }))
  }))
}
export function landmark152Status(observation: FaceObservation | null) {
  if (!observation) return null
  const p = observation.landmarks[152]
  const status = !observation.landmarks.length ? 'no-face' : !p ? 'missing' : ![p.x, p.y, p.z].every(Number.isFinite) ? 'nonfinite'
    : p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 'out-of-frame' : 'valid'
  return { frameId: observation.frameId, timestampMs: observation.timestampMs, sessionId: observation.context.sessionId, revision: observation.context.revision, status }
}
export type ChinStatus = ReturnType<typeof landmark152Status>
