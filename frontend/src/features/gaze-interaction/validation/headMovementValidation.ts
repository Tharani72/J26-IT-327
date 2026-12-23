import { isFresh, sameContext, type TrackingState } from '../contracts'
import { measureHead } from '../geometry/faceGeometry'
import { extractEyeFeatures } from '../geometry/extractEyeFeatures'
import { relativeHead, type HeadReference } from '../geometry/relativeHead'
import type { FrameFeatures } from '../features/unifiedFeatures'

export const VALIDATION_LIMITS = Object.freeze({ headMs: 2000, headSamples: 12, eyeMs: 5000, eyeSamples: 50,
  maxGapMs: 350, minValidRatio: .8, still: .05, movement: .12, scaleMovement: .10,
  headSd: .03, eyeDelta: .02, eyeRatioDelta: .05, graphMs: 10000, graphPoints: 150 })
export type TestStatus = 'Pass' | 'Fail' | 'Inconclusive' | 'Not Tested'
export const GUIDE = [
  ['reference', 'Set a head reference using Set Head Reference above.'],
  ['baseline', 'Remain at the reference position.'],
  ['left', 'Move toward native image-left and hold. Mirrored preview moves oppositely.'],
  ['right', 'Move toward native image-right and hold.'],
  ['up', 'Move upward and hold.'],
  ['down', 'Move downward and hold.'],
  ['closer', 'Move closer without deliberately turning your head, then hold.'],
  ['farther', 'Move farther away without deliberately turning your head, then hold.'],
  ['return', 'Return to the reference position and hold.'],
  ['stability', 'Remain still and verify that the saved reference has not changed.'],
  ['loss', 'Move your face completely out of the camera view.'],
  ['recovery', 'Return your face to the camera view.'],
  ['reset', 'Press Reset Head Reference above.'],
  ['new-reference', 'Set a new head reference above.'],
  ['restart', 'Stop and restart the camera without setting another reference.'],
  ['restart-reference', 'Set a head reference for the restarted camera.'],
  ['eye-baseline', 'Look at a fixed marker near the camera lens and hold at the reference position.'],
  ['eye-closer', 'Keep looking at that marker, move closer, minimize rotation and hold.'],
  ['eye-farther', 'Keep looking at that marker, move farther, minimize rotation and hold.'],
  ['eye-return', 'Return to the reference position while looking at the same marker.'],
] as const
export type StepId = typeof GUIDE[number][0]
export interface Summary { count: number; spanMs: number; mean: readonly number[]; sd: readonly number[] }
export interface TestResult { status: TestStatus; reason: string; summary?: Summary }
const untested = (): TestResult => ({ status: 'Not Tested', reason: 'No measurement captured.' })
const inconclusive = (reason: string): TestResult => ({ status: 'Inconclusive', reason })
const verdict = (pass: boolean, reason: string): TestResult => ({ status: pass ? 'Pass' : 'Fail', reason })
export function referenceIdentity(reference: HeadReference | null): string | null {
  return reference ? JSON.stringify(reference) : null
}
/** Online Welford aggregation: no per-frame measurement arrays are retained. */
export class MeasurementWindow {
  private mean: number[] = []
  private m2: number[] = []
  private count = 0
  private first = 0
  private last = 0
  private lastFrame = -1
  private maxGap = 0
  invalid = 0
  add(frameId: number, timestamp: number, values: readonly number[]) {
    if (!Number.isFinite(timestamp) || !Number.isSafeInteger(frameId) || !values.length || !values.every(Number.isFinite)) { this.invalid++; return }
    if (frameId === this.lastFrame) return
    if (frameId < this.lastFrame || (this.count && timestamp <= this.last) || (this.count && values.length !== this.mean.length)) { this.invalid++; return }
    if (!this.count) { this.first = timestamp; this.mean = Array(values.length).fill(0); this.m2 = Array(values.length).fill(0) }
    else this.maxGap = Math.max(this.maxGap, timestamp - this.last)
    this.lastFrame = frameId; this.last = timestamp; this.count++
    values.forEach((value, i) => { const delta = value - this.mean[i]; this.mean[i] += delta / this.count; this.m2[i] += delta * (value - this.mean[i]) })
  }
  finish(minSamples: number, minSpan: number): Summary | null {
    if (this.count < minSamples || this.last - this.first < minSpan || this.maxGap > VALIDATION_LIMITS.maxGapMs
      || this.count / (this.count + this.invalid) < VALIDATION_LIMITS.minValidRatio) return null
    return { count: this.count, spanMs: this.last - this.first, mean: Object.freeze([...this.mean]),
      sd: Object.freeze(this.m2.map(value => Math.sqrt(Math.max(0, value / Math.max(1, this.count - 1))))) }
  }
}
export function compareMovement(step: StepId, measurement: Summary, baseline: Summary): TestResult {
  if (measurement.mean.length < 5 || baseline.mean.length < 5
    || ![...measurement.mean, ...baseline.mean, ...measurement.sd].every(Number.isFinite)) return inconclusive('Invalid aggregate measurements.')
  if (measurement.sd.slice(0, 5).some(sd => sd > VALIDATION_LIMITS.headSd)) return inconclusive('Movement did not settle into a sufficiently stable window.')
  const d = measurement.mean.map((n, i) => n - baseline.mean[i])
  const near = Math.abs(d[0]) <= VALIDATION_LIMITS.still && Math.abs(d[1]) <= VALIDATION_LIMITS.still && Math.abs(d[4]) <= VALIDATION_LIMITS.still
  const passes: Partial<Record<StepId, boolean>> = { baseline: near, return: near, stability: near, recovery: true,
    left: d[0] <= -VALIDATION_LIMITS.movement && d[2] <= -VALIDATION_LIMITS.movement,
    right: d[0] >= VALIDATION_LIMITS.movement && d[2] >= VALIDATION_LIMITS.movement,
    up: d[1] <= -VALIDATION_LIMITS.movement && d[3] <= -VALIDATION_LIMITS.movement,
    down: d[1] >= VALIDATION_LIMITS.movement && d[3] >= VALIDATION_LIMITS.movement,
    closer: d[4] >= VALIDATION_LIMITS.scaleMovement, farther: d[4] <= -VALIDATION_LIMITS.scaleMovement }
  if (passes[step] === undefined) return inconclusive('No comparison is defined for this step.')
  return verdict(passes[step]!, passes[step] ? 'Provisional numerical condition met; physical action manually confirmed.' : 'Provisional numerical condition not met despite a valid settled window.')
}
export function compareEyes(step: StepId, current: Summary, baseline: Summary): TestResult {
  if (current.mean.length !== 15 || baseline.mean.length !== 15 || current.sd.length !== 15 || baseline.sd.length !== 15
    || ![...current.mean, ...baseline.mean, ...current.sd, ...baseline.sd].every(Number.isFinite)) return inconclusive('Ten valid eye features and five head features are required.')
  const scaleChange = current.mean[4] - baseline.mean[4]
  const achieved = step === 'eye-closer' ? scaleChange >= .10 : step === 'eye-farther' ? scaleChange <= -.10 : Math.abs(scaleChange) <= .05
  if (!achieved || Math.abs(current.mean[0] - baseline.mean[0]) > .05 || Math.abs(current.mean[1] - baseline.mean[1]) > .05
    || current.sd.slice(0, 5).some(sd => sd > .03)) return inconclusive('Distance-proxy plateau or translation control was not achieved; rotation is only manually controlled.')
  const shifted = current.mean.slice(5).some((n, i) => {
    const threshold = Math.max(i % 5 === 4 ? .05 : .02, 3 * baseline.sd[i + 5])
    return Math.abs(n - baseline.mean[i + 5]) > threshold || current.sd[i + 5] > threshold
  })
  return verdict(!shifted, shifted ? 'Exploratory eye-feature shift or variability exceeded thresholds; distance stability remains unresolved.' : 'No exploratory eye-feature shift or variability exceeded thresholds in this window; this is not gaze accuracy validation.')
}
type Baseline = { identity: string; summary: Summary }
type Snapshot = { state: TrackingState; reference: HeadReference | null; identity: string | null; now: number;
  head: ReturnType<typeof relativeHead>; measurement: ReturnType<typeof measureHead>; eyes: readonly number[] | null }
