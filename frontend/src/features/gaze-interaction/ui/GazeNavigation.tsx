import { selectionFeedback } from '../interaction/selectionFeedback'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { InteractionButton, InteractionPointer, useInteraction } from './InteractionPractice'
import { interactionHub as hub } from '../interaction/hub'
import { navigationSettings } from '../interaction/navigationPreferences'
import { INTERACTION_SI as I } from '../localisation/interactionSi'
import { NAVIGATION_SI as N } from '../localisation/navigationSi'
import './gazeNavigation.css'
export const useNavigationPreferences=()=>useSyncExternalStore(navigationSettings.subscribe,navigationSettings.snapshot,navigationSettings.snapshot)
export function useGazePage(key:string) {
 const state=useInteraction(), prefs=useNavigationPreferences()
 useLayoutEffect(()=>{hub.controller.transitionPage();hub.publish();return()=>{hub.controller.transitionPage()}},[key])
 useEffect(()=>{if(hub.controller.preferences.confirmation!==prefs.method){hub.controller.configure({confirmation:prefs.method});hub.publish()}},[prefs.method,state.preferences.confirmation])
 useEffect(()=>{if(prefs.method==='blink'&&hub.hasInteractionModel()&&state.reliability.eligible&&hub.snapshot().blink.state==='not-calibrated'){hub.controller.blink.calibrate(performance.now());hub.publish()}},[prefs.method,state.blink.state,state.reliability.eligible])
}
export function GazeActionButton(props:Parameters<typeof InteractionButton>[0]) {
 const prefs=useNavigationPreferences()
 return <InteractionButton {...props} task={props.task??'navigation'} cancelOnLeave={props.cancelOnLeave??true} confirmation={props.confirmation??prefs.method} navigationDwellMs={prefs.dwellMs??undefined} progressRing className={`gaze-action gaze-size-${prefs.size} ${props.className??''}`}/>
}
export function GazeNavigationCard({icon,children,...props}:Parameters<typeof GazeActionButton>[0]&{icon:ReactNode}) {return <GazeActionButton {...props} className={`gaze-navigation-card ${props.className??''}`}><span className="gaze-navigation-icon" aria-hidden="true">{icon}</span><span>{children}</span></GazeActionButton>}
export function GazeConfirmationDialog({title,message,onConfirm,onCancel,confirmLabel=N.yesExit}:{title:string;message:string;onConfirm:()=>void;onCancel:()=>void;confirmLabel?:string}) {
 const node=useRef<HTMLDialogElement>(null)
 useGazePage('confirmation')
 useEffect(()=>{const previous=document.activeElement;node.current?.showModal();return()=>{node.current?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus()}},[])
 return <dialog ref={node} className="gaze-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onCancel()}}><h2>{title}</h2><p>{message}</p><div className="gaze-dialog-actions"><GazeActionButton targetId="gaze-dialog-confirm" onClick={onConfirm}>{confirmLabel}</GazeActionButton><GazeActionButton targetId="gaze-dialog-cancel" role="cancel" onClick={onCancel}>{N.stay}</GazeActionButton></div><InteractionPointer/></dialog>
}
export function GazeAssistanceDialog({onResume,onHome,resumeLabel=N.resume}:{onResume:()=>void;onHome?:()=>void;resumeLabel?:string}) {
 const node=useRef<HTMLDialogElement>(null)
 useGazePage('assistance-recovery')
 useEffect(()=>{const previous=document.activeElement;node.current?.showModal();hub.controller.resumeAssistance();hub.publish();return()=>{node.current?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus()}},[])
 const resume=()=>{hub.controller.resumeAssistance();hub.publish();onResume()}
 const retry=()=>{hub.controller.resumeAssistance();if(!hub.controller.blink.ready)hub.controller.blink.calibrate(performance.now());hub.publish();onResume()}
 // Recovery controls are ordinary actions, never confirmations of a cancelled card.
 // Gaze still requires normal reliability; mouse/touch/keyboard remain available.
 return <dialog ref={node} className="gaze-dialog" aria-label={N.assistanceTitle} onCancel={e=>{e.preventDefault();resume()}}><h2>{N.assistanceTitle}</h2><p>{N.assistanceNote}</p><div className="gaze-dialog-actions"><GazeActionButton targetId="gaze-dialog-confirm" role="cancel" onClick={resume}>{resumeLabel}</GazeActionButton><GazeActionButton targetId="gaze-assistance-retry" role="cancel" onClick={retry}>{N.retry}</GazeActionButton>{onHome&&<GazeActionButton targetId="gaze-assistance-home" role="cancel" onClick={()=>{hub.controller.resumeAssistance();hub.publish();onHome()}}>{N.home}</GazeActionButton>}</div><InteractionPointer/></dialog>
}
export function CompletedLearnerMenu({avatar,onPractice,onPictures,onExit,notice}:{notice?:ReactNode;avatar:ReactNode;onPractice:()=>void;onPictures:()=>void;onExit:()=>void}) {
 const state=useInteraction()
 const [dialog,setDialog]=useState<'help'|'exit'|null>(null),automaticHelp=useRef(false)
 useGazePage('learner-completion')
 useEffect(()=>{if(state.phase==='assistance'&&!dialog&&!hub.headRecoveryActive()){automaticHelp.current=true;setDialog('help')}else if(dialog==='help'&&automaticHelp.current&&state.reliability.eligible&&!['recovering','assistance','suspended'].includes(state.phase)){automaticHelp.current=false;setDialog(null)}},[state.phase,state.reliability.reason,state.reliability.eligible,dialog])
 const navigate=(action:()=>void)=>{hub.controller.transitionPage();hub.publish();action()}
 return <section className="gaze-completion" data-development-safe="developer-menu" lang="si" aria-label={N.home}><header><h1>{N.choose}</h1><div className="gaze-completion-avatar">{avatar}</div></header>{notice}<p role="status">{!hub.hasInteractionModel()?I.gazeUnavailable:selectionFeedback(state)}</p><div className="gaze-navigation-grid">
 <GazeNavigationCard targetId="learner-practice" icon="◉" onClick={()=>navigate(onPractice)}>{N.practice}</GazeNavigationCard>
 <GazeNavigationCard targetId="learner-pictures" icon="▧" onClick={()=>navigate(onPictures)}>{N.pictures}</GazeNavigationCard>
 <GazeNavigationCard targetId="learner-assistance" icon="✋" onClick={()=>{automaticHelp.current=false;setDialog('help')}}>{N.teacher}</GazeNavigationCard>
 <GazeNavigationCard targetId="learner-exit" icon="↗" onClick={()=>setDialog('exit')}>{N.exit}</GazeNavigationCard>
 </div>{(state.phase==='assistance'||state.blink.state==='calibration-failed')&&<button className="gaze-action" onClick={()=>{hub.controller.resumeAssistance();if(!hub.controller.blink.ready)hub.controller.blink.calibrate(performance.now());hub.publish()}}>{N.retry}</button>}{dialog==='help' &&<GazeAssistanceDialog onResume={()=>{automaticHelp.current=false;setDialog(null)}} onHome={onExit}/>} {dialog==='exit'&&<GazeConfirmationDialog title={N.exitQuestion} message={N.exitNote} onConfirm={onExit} onCancel={()=>setDialog(null)}/>}<GazeScrollControls selector=".calibration-surface"/></section>
}
export function NavigationTeacherSettings(){const prefs=useNavigationPreferences(),state=useInteraction();return <fieldset className="navigation-teacher-settings"><legend>{N.activities}</legend><label>{N.dwell} (ms)<input aria-label={N.dwell} type="number" min="700" max="2000" step="100" value={prefs.dwellMs??state.preferences.dwellMs} onChange={e=>navigationSettings.update({dwellMs:Number(e.target.value)})}/></label><label>{N.method}<select aria-label={N.method} value={prefs.method} onChange={e=>navigationSettings.update({method:e.target.value as 'blink'|'dwell-only'})}><option value="dwell-only">{N.dwellMethod}</option><option value="blink">{N.blinkMethod}</option></select></label><label>{N.size}<select aria-label={N.size} value={prefs.size} onChange={e=>navigationSettings.update({size:e.target.value as 'large'|'larger'})}><option value="large">{N.large}</option><option value="larger">{N.larger}</option></select></label><label><input type="checkbox" checked={prefs.pointerVisible} onChange={e=>navigationSettings.update({pointerVisible:e.target.checked})}/>{N.pointer}</label><button onClick={()=>navigationSettings.reset()}>{N.reset}</button></fieldset>}

