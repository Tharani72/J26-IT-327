import { researchResults } from '../research/results'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { interactionHub } from '../interaction/hub'
import { runtimeMonitor } from '../live/runtimeMonitor'
import { InteractionPointer } from './InteractionPractice'
/** Researcher-only diagnostic on the existing calibrated fullscreen owner. */
export function ContinuousCursorTest({onClose}:{onClose:()=>void}){
  const storage=useSyncExternalStore(researchResults.subscribe,researchResults.storageSnapshot)
  const [seconds,setSeconds]=useState(0),[message,setMessage]=useState('')
  useEffect(()=>{const start=performance.now();const timer=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000);return()=>clearInterval(timer)},[])
  return <section aria-label="Continuous cursor test" style={{position:'absolute',inset:0,background:'#f5f9f4',padding:24,overflow:'auto'}}>
    <h1>Continuous cursor test — Researcher</h1><p>Look freely across the screen for at least three minutes. No gaze-selectable targets, dwell, blink confirmation or selection cooldown are used here. Mouse/keyboard controls only.</p>
    <p>{seconds} / 180 seconds. Physical webcam testing; automated synthetic results are separate.</p>
    <p>Fresh, finite, compatible, in-bounds model predictions are displayed independently of action eligibility. Missing or stale predictions hide the pointer. An incompatible model requires recalibration.</p>
    <button onClick={onClose}>Close cursor test</button><button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(runtimeMonitor.summary(),null,2));setMessage('Summary copied; no coordinates or biometric observations.')}catch{setMessage('Clipboard unavailable. Saved failure summaries are in Research Results.')}}}>Copy Runtime Failure Summary</button>
    <p role="status">{message}</p>{storage.state==='error'&&<p role="alert">Report storage failed: {storage.error}. Copy Runtime Failure Summary before leaving.</p>}<details><summary>Runtime timing and reasons</summary><pre>{JSON.stringify({runtime:runtimeMonitor.summary(),context:interactionHub.diagnostics()},null,2)}</pre></details><InteractionPointer/>
  </section>
}
