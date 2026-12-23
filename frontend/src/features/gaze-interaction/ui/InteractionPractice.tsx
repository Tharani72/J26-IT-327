import {selectionFeedback} from '../interaction/selectionFeedback'
import { runtimeMonitor } from '../live/runtimeMonitor'
import { interactionVisualState } from '../interaction/visualState'
import { NAVIGATION_SI as N } from '../localisation/navigationSi'
import { GazeActionButton, GazeScrollControls, GazeAssistanceDialog, NavigationTeacherSettings, useGazePage } from './GazeNavigation'
import { navigationSettings } from '../interaction/navigationPreferences'
import { useEffect, useLayoutEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { interactionHub as hub } from '../interaction/hub'
import type { TaskKind } from '../interaction/policies'
import type { InteractionActivation } from '../interaction/controller'
import { INTERACTION_SI as T } from '../localisation/interactionSi'
import { researchResults } from '../research/results'
import './interaction.css'
export const useInteraction = () => useSyncExternalStore(hub.subscribe, hub.snapshot, hub.snapshot)
export function InteractionButton({ children, onClick, disabled = false, task = 'navigation', role, targetId, className = '', progressRing = true, cancelOnLeave = true, confirmation, navigationDwellMs }: { children: React.ReactNode; onClick: (activation: InteractionActivation) => void; disabled?: boolean; task?: TaskKind; role?: 'confirm' | 'cancel'; targetId?: string; className?: string; progressRing?: boolean; cancelOnLeave?: boolean; confirmation?: 'blink' | 'dwell-only'; navigationDwellMs?: number }) {
  const generated = useId(), id = targetId ?? `interaction-${generated}`, node = useRef<HTMLButtonElement>(null), current = useRef({ onClick, disabled })
  current.current = { onClick, disabled }
  const state = useInteraction(), navigation=useSyncExternalStore(navigationSettings.subscribe,navigationSettings.snapshot,navigationSettings.snapshot),resolvedConfirmation=confirmation??navigation.method
  useLayoutEffect(() => hub.controller.register({ id, task, role, cancelOnLeave, confirmation:resolvedConfirmation, navigationDwellMs,
    boundsContains:p=>{const b=node.current?.getBoundingClientRect();return !!b&&p.x>=b.left&&p.x<b.right&&p.y>=b.top&&p.y<b.bottom},
    developmentSafe:()=>!!node.current?.closest('[data-development-safe]'),
    available: () => { const el = node.current; if (!el?.isConnected || typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || current.current.disabled || el.disabled || el.closest('[hidden],[inert],[aria-hidden="true"]')) return false; const box = el.getBoundingClientRect(), css = getComputedStyle(el); return box.width > 0 && box.height > 0 && css.visibility === 'visible' && css.display !== 'none' && css.opacity !== '0' && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight },
    contains: p => { const b = node.current?.getBoundingClientRect(); const top = document.elementFromPoint(p.x, p.y); return !!b && !!top && !!node.current?.contains(top) && p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom }, action: activation => current.current.onClick(activation),
  }), [id, task, role, cancelOnLeave, resolvedConfirmation, navigationDwellMs])
  const armed=state.pending?.id===id,blinkArmed=armed&&state.pending?.source==='gaze'&&resolvedConfirmation==='blink'
  const progress = armed ? 1 : state.focus === id ? state.progress : 0
  const visual=interactionVisualState(state,id,hub.hasInteractionModel(),task)
  return <button data-interaction-state={visual} ref={node} disabled={disabled} data-interaction-target={id} data-gaze-selectable="true" className={`interaction-target ${className} ${state.focus === id ? 'interaction-focus' : ''}`} onClick={event => { hub.controller.request(id, 'fallback', performance.now(), event.detail === 0 ? 'keyboard' : (event.nativeEvent as PointerEvent).pointerType === 'touch' ? 'touch' : 'mouse'); hub.publish() }}>
    {children}{blinkArmed&&<span className="gaze-blink-instruction" role="status">{N.armed}</span>}{['armed','confirming','selected','unavailable'].includes(visual)&&<span className="gaze-state-icon" aria-hidden="true">{visual==='selected'?'✓':visual==='armed'?'◉':visual==='unavailable'?'!':'…'}</span>}<span className="interaction-dwell" aria-hidden="true" style={{ width: `${progress * 100}%` }}/>
    {progressRing && <svg className="picture-dwell-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" pathLength="1" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="1" strokeDashoffset={1 - progress}/></svg>}
  </button>
}
/** Explicit pointer/keyboard confirmation for a pointer-initiated multi-step action. */
export function ManualConfirmation({confirmLabel,cancelLabel}:{confirmLabel:string;cancelLabel:string}){return <><button onClick={event=>{hub.controller.confirm('fallback',performance.now(),'explicit',event.detail===0?'keyboard':(event.nativeEvent as PointerEvent).pointerType==='touch'?'touch':'mouse');hub.publish()}}>{confirmLabel}</button><button onClick={()=>{hub.controller.cancel('manual-confirmation-cancelled');hub.controller.activity.cancel();hub.publish()}}>{cancelLabel}</button></>}
export function InteractionPointer() {
  const state = useInteraction(), navigation=useSyncExternalStore(navigationSettings.subscribe,navigationSettings.snapshot,navigationSettings.snapshot)
  const cursor=hub.cursorSnapshot(), point=cursor.point
  useEffect(()=>{runtimeMonitor.expected=navigation.pointerVisible&&!!point;if(runtimeMonitor.expected)runtimeMonitor.beat('cursorRender',cursor.atMs??performance.now());return()=>{runtimeMonitor.expected=false}},[state,point,cursor.atMs,navigation.pointerVisible])
  return navigation.pointerVisible && point ? <span aria-hidden="true" className="interaction-pointer" style={{ left: point.x, top: point.y }}/> : null
}
const symbols = { circle: '●', square: '■', triangle: '▲' } as const
export function InteractionPractice({ onClose, onCalibrate, calibratedSurface = false }: { onClose: () => void; onCalibrate?: () => void; calibratedSurface?: boolean }) {
  useGazePage('hands-free-practice')
  const state = useInteraction(), [activity, setActivity] = useState<'selection' | 'matching' | 'drag-drop'>('selection'), [feedback, setFeedback] = useState(''), [help, setHelp] = useState(false),autoHelp=useRef(false)
  useEffect(() => { let disposed = false, started = false; queueMicrotask(() => { if (!disposed) { hub.begin(undefined, 'handsFreePractice', true); started = true } }); const end = () => { if (started) hub.save('interrupted') }; addEventListener('pagehide', end); return () => { disposed = true; removeEventListener('pagehide', end); if (started) hub.end('interrupted') } }, [])
  useEffect(()=>{if(state.phase==='assistance'&&!help&&!hub.headRecoveryActive()){autoHelp.current=true;setHelp(true)}else if(help&&autoHelp.current&&state.reliability.eligible&&!['recovering','assistance','suspended'].includes(state.phase)){autoHelp.current=false;setHelp(false)}},[state.phase,state.reliability.reason,state.reliability.eligible,help])
  const change = (next: typeof activity) => { hub.controller.transitionPage(); hub.controller.setActivity(next); setActivity(next); setFeedback(''); hub.publish() }
  const compatibleModel = hub.hasInteractionModel(),pendingBlink=!!state.pending&&state.pending.source==='gaze'&&(hub.controller.targets.get(state.pending.id)?.confirmation??state.preferences.confirmation)==='blink'
  const exit = () => { hub.end('completed'); onClose() }
  const act = (fn: () => void) => { fn(); hub.save(); hub.publish() }
  return <section className="interaction-practice" data-development-safe="practice" lang="si" aria-label={T.title}>
    <h1>{T.title}</h1><nav aria-label={T.title}>{(['selection', 'matching', 'drag-drop'] as const).map(kind => <GazeActionButton key={kind} onClick={() => change(kind)}>{kind === 'selection' ? T.selection : kind === 'matching' ? T.matching : T.place}</GazeActionButton>)}</nav>
    <p role="status" className="interaction-instruction">{state.pending ? pendingBlink?selectionFeedback(state):T.confirmInstruction : activity === 'selection' ? T.instruction : state.activity.picked ? T.destination : T.pickup}</p>
    <p role="status">{state.phase==='awaiting-reentry'?N.reentry:(!calibratedSurface && !compatibleModel) || state.reliability.state === 'unavailable' ? T.gazeUnavailable : state.phase === 'assistance' ? T.assistance : state.phase === 'suspended' || state.phase === 'recovering' ? T.recovery : state.reliability.eligible ? T.ready : T.waiting}</p>
    {!compatibleModel && onCalibrate && <div className="interaction-calibration-entry"><p>{T.calibrationHint}</p><GazeActionButton onClick={onCalibrate}>{T.prepareGaze}</GazeActionButton></div>}
    {state.phase === 'assistance' && <GazeActionButton role="cancel" onClick={() => { hub.controller.resumeAssistance(); hub.publish() }}>{T.retry}</GazeActionButton>}
    {navigationSettings.snapshot().method === 'blink' && !state.blink.ready && <><button onClick={() => { hub.controller.blink.calibrate(performance.now()); hub.publish() }}>{T.blinkSetup}</button><p>{state.blink.state === 'calibration-failed' ? T.blinkFailed : T.blinkWaiting}</p></>}
    <div className="interaction-shapes">{(Object.keys(symbols) as (keyof typeof symbols)[]).map(shape => <InteractionButton key={shape} targetId={`practice-source-${shape}`} task={activity === 'selection' ? 'single-answer' : activity} disabled={activity !== 'selection' && (state.activity.picked !== null || state.activity.completed.includes(shape))} onClick={() => act(() => { if (activity === 'selection') setFeedback(T.success); else { hub.controller.activity.pickup(shape); setFeedback('') } })}><span aria-hidden="true" className="practice-symbol">{symbols[shape]}</span>{T[shape]}</InteractionButton>)}</div>
    {activity !== 'selection' && <div className="interaction-shapes">{(Object.keys(symbols) as (keyof typeof symbols)[]).map(shape => <InteractionButton key={shape} targetId={`practice-destination-${shape}`} task={activity} disabled={!state.activity.picked} onClick={() => act(() => setFeedback(hub.controller.activity.drop(`${shape}-home`) === 'correct' ? T.success : T.retry))}><span aria-hidden="true" className="practice-symbol outline">{symbols[shape]}</span>{T[shape]} — {T.home}</InteractionButton>)}</div>}
    {state.pending && !pendingBlink && <div className="interaction-confirmation" role="group" aria-label={T.confirmInstruction}>{state.pending.source==='fallback'?<ManualConfirmation confirmLabel={T.confirm} cancelLabel={T.cancel}/>:<><InteractionButton targetId="practice-confirm" role="confirm" onClick={() => {}}>{T.confirm}</InteractionButton><InteractionButton targetId="practice-cancel" role="cancel" onClick={() => {}}>{T.cancel}</InteractionButton></>}<p>{N.explicitConfirm}</p></div>}
    <p aria-live="polite">{feedback}</p>
    <footer><GazeActionButton role="cancel" onClick={() => { setFeedback(''); hub.controller.activity.cancel() }}>{T.cancel}</GazeActionButton><GazeActionButton role="cancel" onClick={() => { autoHelp.current=false;hub.controller.pause(); setHelp(true); hub.publish() }}>{T.assistance}</GazeActionButton><GazeActionButton role="cancel" onClick={exit}>{T.close}</GazeActionButton></footer>
    {help && <GazeAssistanceDialog onHome={exit} resumeLabel={N.resume} onResume={() => { autoHelp.current=false;hub.controller.resumeAssistance(); hub.publish(); setHelp(false) }}/>}
    <GazeScrollControls selector=".interaction-practice"/><InteractionPointer/>
  </section>
}
export function InteractionTeacherPanel({ technical = false }: { technical?: boolean }) {
  const navigation=useSyncExternalStore(navigationSettings.subscribe,navigationSettings.snapshot,navigationSettings.snapshot),state = useInteraction(), sessions = useSyncExternalStore(researchResults.subscribe, researchResults.snapshot, researchResults.snapshot)
  const results = sessions.flatMap(s => s.reports.filter(r => r.kind === 'interaction').map(r => ({ session: s.sessionId, report: r.data })))
  const configure = (settings: Parameters<typeof hub.controller.configure>[0]) => { if(settings.confirmation)navigationSettings.update({method:settings.confirmation});hub.controller.configure(settings); hub.publish() }
  return <section className="app-card interaction-teacher" lang="si" aria-label={T.settings}><h2>{T.settings}</h2><p>{T.teacherHelp}</p><p role="status">{state.reliability.eligible ? T.ready : T.gazeUnavailable}</p>
    <label>{T.dwell} (ms)<input type="number" min="700" max="2000" step="100" value={state.preferences.dwellMs} onChange={e => configure({ dwellMs: Number(e.target.value) })}/></label>
    <NavigationTeacherSettings/>
    {technical && <><label>{T.cooldown} (ms)<input type="number" min="700" max="2500" step="100" value={state.preferences.cooldownMs} onChange={e => configure({ cooldownMs: Number(e.target.value) })}/></label>
    <label>{T.speed}<input type="number" min="0.8" max="1.25" step="0.05" value={state.preferences.speed} onChange={e => configure({ speed: Number(e.target.value) })}/></label>
    </>}<label>{T.confirmation}<select aria-label={T.confirmation} value={navigation.method} onChange={e => configure({ confirmation: e.target.value as 'blink' | 'dwell-only' })}><option value="dwell-only">{T.dwellOnly}</option><option value="blink">{T.blink}</option></select></label>
    {technical && <label><input type="checkbox" checked={state.preferences.adaptation} onChange={e => configure({ adaptation: e.target.checked })}/>{T.adaptation}</label>}
    <button onClick={() => { hub.controller.blink.calibrate(performance.now()); hub.publish() }}>{T.blinkSetup}</button><p role="status">{state.blink.ready ? T.blinkReady : state.blink.state === 'calibration-failed' ? T.blinkFailed : T.blinkWaiting}</p>
    <button onClick={() => { hub.controller.accidentalIndicator(); hub.publish() }}>{T.accidental}</button><button onClick={() => { hub.controller.resetPreferences(); hub.publish() }}>{T.reset}</button>
    <h3>{T.results}</h3>{!results.length ? <p>{T.noResults}</p> : results.map((row, i) => { const report = row.report as unknown as ReturnType<typeof hub.controller.report>; return <details key={`${row.session}-${i}`}><summary>{row.session}</summary><dl><dt>{T.completed}</dt><dd>{report.counts.completed}</dd><dt>{T.uncertain}</dt><dd>{report.counts.uncertain}</dd><dt>{T.losses}</dt><dd>{report.counts.trackingLosses}</dd><dt>{T.fallback}</dt><dd>{report.counts.fallback}</dd></dl>{technical && <pre>{JSON.stringify(report, null, 2)}</pre>}</details> })}
    <p>{T.privacy}</p><p>{T.experimental}</p>{technical && <pre lang="en">{JSON.stringify({ context: hub.diagnostics(), phase: state.phase, reliability: state.reliability, blink: state.blink, metrics: hub.controller.report('incomplete') }, null, 2)}</pre>}
  </section>
}
