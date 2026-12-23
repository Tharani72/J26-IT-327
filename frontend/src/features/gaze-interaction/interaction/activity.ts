export type PracticeKind = 'selection' | 'matching' | 'drag-drop'
/** Neutral original symbols only. Pending pickup is separate from a confirmed drop. */
export class PickPlaceActivity {
  picked: string | null = null
  completed = new Set<string>()
  correct = 0
  incorrect = 0
  cancelled = 0
  constructor(readonly pairs: Readonly<Record<string, string>> = { circle: 'circle-home', square: 'square-home', triangle: 'triangle-home' }) {}
  pickup(source: string) { if (!(source in this.pairs) || this.completed.has(source) || this.picked) return false; this.picked = source; return true }
  drop(destination: string) {
    if (!this.picked || !Object.values(this.pairs).includes(destination)) return 'invalid' as const
    if (this.pairs[this.picked] !== destination) { this.incorrect++; return 'incorrect' as const }
    this.completed.add(this.picked); this.picked = null; this.correct++; return 'correct' as const
  }
  cancel() { if (this.picked) this.cancelled++; this.picked = null }
  snapshot() { return { picked: this.picked, completed: [...this.completed], correct: this.correct, incorrect: this.incorrect, cancelled: this.cancelled } }
}
