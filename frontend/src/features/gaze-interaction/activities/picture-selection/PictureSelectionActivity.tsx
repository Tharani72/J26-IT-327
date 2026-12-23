import { selectionFeedback } from '../../interaction/selectionFeedback'
import { runtimeMonitor } from '../../live/runtimeMonitor'
import { GazeActionButton, GazeScrollControls, GazeNavigationCard, GazeConfirmationDialog, GazeAssistanceDialog, useGazePage } from '../../ui/GazeNavigation'
import { NAVIGATION_SI as N } from '../../localisation/navigationSi'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { InteractionButton, InteractionPointer, ManualConfirmation, useInteraction } from '../../ui/InteractionPractice'
import { interactionHub as hub } from '../../interaction/hub'
import { TASK_POLICIES, type TaskKind } from '../../interaction/policies'
import type { InteractionActivation } from '../../interaction/controller'
import { researchResults } from '../../research/results'
import { FullscreenSession } from '../../browser/fullscreenSession'
import { PictureArt } from './PictureArt'
import { PictureSelectionSession, type PictureId, type PictureSettings } from './session'
import { pictureSettings } from './settings'
import { PICTURE_SI as T } from './si'
import './pictures.css'
import { PictureAccuracyPanel } from './PictureAccuracyPanel'

export interface PictureChoiceContent<TId extends string = string> { id: TId; label: string; illustration: ReactNode }
export function PictureChoiceCard({ choice, targetId, disabled, selected, feedback, onSelect, task = 'single-answer', cancelOnLeave = true, confirmation }: { choice: PictureChoiceContent; targetId: string; disabled: boolean; selected: boolean; feedback: string | null; onSelect: (activation: InteractionActivation) => void; task?: TaskKind; cancelOnLeave?: boolean; confirmation?: 'blink' | 'dwell-only' }) {
  const state = useInteraction(), armed = state.pending?.id === targetId, confirming = armed && (['closing','closed-candidate','reopening-transition','awaiting-tracking-recovery','reopening'].includes(state.blink.state) || !!state.confirmationRecovery)
  const visual = selected ? 'confirmed' : confirming ? 'confirming' : armed ? 'armed' : state.focus === targetId ? 'focused' : hub.hasInteractionModel() && (!state.reliability.eligible||state.reliability.state==='limited'&&!TASK_POLICIES[task].limitedAllowed) ? 'unavailable' : 'idle'
  return <div data-picture-choice={choice.id} data-picture-state={visual}><InteractionButton targetId={targetId} task={task} disabled={disabled} cancelOnLeave={cancelOnLeave} confirmation={confirmation} progressRing
    className={`picture-card picture-state-${visual} ${selected ? `picture-${feedback ?? 'selected'}` : ''}`} onClick={onSelect}>{choice.illustration}<span>{choice.label}</span></InteractionButton></div>
}
export function PictureChoiceGrid<TId extends string>({ questionId, choices, operationId, disabled, selected, feedback, onSelect, task = 'single-answer', cancelOnLeave = true, confirmation }: { questionId: string; choices: readonly PictureChoiceContent<TId>[]; operationId: string; disabled: boolean; selected: TId | null; feedback: string | null; onSelect: (picture: TId, activation: InteractionActivation) => void; task?: TaskKind; cancelOnLeave?: boolean; confirmation?: 'blink' | 'dwell-only' }) {
  return <div className="picture-grid" data-choices={choices.length} role="group" aria-label={T.title}>{choices.map(choice => <PictureChoiceCard key={`${questionId}-${choice.id}`} choice={choice} targetId={`picture-${operationId}-${questionId}-${choice.id}`} task={task} cancelOnLeave={cancelOnLeave} confirmation={confirmation} disabled={disabled} selected={selected === choice.id && feedback !== null} feedback={feedback} onSelect={activation => onSelect(choice.id, activation)}/>)}</div>
}
/** Stimulus slot can later contain authorized sign videos, letters or other content;
 * it never implements a second interaction controller or supplies sign data. */
