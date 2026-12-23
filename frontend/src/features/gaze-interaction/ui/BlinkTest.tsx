import {useEffect,useState} from 'react'
import type {TrackingState} from '../contracts'
import {PhysicalBlinkProbe} from '../diagnostics/physicalBlinkProbe'
/** Researcher-only raw observation view. No card subscriptions or action dispatch. */
export function BlinkTest({state}:{state:TrackingState}){
 const [probe]=useState(()=>new PhysicalBlinkProbe()),[clock,setClock]=useState(()=>performance.now()),[message,setMessage]=useState('')
 const [view,setView]=useState(()=>probe.update(null,false,performance.now()))
 useEffect(()=>{const timer=setInterval(()=>setClock(performance.now()),100);return()=>clearInterval(timer)},[])
 useEffect(()=>{setView(probe.update(state.observation,state.phase==='tracking'&&state.camera==='on',performance.now()))},[probe,state.observation,state.phase,state.camera,clock])
 const n=(v:number|null|undefined)=>v===null||v===undefined?'Unavailable':v.toFixed(4)
 return <section aria-label="Physical Blink Test" lang="en"><h2>Physical Blink Test — no gaze calibration required</h2>
 <p>Uses the existing camera and fresh raw eyelids. No selectable cards, gaze model, head reference or application clicks. Signal comparison does not choose a new detection method.</p>
 <button disabled={state.phase!=='tracking'} onClick={()=>{probe.start(performance.now());setView(probe.update(state.observation,true,performance.now()));setMessage('Keep both eyes naturally open for about one second. Then blink normally; try a comfortable deliberate blink and reopen. Do not hold your eyes closed uncomfortably.')}}>Start open-eye setup / Reset test</button>
 <p role="status">{message||'Start the camera, then start open-eye setup. Test three ordinary blinks followed by three comfortable deliberate blinks.'}</p>
 <div style={{overflowX:'auto'}}><table><caption>Native anatomical eye signals — live memory only</caption><thead><tr><th>Signal</th><th>Left eye</th><th>Right eye</th></tr></thead><tbody>
 <tr><th>Signed central openness</th><td>{n(view.signals.measured.left)}</td><td>{n(view.signals.measured.right)}</td></tr>
 <tr><th>Personalized open baseline</th><td>{n(view.baseline?.left)}</td><td>{n(view.baseline?.right)}</td></tr>
 <tr><th>Openness / baseline</th><td>{n(view.ratio?.left)}</td><td>{n(view.ratio?.right)}</td></tr>
 <tr><th>Two-pair EAR (comparison only)</th><td>{n(view.signals.ear.left)}</td><td>{n(view.signals.ear.right)}</td></tr>
 <tr><th>MediaPipe eyeBlink score (comparison only)</th><td>{n(view.signals.blendshapes.left)}</td><td>{n(view.signals.blendshapes.right)}</td></tr>
 </tbody></table></div>
 <p>MediaPipe processing FPS: {state.fps.toFixed(1)}. Current observation age: {state.observation?Math.max(0,performance.now()-state.observation.timestampMs).toFixed(0):'unavailable'} ms.</p><dl><dt>Eyes open / closed</dt><dd>{view.eyeState}</dd><dt>Blink baseline ready</dt><dd>{String(view.detector.ready)}</dd><dt>Blink detected (last 3 seconds)</dt><dd>{view.lastEvent??'none'}</dd><dt>Intentional blink detected (last 3 seconds)</dt><dd>{String(view.lastEvent==='intentional')}</dd><dt>Blink duration (ms)</dt><dd>{view.detector.durationMs??'Unavailable'}</dd><dt>Total detected completed blinks</dt><dd>{view.total}</dd><dt>Ordinary / intentional</dt><dd>{view.ordinary} / {view.intentional}</dd><dt>Raw frames received / invalid</dt><dd>{view.delivered} / {view.invalid}</dd><dt>Last raw frame / timestamp</dt><dd>{view.frameId??'none'} / {view.timestampMs??'none'}</dd><dt>Detector state</dt><dd>{view.detector.state}</dd><dt>Exact reason</dt><dd>{view.reason}</dd></dl>
 <p>Unavailable scores mean optional blendshape output is disabled or missing. A signed invalid contour stays invalid; EAR and scores do not override it. Counts use the existing classifier and refractory period, not verified intention. Preview mirroring never changes native inputs.</p>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(probe.summary(),null,2));setMessage('Summary copied. No raw measurements, landmarks or baseline values exported.')}catch{setMessage('Clipboard unavailable. Copy the summary text below.')}}}>Copy Blink Test Summary</button>
 <details><summary>Summary-only report</summary><pre>{JSON.stringify(probe.summary(),null,2)}</pre></details>
 </section>
}
