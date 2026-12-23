import type { InteractionActivation } from '../../interaction/controller'
export const PICTURE_IDS = ['cat', 'dog', 'elephant', 'bird', 'apple', 'banana', 'ball', 'book'] as const
export type PictureId = typeof PICTURE_IDS[number]
export interface PictureSettings { choices: 2 | 3 | 4; mode: 'free' | 'practice' | 'assessment'; feedback: boolean; confirmation: 'blink' | 'dwell-only' }
export const DEFAULT_PICTURE_SETTINGS: Readonly<PictureSettings> = Object.freeze({ choices: 4, mode: 'free', feedback: true, confirmation: 'blink' })
export interface PictureQuestion { readonly id: string; readonly stimulus: PictureId; readonly choices: readonly PictureId[]; readonly answer: PictureId }
export function makeQuestions(count: 2 | 3 | 4, seed: number): readonly PictureQuestion[] {
  if (![2, 3, 4].includes(count)) throw new Error('unsupported-picture-choice-count')
  let state = seed >>> 0 || 1, previous = -1
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
  const shuffle = <T,>(values: readonly T[]) => { const rows = [...values]; for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]] }; return rows }
  return Object.freeze(shuffle(PICTURE_IDS).map((answer, index) => {
    const choices = shuffle([answer, ...shuffle(PICTURE_IDS.filter(id => id !== answer)).slice(0, count - 1)])
    let position = choices.indexOf(answer)
    if (position === previous) { const next = (position + 1) % count; [choices[position], choices[next]] = [choices[next], choices[position]]; position = next }
    previous = position
    return Object.freeze({ id: `picture-question-${index + 1}`, stimulus: answer, answer, choices: Object.freeze(choices) })
  }))
}
/** Educational response state only; no gaze, dwell, camera or eligibility engine. */
export class PictureSelectionSession {
  readonly questions: readonly PictureQuestion[]
  index = 0
  phase: 'ready' | 'feedback' | 'completed' | 'cancelled' | 'interrupted' = 'ready'
  feedback: 'correct' | 'incorrect' | 'selected' | null = null
  selected: PictureId | null = null
  private presentedAt: number
  private rows = PICTURE_IDS.map(() => ({ attempted: false, correct: 0, incorrect: 0, retries: 0, uncertain: 0, selectionMs: 0, selections: 0, dwellMs: 0, dwells: 0, latencyMs: 0, latencies: 0, confirmations: { blink: 0, dwell: 0, explicit: 0, pointer: 0 }, input: { gaze: 0, mouse: 0, touch: 0, keyboard: 0 } }))
  constructor(readonly settings: Readonly<PictureSettings>, seed: number, now: number) { this.questions = settings.mode === 'free' ? Object.freeze(makeQuestions(settings.choices, seed).slice(0, 1)) : makeQuestions(settings.choices, seed); this.presentedAt = now }
  get question() { return this.questions[Math.min(this.index, this.questions.length - 1)] }
  select(questionId: string, choice: PictureId, activation: InteractionActivation) {
    if (this.phase !== 'ready' || questionId !== this.question.id || !this.question.choices.includes(choice)
      || !Number.isFinite(activation.atMs) || activation.atMs < this.presentedAt) return false
    const row = this.rows[this.index]
    if (this.settings.mode === 'assessment' && row.attempted) return false
    row.attempted = this.settings.mode !== 'free'; row.selections++; row.confirmations[activation.confirmation]++; if (activation.selectionLatencyMs != null) { row.latencyMs += activation.selectionLatencyMs; row.latencies++ }; row.input[activation.inputMethod]++; row.selectionMs += activation.atMs - this.presentedAt
    if (activation.dwellMs !== null && Number.isFinite(activation.dwellMs) && activation.dwellMs >= 0) { row.dwellMs += activation.dwellMs; row.dwells++ }
    if (this.settings.mode === 'free') { this.selected = choice; this.feedback = 'selected'; this.phase = 'feedback'; return true }
    const correct = choice === this.question.answer
    if (correct) row.correct++; else { row.incorrect++; if (this.settings.mode === 'practice') row.retries++ }
    this.selected = choice; this.feedback = correct ? 'correct' : 'incorrect'; this.phase = 'feedback'; return true
  }
  advance(questionId: string, now: number) {
    if (this.phase !== 'feedback' || this.question.id !== questionId || !Number.isFinite(now) || now < this.presentedAt) return false
    if (this.settings.mode === 'free') { this.phase = 'ready'; this.feedback = null; this.presentedAt = now; return true }
    if (this.feedback === 'correct' || this.settings.mode === 'assessment') this.index++
    this.feedback = null; this.selected = null
    if (this.index === this.questions.length) this.phase = 'completed'
    else { this.phase = 'ready'; this.presentedAt = now }
    return true
  }
  finishFree() { if (this.settings.mode === 'free' && this.rows[0].selections > 0 && (this.phase === 'ready' || this.phase === 'feedback')) this.phase = 'completed' }
  uncertainty(count: number) { if (this.phase !== 'completed' && this.index < this.rows.length && Number.isFinite(count) && count > 0) this.rows[this.index].uncertain += Math.floor(count) }
  stop(status: 'cancelled' | 'interrupted') { if (this.phase === 'ready' || this.phase === 'feedback') this.phase = status }
  summary(interaction: { counts: { uncertain: number; cancelled: number; trackingLosses: number; recoveries: number } }) {
    const sum = (key: 'correct' | 'incorrect' | 'retries' | 'uncertain' | 'selectionMs' | 'selections' | 'dwellMs' | 'dwells' | 'latencyMs' | 'latencies') => this.rows.reduce((total, row) => total + row[key], 0)
    const attempted = this.rows.filter(row => row.attempted).length
    return { schema: 'omnisign.picture-selection.summary.v1', status: this.phase === 'completed' ? 'completed' : this.phase === 'cancelled' ? 'cancelled' : this.phase === 'interrupted' ? 'interrupted' : 'incomplete',
      mode: this.settings.mode, scoring: this.settings.mode === 'free' ? 'not-applicable-free-selection' : 'confirmed-picture-matching', choiceCount: this.settings.choices, confirmationMethod: this.settings.confirmation, feedbackEnabled: this.settings.feedback, totalQuestions: this.settings.mode === 'free' ? 0 : this.questions.length, completedQuestions: this.settings.mode === 'free' ? 0 : this.index, freeSelections: this.settings.mode === 'free' ? sum('selections') : 0, confirmedSelections: sum('selections'),
      questionsAttempted: attempted, confirmedCorrect: sum('correct'), confirmedIncorrect: sum('incorrect'), uncertainResponses: sum('uncertain'), retryCount: sum('retries'),
      assessmentScore: this.settings.mode === 'assessment' && attempted ? sum('correct') / attempted : null,
      meanSelectionTimeMs: sum('selections') ? sum('selectionMs') / sum('selections') : null, meanDwellCompletionMs: sum('dwells') ? sum('dwellMs') / sum('dwells') : null,
      inputMethods: Object.fromEntries((['gaze', 'mouse', 'touch', 'keyboard'] as const).map(method => [method, this.rows.reduce((total, row) => total + row.input[method], 0)])),
      confirmationOutcomes: Object.fromEntries((['blink', 'dwell', 'explicit', 'pointer'] as const).map(kind => [kind, this.rows.reduce((total, row) => total + row.confirmations[kind], 0)])), meanSelectionLatencyMs: sum('latencies') ? sum('latencyMs') / sum('latencies') : null, trackingInterruptions: interaction.counts.trackingLosses, recoveryEvents: interaction.counts.recoveries,
      interpretation: 'Free selection has no correct/incorrect answers or assessment score; completed means ended normally after a selection. Other modes are neutral picture matching only. Predicted gaze is not independently verified intention. Selection time is wall time since question display or practice retry, including waiting/recovery; not gaze accuracy or learning-difficulty evidence. Only confirmed choices are scored. Tracking uncertainty is never an incorrect answer. No raw biometric observations or gaze trajectories.' }
  }
}