export function QuestionPresentation({ stimulus, position, total, instruction = T.find }: { stimulus: ReactNode; position: number; total: number; instruction?: string }) {
  return <header className="picture-question"><div><h1>{instruction}</h1>{total > 0 && <progress aria-label={T.title} value={position} max={total}/>} </div><div className="picture-stimulus">{stimulus}</div></header>
}
export function GazeSelectionFeedback({ message }: { message: string }) { return <p className="picture-feedback" role="status" aria-live="polite">{message}</p> }

/** Transient developer display only. Never pass this object to persistence. */
export function PictureInteractionDiagnostics() {
  const state = useInteraction(), [copyMessage,setCopyMessage]=useState('')
  return <details className="picture-research" lang="en" open><summary>Researcher: Look-and-Blink diagnostics (estimated gaze, not verified intention)</summary><pre>{JSON.stringify({ eligibility:hub.selectionReport(), rawCss: hub.trace?.raw ?? null, actionableCss:state.diagnostics.actionableCss, interactionState:state.phase, dwellProgress:state.progress, nextActivation:state.diagnostics, selectionLifecycle:hub.controller.report('incomplete').selectionLifecycle, sourceReasons: hub.trace?.reasons ?? [], rawHitTargets: hub.controller.inspectHits(hub.trace?.raw ?? null), stabilizedHitTargets: hub.controller.inspectHits(state.point), stabilizedCss: hub.cursorSnapshot().point, actionFilteredCss:state.point, runtime:runtimeMonitor.summary(), focusedTarget: state.focus, armedTarget: state.pending?.id ?? null, blink: state.blink, recovery: state.confirmationRecovery, outcome: state.lastActivation, reliability: state.reliability, counters: hub.controller.report('incomplete').counts }, null, 2)}</pre><button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify({...hub.controller.report('incomplete'),phase:state.phase,nextActivationReason:state.diagnostics.reason,cooldownRemainingMs:state.diagnostics.cooldownRemainingMs},null,2));setCopyMessage('Summary copied; no gaze coordinates or biometric vectors.')}catch{setCopyMessage('Copy failed. Export the existing session summary from Research Results.')}}}>Copy interaction summary</button><button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(runtimeMonitor.summary(),null,2));setCopyMessage('Runtime failure summary copied; no coordinates.')}catch{setCopyMessage('Clipboard unavailable. Automatic cursor-runtime summaries remain in Research Results.')}}}>Copy Runtime Failure Summary</button><p role="status">{copyMessage}</p></details>
}