export class HeadValidationRun {
  index = 0
  completed = false
  results: TestResult[] = GUIDE.map(untested)
  graph: { timestamp: number; values: readonly number[] | null }[] = []
  latest: Snapshot | null = null
  private baseline: Baseline | null = null
  private eyeBaseline: Baseline | null = null
  private captureWindow: { started: number; identity: string; window: MeasurementWindow; lastObserved: string | null } | null = null
  private graphFrame = ''
  private graphIdentity: string | null = null
  private sawOff = false
  private restartFrom: number | null = null
  private resetContext: HeadReference['context'] | null = null
  private absenceFrames = new Set<number>()
  private absenceStart = 0
  get step() { return GUIDE[this.index] }
  get capturing() { return this.captureWindow !== null }
  get remainingMs() { return this.captureWindow && this.latest ? Math.max(0, (this.step[0].startsWith('eye-') ? VALIDATION_LIMITS.eyeMs : VALIDATION_LIMITS.headMs) - (this.latest.now - this.captureWindow.started)) : 0 }
  clear() {
    this.index = 0; this.completed = false; this.results = GUIDE.map(untested); this.graph = []; this.latest = null
    this.baseline = null; this.eyeBaseline = null; this.captureWindow = null; this.graphFrame = ''; this.graphIdentity = null; this.sawOff = false; this.restartFrom = null
    this.absenceFrames.clear(); this.absenceStart = 0
    this.resetContext = null
  }
  observe(state: TrackingState, reference: HeadReference | null, now: number, computed?: FrameFeatures) {
    const observation = state.phase === 'tracking' && state.face === 'present' ? state.observation : null
    const context = state.observation?.context ?? null
    const source = computed?.source
    const reusable = computed && source && observation && context && isFresh(observation, context, now)
      && source.sessionId === context.sessionId && source.frameId === observation.frameId
      && source.timestampMs === observation.timestampMs && source.mediaTimeSeconds === observation.mediaTimeSeconds
      && sameContext(source.context, context) ? computed : null
    const measurement = reusable?.headMeasurement ?? measureHead(observation, context, now), head = relativeHead(measurement, reference)
    const eyes = reusable?.eye ?? extractEyeFeatures(observation, context, now)
    this.latest = { state, reference, identity: referenceIdentity(reference), now, head, measurement,
      eyes: eyes.geometryValid && eyes.eyeOpenForFeatures ? eyes.vector : null }
    if (this.graphIdentity !== this.latest.identity) { this.graph = []; this.graphFrame = ''; this.graphIdentity = this.latest.identity }
    const token = state.observation ? `${state.captureSessionId}/${state.observation.frameId}/${state.observation.timestampMs}` : `unavailable/${state.face}`
    if (token !== this.graphFrame) {
      this.graphFrame = token
      this.graph.push({ timestamp: now, values: head.valid ? head.vector : null })
    }
    // An expired unchanged frame must break the graph rather than display a live value.
    if (!head.valid && this.graph[this.graph.length - 1]?.values) this.graph.push({ timestamp: now, values: null })
    this.graph = this.graph.filter(point => now - point.timestamp <= VALIDATION_LIMITS.graphMs).slice(-VALIDATION_LIMITS.graphPoints)
    if (this.step[0] === 'restart' && state.camera === 'off') this.sawOff = true
    if (this.step[0] === 'loss') {
      const absent = state.phase === 'tracking' && state.face === 'absent' && state.observation
        && context && isFresh(state.observation, context, now) && state.observation.landmarks.length === 0
      if (absent) { if (!this.absenceFrames.size) this.absenceStart = now; if (this.absenceFrames.size < 3) this.absenceFrames.add(state.observation!.frameId) }
      else { this.absenceFrames.clear(); this.absenceStart = 0 }
    }
    const capture = this.captureWindow
    if (!capture) return
    if (this.latest.identity !== capture.identity || state.phase !== 'tracking'
      || !reference || !context || !sameContext(reference.context, context)) {
      this.results[this.index] = inconclusive('Session, reference or capture context changed during measurement.'); this.captureWindow = null; return
    }
    if (capture.lastObserved !== token) {
      capture.lastObserved = token
      const values = head.valid ? [...head.vector, ...(this.step[0].startsWith('eye-') ? this.latest.eyes ?? [] : [])] : null
      if (values && (!this.step[0].startsWith('eye-') || values.length === 15) && state.observation) {
        if (state.observation.timestampMs >= capture.started) capture.window.add(state.observation.frameId, state.observation.timestampMs, values)
      }
      else capture.window.invalid++
    }
    const eye = this.step[0].startsWith('eye-'), duration = eye ? VALIDATION_LIMITS.eyeMs : VALIDATION_LIMITS.headMs
    if (now - capture.started >= duration) {
      const summary = capture.window.finish(eye ? VALIDATION_LIMITS.eyeSamples : VALIDATION_LIMITS.headSamples, duration * .75)
      this.captureWindow = null
      if (!summary || !head.valid || (eye && !this.latest.eyes)) { this.results[this.index] = inconclusive('Insufficient fresh valid frames, excessive gaps, or invalid observations. Retry after settling.'); return }
      this.evaluate(summary, capture.identity)
    }
  }
  capture(confirmed: boolean, now: number) {
    if (this.completed || this.captureWindow) return
    const snapshot = this.latest, id = this.step[0]
    if (!confirmed) { this.results[this.index] = inconclusive('Physical action has not been manually confirmed.'); return }
    if (!snapshot || !Number.isFinite(now) || now - snapshot.now > 250 || now < snapshot.now) { this.results[this.index] = inconclusive('Live observation is unavailable or stale.'); return }
    const { state, identity, reference } = snapshot
    if (id === 'reset') {
      this.results[this.index] = !reference && state.phase === 'tracking' && this.baseline
        && state.captureSessionId === this.restartFrom && snapshot.measurement.valid && this.resetContext
        && snapshot.measurement.context && sameContext(this.resetContext, snapshot.measurement.context)
        ? verdict(true, 'Reference reset observed while tracking; operator confirmed the reset action.') : inconclusive('Reference reset in the expected tracking session was not observed.')
      return
    }
    if (id === 'restart') {
      this.results[this.index] = this.sawOff && state.phase === 'tracking' && state.captureSessionId !== null
        && state.captureSessionId !== this.restartFrom && !reference && snapshot.measurement.valid
        ? verdict(true, 'Camera off/on transition, new session and cleared reference observed; operator confirmed restart.') : inconclusive('Expected camera restart and reference clearing have not been observed.')
      return
    }
    if (!reference || !identity || !snapshot.measurement.valid && id !== 'loss') { this.results[this.index] = inconclusive('A valid current observation and explicitly set reference are required.'); return }
    if (!state.observation || !sameContext(reference.context, state.observation.context)
      || state.captureSessionId !== reference.context.sessionId) {
      this.results[this.index] = inconclusive('Observation and reference are not from the same tracking context.'); return
    }
    if (id === 'reference' || id === 'new-reference' || id === 'restart-reference') {
      this.results[this.index] = id === 'new-reference' && identity === this.baseline?.identity
        ? inconclusive('Reference was not replaced after reset.') : verdict(true, 'Explicit reference available; operator confirmed reference capture.')
      return
    }
    if (id === 'loss') {
      this.results[this.index] = this.baseline?.identity !== identity ? inconclusive('Reference changed before face-loss comparison.')
        : this.absenceFrames.size >= 3 && now - this.absenceStart >= 300
          ? verdict(true, 'Fresh no-face observations detected; operator confirmed leaving the camera view.') : inconclusive('A sustained fresh no-face state has not been observed.')
      return
    }
    const baseline = id.startsWith('eye-') ? this.eyeBaseline : this.baseline
    if (id !== 'baseline' && id !== 'eye-baseline' && baseline?.identity !== identity) { this.results[this.index] = inconclusive('Comparison requires the same session and exact reference as its baseline. Restart guided tests if the context changed.'); return }
    this.results[this.index] = untested()
    this.captureWindow = { started: now, identity, window: new MeasurementWindow(), lastObserved: null }
    this.observe(state, reference, now)
  }
  private evaluate(summary: Summary, identity: string) {
    const id = this.step[0]
    let result: TestResult
    if (id === 'baseline' || id === 'eye-baseline') {
      const near = summary.mean.slice(0, 4).every(n => Math.abs(n) <= .05) && Math.abs(summary.mean[4] - 1) <= .05
      if (summary.sd.slice(0, 5).some(sd => sd > .03)) result = inconclusive('Baseline was not sufficiently stable.')
      else if (id === 'eye-baseline' && summary.sd.slice(5).some((sd, i) => sd > (i % 5 === 4 ? .05 : .02))) result = inconclusive('Eye baseline variability exceeded provisional limits. Settle and retry.')
      else result = verdict(near, near ? 'Reference-position baseline captured under provisional limits.' : 'Baseline was not near the set reference.')
      if (result.status === 'Pass') {
        if (id === 'baseline') this.baseline = { identity, summary }
        else this.eyeBaseline = { identity, summary }
      }
    } else {
      const baseline = id.startsWith('eye-') ? this.eyeBaseline : this.baseline
      result = !baseline || baseline.identity !== identity ? inconclusive('No matching valid baseline.')
        : id.startsWith('eye-') ? compareEyes(id, summary, baseline.summary) : compareMovement(id, summary, baseline.summary)
    }
    this.results[this.index] = { ...result, summary }
  }
  retry() {
    this.captureWindow = null; this.results[this.index] = untested()
    if (this.step[0] === 'baseline') this.baseline = null
    if (this.step[0] === 'eye-baseline') this.eyeBaseline = null
    this.absenceFrames.clear(); this.absenceStart = 0; this.sawOff = false
  }
  next(): boolean {
    if (this.captureWindow || this.results[this.index].status === 'Not Tested' || this.completed) return false
    if (this.index === GUIDE.length - 1) { this.completed = true; return true }
    this.index++; this.absenceFrames.clear(); this.absenceStart = 0; this.sawOff = false
    if (this.step[0] === 'reset' || this.step[0] === 'restart') this.restartFrom = this.latest?.state.captureSessionId ?? null
    if (this.step[0] === 'reset') this.resetContext = this.latest?.measurement.context ?? null
    return true
  }
  report(): string {
    return ['OmniSign SL — developer head movement validation',
      'Operator-confirmed development checks; provisional thresholds, not scientifically validated accuracy.',
      'No raw biometric measurements, images, device IDs or coordinates are included in this report.',
      ...GUIDE.map(([id], i) => `${id}: ${this.results[i].status} — ${this.results[i].reason}`),
      `Thresholds: head ${VALIDATION_LIMITS.headMs} ms / >=${VALIDATION_LIMITS.headSamples} frames; eye ${VALIDATION_LIMITS.eyeMs} ms / >=${VALIDATION_LIMITS.eyeSamples} frames; displacement 0.12, scale 0.10, return 0.05, head SD 0.03.`,
      'Eye baseline SD <=0.02 (verticalRatio <=0.05); mean shifts or current SD >max(0.02,3×baseline SD), verticalRatio >max(0.05,3×baseline SD). Rotation remains manually controlled.',
      'Partial and inconclusive results are retained. No continuous gaze accuracy or compensation claim.'].join('\n')
  }
}
