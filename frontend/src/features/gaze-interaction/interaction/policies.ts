export type TaskKind = 'navigation' | 'single-answer' | 'multiple-choice' | 'matching' | 'drag-drop' | 'communication'
export interface InteractionPreferences { dwellMs: number; cooldownMs: number; speed: number; confirmation: 'dwell-only' | 'blink'; adaptation: boolean }
export const DEFAULT_PREFERENCES: Readonly<InteractionPreferences> = Object.freeze({ dwellMs: 1000, cooldownMs: 1000, speed: 1, confirmation: 'dwell-only', adaptation: false })
export const INTERACTION_LIMITS = Object.freeze({ maxAgeMs: 250, recoveryMs: 8000, recoveryStableMs: 200, armTimeoutMs: 8000, acquisitionMs: 120,
  maxP90DiagonalFraction: .20, maxValidationOobRate: .15, maxEyeCalibrationMs: 8000 })
export function boundedPreferences(value: Partial<InteractionPreferences>): InteractionPreferences {
  const bound = (n: unknown, low: number, high: number, fallback: number) => typeof n === 'number' && Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : fallback
  return { dwellMs: bound(value.dwellMs, 700, 2000, 1000), cooldownMs: bound(value.cooldownMs, 700, 2500, 1000), speed: bound(value.speed, .8, 1.25, 1), confirmation: value.confirmation === 'blink' ? 'blink' : 'dwell-only', adaptation: value.adaptation === true }
}
export const TASK_POLICIES: Record<TaskKind, { factor: number; confirmation: boolean; limitedAllowed: boolean }> = {
  navigation: { factor: 1, confirmation: false, limitedAllowed: true }, 'single-answer': { factor: 1.1, confirmation: false, limitedAllowed: false },
  'multiple-choice': { factor: 1.15, confirmation: true, limitedAllowed: false }, matching: { factor: 1.15, confirmation: true, limitedAllowed: false },
  'drag-drop': { factor: 1.25, confirmation: true, limitedAllowed: false }, communication: { factor: 1.4, confirmation: true, limitedAllowed: false },
}
export function dwellRequirement(preferences: InteractionPreferences, task: TaskKind, unstable: boolean, accidentalIndicators: number) {
  const adaptation = preferences.adaptation ? 1 + .1 * Math.min(3, accidentalIndicators) : 1
  return Math.max(700, Math.min(3000, preferences.dwellMs / preferences.speed * TASK_POLICIES[task].factor * (unstable ? 1.25 : 1) * adaptation))
}