export function PictureSelectionActivity({ onClose, onCalibrate, onFullscreen, researcher = false, mode, onActivityMenu, onRestart }: { onClose: () => void; onCalibrate?: () => void; onFullscreen?: () => Promise<void>; researcher?: boolean; mode?:PictureSettings['mode']; onActivityMenu?:()=>void; onRestart?:()=>void }) {
  const [run] = useState(() => new PictureSelectionSession(Object.freeze({ ...pictureSettings.snapshot(), ...(mode ? {mode}: {}) }), crypto.getRandomValues(new Uint32Array(1))[0], performance.now()))
  const developmentSession=useRef(hub.isDevelopmentTesting())
  const [id] = useState(() => crypto.randomUUID()), parent = useRef<string>(''), started = useRef(false), lastSave = useRef(-Infinity)
  const [pendingNavigation,setPendingNavigation]=useState<(()=>void)|null>(null)
  useGazePage(`pictures-${id}`)
  const [revision, setRevision] = useState(0), [paused, setPaused] = useState(false),automaticPause=useRef(false)
  const [evaluating, setEvaluating] = useState(false)
  const interaction = useInteraction(), previousUncertain = useRef({ uncertain: 0, cancelled: 0 })
  const refresh = () => setRevision(v => v + 1)
  const collectUncertainty = () => { const counts = hub.controller.report('incomplete').counts; const delta = Math.max(counts.uncertain - previousUncertain.current.uncertain, counts.cancelled - previousUncertain.current.cancelled, 0); run.uncertainty(delta); previousUncertain.current = { uncertain: counts.uncertain, cancelled: counts.cancelled } }
  const save = () => { if (!started.current) return; collectUncertainty(); const method = researchResults.snapshot().find(s => s.sessionId === parent.current)?.method ?? 'pictureSelection'; researchResults.checkpoint(parent.current, method, 'picture-selection', id, {...run.summary(hub.controller.report('incomplete')),developmentTesting:developmentSession.current,accuracyValidated:!developmentSession.current&&hub.hasCompatibleModel()}) }
  useEffect(() => {
    let disposed = false
    queueMicrotask(() => { if (!disposed) { parent.current = hub.currentCalibrationSessionId() ?? `pictures-${id}`; hub.begin(parent.current, 'pictureSelection', true); started.current = true; save() } })
    const leaving = () => { if (started.current) { run.stop('interrupted'); save(); hub.save('interrupted') } }
    addEventListener('pagehide', leaving)
    return () => { disposed = true; removeEventListener('pagehide', leaving); if (started.current) { run.stop('interrupted'); save(); hub.end(run.phase === 'completed' ? 'completed' : run.phase === 'cancelled' ? 'cancelled' : 'interrupted'); started.current = false } }
  }, [])
  useEffect(() => {
    if (!started.current) return
    collectUncertainty()
    if (performance.now() - lastSave.current >= 1000) { save(); lastSave.current = performance.now() }
  }, [interaction])
  useEffect(() => {
    if (run.phase !== 'feedback' || paused || pendingNavigation) return
    const questionId = run.question.id
    const timer = setTimeout(() => { if (run.advance(questionId, performance.now())) { if(run.settings.mode==='free')hub.controller.cancel();else hub.controller.transitionPage(); hub.publish(); save(); refresh() } }, 900)
    return () => clearTimeout(timer)
  }, [run, revision, paused, pendingNavigation])
  const select = (picture: PictureId, activation: InteractionActivation) => {
    if (evaluating || paused || !run.select(run.question.id, picture, activation)) return
    save(); refresh()
  }
  const requestNavigation=(action:()=>void)=>{if(run.settings.mode!=='free'&&run.phase!=='completed'){hub.controller.cancel();hub.publish();setPendingNavigation(()=>action)}else action()}
  const close = () => { run.finishFree(); run.stop('cancelled'); save(); onClose() }
  const resume = () => { automaticPause.current=false;hub.controller.resumeAssistance(); hub.publish(); setPaused(false) }
  useEffect(() => { if (started.current && run.settings.confirmation === 'blink' && hub.hasInteractionModel() && interaction.blink.state === 'not-calibrated') { hub.controller.blink.calibrate(performance.now()); hub.publish() } }, [interaction, run])
  useEffect(()=>{if(interaction.phase==='assistance'&&!paused&&!pendingNavigation&&!hub.headRecoveryActive()){automaticPause.current=true;setPaused(true)}else if(paused&&automaticPause.current&&!pendingNavigation&&interaction.reliability.eligible&&!['recovering','assistance','suspended'].includes(interaction.phase)){automaticPause.current=false;setPaused(false)}},[interaction.phase,interaction.reliability.reason,interaction.reliability.eligible,paused,pendingNavigation])
  const picturePending = interaction.pending?.id.startsWith(`picture-${id}-`) === true
  const confirming = picturePending && (['closing','closed-candidate','reopening-transition','awaiting-tracking-recovery','reopening'].includes(interaction.blink.state) || !!interaction.confirmationRecovery)
  const summary = run.summary(hub.controller.report('incomplete')), completed = run.phase === 'completed'
  const exposeFeedback = run.settings.mode === 'practice' || run.settings.feedback
  const feedback = run.phase === 'feedback' ? run.settings.mode === 'free' ? T.selected : exposeFeedback ? run.feedback === 'correct' ? T.correct : run.settings.mode === 'practice' ? T.retry : T.recorded : T.recorded : ''
  return <section className="picture-activity" data-development-safe="picture" lang="si" aria-label={T.title} data-picture-evaluating={evaluating} data-picture-phase={run.phase} data-picture-question={run.question.id} data-picture-mode={run.settings.mode}>
    {completed ? <><h1>{T.finished}</h1><p>{T.title}</p></> : <QuestionPresentation instruction={run.settings.mode === 'free' ? T.look : T.find} stimulus={run.settings.mode === 'free' ? <div className="picture-free-selection">{run.selected ? <><PictureArt picture={run.selected}/><span>{T.selected}</span></> : <span className="picture-preview-placeholder" aria-hidden="true"/>}</div> : <PictureArt picture={run.question.stimulus}/>} position={run.index} total={run.settings.mode === 'free' ? 0 : run.questions.length}/>}
    <GazeSelectionFeedback message={completed ? T.correct : paused ? T.pause : interaction.phase==='awaiting-reentry'?N.reentry : interaction.phase === 'assistance' ? T.help : confirming ? T.confirming : picturePending ? N.armed : hub.hasInteractionModel() && !interaction.reliability.eligible ? selectionFeedback(interaction) : feedback || (hub.hasInteractionModel() ? run.settings.confirmation === 'blink' ? interaction.blink.ready ? T.look : interaction.blink.state === 'calibration-failed' ? T.eyesFailed : T.eyes : T.gaze : T.fallback)}/>
    {!hub.hasInteractionModel() && onCalibrate && !completed && <GazeActionButton className="picture-calibrate" onClick={onCalibrate}>{T.calibrate}</GazeActionButton>}
    {onFullscreen && <GazeActionButton className="picture-fullscreen" onClick={() => void onFullscreen()}>{T.fullscreen}</GazeActionButton>}
    {!completed && <PictureChoiceGrid questionId={run.question.id} choices={run.question.choices.map(picture => ({ id: picture, label: T[picture], illustration: <PictureArt picture={picture} decorative/> }))} operationId={id} confirmation={run.settings.confirmation} disabled={paused || run.phase !== 'ready'} selected={run.selected} feedback={run.settings.mode === 'free' || exposeFeedback ? run.feedback : null} onSelect={select}/>}
    {interaction.pending?.id.startsWith(`picture-${id}-`) && (interaction.pending.source==='fallback'||run.settings.confirmation!=='blink') && <div className="picture-confirm" role="group" aria-label={T.confirm}>{interaction.pending.source==='fallback'?<ManualConfirmation confirmLabel={T.confirm} cancelLabel={T.cancel}/>:<><InteractionButton role="confirm" onClick={() => {}}>{T.confirm}</InteractionButton><InteractionButton role="cancel" onClick={() => {}}>{T.cancel}</InteractionButton></>}<p>{N.explicitConfirm}</p></div>}
    {run.settings.confirmation === 'blink' && hub.hasInteractionModel() && interaction.blink.state === 'calibration-failed' && !completed && <button onClick={() => { hub.controller.blink.calibrate(performance.now()); hub.publish() }}>{T.eyes}</button>}
    <footer className="picture-controls">
      {!completed && !paused && <GazeActionButton role="cancel" onClick={() => { if (paused) resume(); else { automaticPause.current=false;hub.controller.pause(); hub.publish(); setPaused(true) } }}>{paused ? T.resume : T.pause}</GazeActionButton>}
      {!completed && <GazeActionButton role="cancel" onClick={() => { automaticPause.current=false;hub.controller.pause(); hub.publish(); setPaused(true) }}>{T.help}</GazeActionButton>}
      {interaction.phase === 'assistance' && !paused && <GazeActionButton role="cancel" onClick={resume}>{T.resume}</GazeActionButton>}
      <GazeActionButton role="cancel" onClick={()=>requestNavigation(close)}>{T.exit}</GazeActionButton>{onActivityMenu&&<GazeActionButton targetId="picture-activities" onClick={()=>requestNavigation(()=>{run.finishFree();run.stop('cancelled');save();onActivityMenu()})}>{N.activities}</GazeActionButton>}{completed&&onRestart&&<GazeActionButton onClick={onRestart}>{T.again}</GazeActionButton>}
    </footer>
    {paused && !pendingNavigation && <><p className="picture-assistance" role="status">{T.helpText}</p><GazeAssistanceDialog onHome={()=>requestNavigation(close)} resumeLabel={T.resume} onResume={resume}/></>}{pendingNavigation&&<GazeConfirmationDialog title={N.leaveQuestion} message={N.leaveNote} confirmLabel={N.yesLeave} onCancel={()=>setPendingNavigation(null)} onConfirm={()=>{const action=pendingNavigation;setPendingNavigation(null);action()}}/>}
    {completed && <p role="status">{summary.completedQuestions} / {summary.totalQuestions}</p>}
    {researcher && <><PictureInteractionDiagnostics/><PictureAccuracyPanel onActive={setEvaluating}/></>}
    <GazeScrollControls selector=".interaction-fullscreen,.picture-surface"/><InteractionPointer/>
  </section>
}