/** Scroll remains inside the unchanged calibrated coordinate surface. */
export function GazeScrollControls({selector}:{selector:string}) {
 const marker=useRef<HTMLSpanElement>(null),[owner,setOwner]=useState<HTMLElement|null>(null),[overflow,setOverflow]=useState(false)
 useEffect(()=>{const el=marker.current?.closest(selector) as HTMLElement|null;if(!el)return;setOwner(el);const measure=()=>setOverflow(el.scrollHeight>el.clientHeight+2);const observer=new ResizeObserver(measure);observer.observe(el);[...el.children].forEach(n=>observer.observe(n));measure();return()=>{observer.disconnect();el.removeAttribute('data-gaze-scrollable')}},[selector])
 useEffect(()=>{if(owner)owner.dataset.gazeScrollable=String(overflow)},[overflow,owner])
 const scroll=(direction:number)=>{owner?.scrollBy({top:direction*Math.max(150,owner.clientHeight*.6),behavior:'instant'});hub.controller.transitionPage();hub.publish()}
 return <><span ref={marker}/>{overflow&&<nav className="gaze-scroll-controls" aria-label={N.activities}><GazeActionButton onClick={()=>scroll(-1)}>{N.up}</GazeActionButton><GazeActionButton onClick={()=>scroll(1)}>{N.down}</GazeActionButton></nav>}</>
}