export function PictureActivityJourney(props:Parameters<typeof PictureSelectionActivity>[0]&{developmentTesting?:boolean}) {
 const [mode,setMode]=useState<PictureSettings['mode']>(props.developmentTesting?'practice':pictureSettings.snapshot().mode),[menu,setMenu]=useState(false),[attempt,setAttempt]=useState(0)
 return menu?<PictureActivityMenu onClose={props.onClose} onChoose={next=>{setMode(next);setAttempt(n=>n+1);setMenu(false)}}/>:<PictureSelectionActivity {...props} key={`${mode}-${attempt}`} mode={mode} onActivityMenu={props.developmentTesting?undefined:()=>setMenu(true)} onRestart={()=>setAttempt(n=>n+1)}/>
}
function PictureActivityMenu({onClose,onChoose}:{onClose:()=>void;onChoose:(mode:PictureSettings['mode'])=>void}) {
 const [help,setHelp]=useState(false);useGazePage('picture-activity-menu')
 return <section className="gaze-activity-menu" lang="si" aria-label={N.activities}><h1>{N.choose}</h1><div className="gaze-navigation-grid"><GazeNavigationCard targetId="picture-mode-free" icon="▧" onClick={()=>onChoose('free')}>{N.free}</GazeNavigationCard><GazeNavigationCard targetId="picture-mode-practice" icon="◉" onClick={()=>onChoose('practice')}>{N.learn}</GazeNavigationCard><GazeNavigationCard targetId="picture-mode-assessment" icon="✓" onClick={()=>onChoose('assessment')}>{N.assessment}</GazeNavigationCard><GazeNavigationCard targetId="picture-menu-home" icon="⌂" onClick={onClose}>{N.home}</GazeNavigationCard></div><footer><GazeActionButton role="cancel" onClick={()=>setHelp(true)}>{N.assistance}</GazeActionButton></footer>{help&&<GazeAssistanceDialog onResume={()=>setHelp(false)} onHome={onClose}/>}<GazeScrollControls selector=".interaction-fullscreen,.picture-surface"/><InteractionPointer/></section>
}

/** Manual fallback surface. Compatible gaze activities use the existing adventure surface instead. */
export function PictureSelectionSurface({ onClose, onCalibrate, researcher = false }: { onClose: () => void; onCalibrate: () => void; researcher?: boolean }) {
  const node = useRef<HTMLDivElement>(null), owner = useRef<FullscreenSession | null>(null), [message, setMessage] = useState('')
  useEffect(() => {
    const el = node.current!, previous = document.activeElement, overflow = document.body.style.overflow
    const peers = [...document.body.children].filter((p): p is HTMLElement => p instanceof HTMLElement && p !== el).map(p => ({ p, inert: p.inert }))
    peers.forEach(({ p }) => { p.inert = true }); document.body.style.overflow = 'hidden'; el.focus(); owner.current = new FullscreenSession(el)
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) { event.preventDefault(); onClose() }
      if (event.key === 'Tab') { const controls = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select')].filter(c => c.getClientRects().length); const first = controls[0], last = controls[controls.length - 1]; if (event.shiftKey && (document.activeElement === first || document.activeElement === el)) { event.preventDefault(); last?.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() } }
    }
    el.addEventListener('keydown', keyboard)
    return () => { el.removeEventListener('keydown', keyboard); owner.current?.dispose(); peers.forEach(({ p, inert }) => { p.inert = inert }); document.body.style.overflow = overflow; if (previous instanceof HTMLElement) previous.focus() }
  }, [])
  return createPortal(<div className="picture-surface" ref={node} tabIndex={-1} role="dialog" aria-modal="true" aria-label={T.title}>
    {message && <p role="alert" lang="si">{message}</p>}
    <PictureActivityJourney researcher={researcher} onClose={onClose} onCalibrate={onCalibrate} onFullscreen={async () => { const reason = await owner.current?.enter(); setMessage(reason ? T.fullscreenFailed : '') }}/>
  </div>, document.body)
}

export function PictureTeacherPanel({ settings = false }: { settings?: boolean }) {
  const config = useSyncExternalStore(pictureSettings.subscribe, pictureSettings.snapshot, pictureSettings.snapshot)
  const sessions = useSyncExternalStore(researchResults.subscribe, researchResults.snapshot, researchResults.snapshot)
  const reports = sessions.flatMap(s => s.reports.filter(r => r.kind === 'picture-selection' && (r.data as {developmentTesting?:boolean}|null)?.developmentTesting!==true).map(r => ({ id: r.id, data: r.data as unknown as ReturnType<PictureSelectionSession['summary']> })))
  return <section className="app-card picture-teacher" lang="si" aria-label={settings ? T.setup : T.results}><h2>{settings ? T.setup : T.results}</h2>
    {settings && <><label>{T.count}<select aria-label={T.count} value={config.choices} onChange={e => pictureSettings.update({ choices: Number(e.target.value) as 2 | 3 | 4 })}><option value="2">{T.easy}</option><option value="3">{T.intermediate}</option><option value="4">{T.advanced}</option></select></label>
      <label>{T.mode}<select aria-label={T.mode} value={config.mode} onChange={e => pictureSettings.update({ mode: e.target.value as 'free' | 'practice' | 'assessment' })}><option value="free">{T.free}</option><option value="practice">{T.practice}</option><option value="assessment">{T.assessment}</option></select></label>
      <label>{T.confirmation}<select aria-label={T.confirmation} value={config.confirmation} onChange={e => pictureSettings.update({ confirmation: e.target.value as 'blink' | 'dwell-only' })}><option value="blink">{T.lookBlink}</option><option value="dwell-only">{T.dwellOnly}</option></select></label>
      <label><input type="checkbox" checked={config.feedback} onChange={e => pictureSettings.update({ feedback: e.target.checked })}/>{T.feedback}</label><p>{T.settingsHint}</p></>}
    {!reports.length ? <p>{T.noResults}</p> : reports.map(({ id, data }) => <details key={id}><summary>{data.mode === 'free' ? T.free : data.mode === 'practice' ? T.practice : T.assessment} — {data.mode === 'free' ? data.freeSelections ?? 0 : `${data.questionsAttempted} / ${data.totalQuestions}`}</summary><dl><dt>{T.freeCount}</dt><dd>{data.freeSelections ?? 0}</dd>{data.mode !== 'free' && <><dt>{T.attempted}</dt><dd>{data.questionsAttempted}</dd><dt>{T.right}</dt><dd>{data.confirmedCorrect}</dd><dt>{T.wrong}</dt><dd>{data.confirmedIncorrect}</dd></>}<dt>{T.uncertain}</dt><dd>{data.uncertainResponses}</dd><dt>{T.retries}</dt><dd>{data.retryCount}</dd><dt>{T.selectionTime} (ms)</dt><dd>{data.meanSelectionTimeMs?.toFixed(0) ?? "?"}</dd><dt>{T.dwellTime} (ms)</dt><dd>{data.meanDwellCompletionMs?.toFixed(0) ?? "?"}</dd><dt>{T.interruptions}</dt><dd>{data.trackingInterruptions}</dd><dt>{T.recoveries}</dt><dd>{data.recoveryEvents}</dd></dl><p>{T.inputs}: {T.gazeInput} {data.inputMethods.gaze}, {T.mouseInput} {data.inputMethods.mouse}, {T.touchInput} {data.inputMethods.touch}, {T.keyboardInput} {data.inputMethods.keyboard}</p></details>)}
    <p>{T.privacy}</p>
  </section>
}
