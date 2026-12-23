import {IntentionalBlink} from '../interaction/blink'
import {sameContext,type CaptureContext,type FaceObservation} from '../contracts'
import {blinkSignals} from './blinkSignals'
/** Diagnostic instance of the existing classifier, not an action-event publisher. */
export class PhysicalBlinkProbe{
 private detector=new IntentionalBlink()
 private context:CaptureContext|null=null
 private started=false
 private ordinary=0;private intentional=0
 private lastEvent:'ordinary'|'intentional'|null=null;private eventAt:number|null=null
 private delivered=0;private invalid=0;private lastFrame:number|null=null;private lastAt:number|null=null
 private earRows:{at:number;left:number;right:number}[]=[]
 private earBaseline:{left:number;right:number}|null=null
 private comparison={centralLeftMinRatio:null as number|null,centralRightMinRatio:null as number|null,earLeftMinRatio:null as number|null,earRightMinRatio:null as number|null,maximumBlinkScoreLeft:null as number|null,maximumBlinkScoreRight:null as number|null,bilateralClosedFrames:0,validCentralFrames:0,validEarFrames:0,blendshapeFrames:0}
 private reason='Press Start open-eye setup. No gaze calibration is required.'
 start(now:number){this.detector.reset();this.detector.calibrate(now);this.context=null;this.earRows=[];this.earBaseline=null;for(const key of Object.keys(this.comparison))Reflect.set(this.comparison,key,key.endsWith('Frames')?0:null);this.started=true;this.ordinary=this.intentional=this.delivered=this.invalid=0;this.lastEvent=null;this.eventAt=this.lastFrame=this.lastAt=null;this.reason='collecting-open-eye-baseline'}
 update(o:FaceObservation|null,running:boolean,now:number){
  const signals=blinkSignals(running?o:null,now)
  if(!running&&this.started){this.detector.reset();this.started=false;this.context=null;this.reason='camera-not-running';return this.view(signals,now)}
  if(!this.started)return this.view(signals,now)
  if(o&&this.context&&!sameContext(o.context,this.context)){this.detector.reset();this.started=false;this.reason='camera-or-capture-context-changed: start open-eye setup again';return this.view(signals,now)}
  if(o&&!this.context)this.context={...o.context}
  const valid=running&&signals.fresh&&signals.lids?.valid===true&&o?.landmarks.length===478
  if(o&&this.lastFrame===o.frameId&&this.lastAt===o.timestampMs&&valid)return this.view(signals,now)
  if(o&&this.lastAt!==null&&(o.timestampMs<this.lastAt||o.frameId<(this.lastFrame??-1))){this.reason='out-of-order-eye-observation';this.detector.observe(null,now,true,false,false);return this.view(signals,now)}
  if(o&&(this.lastFrame!==o.frameId||this.lastAt!==o.timestampMs)){this.delivered++;if(!valid)this.invalid++;this.lastFrame=o.frameId;this.lastAt=o.timestampMs}
  if(valid&&!this.detector.ready&&signals.lids&&(signals.lids.left<=.02||signals.lids.right<=.02))this.earRows=[]
  if(valid&&!this.detector.ready&&signals.lids&&signals.lids.left>.02&&signals.lids.right>.02&&signals.ear.left!==null&&signals.ear.right!==null){this.earRows.push({at:now,left:signals.ear.left,right:signals.ear.right});this.earRows=this.earRows.filter(r=>now-r.at<=2000).slice(-60)}
  const before=this.detector.summary().outcomes
  // Test-only arming: never registers a target, invokes a callback or grants gaze permission.
  this.detector.observe(signals.lids,now,true,valid,valid)
  const after=this.detector.summary()
  if(after.ready&&!this.earBaseline&&this.earRows.length){const median=(side:'left'|'right')=>this.earRows.map(r=>r[side]).sort((a,b)=>a-b)[Math.floor(this.earRows.length/2)];this.earBaseline={left:median('left'),right:median('right')};this.earRows=[]}
  const baseline=this.detector.diagnosticBaseline()
  const min=(old:number|null,next:number)=>old===null?next:Math.min(old,next),max=(old:number|null,next:number)=>old===null?next:Math.max(old,next)
  if(valid&&baseline&&signals.lids){const left=signals.lids.left/baseline.left,right=signals.lids.right/baseline.right;this.comparison.validCentralFrames++;this.comparison.centralLeftMinRatio=min(this.comparison.centralLeftMinRatio,left);this.comparison.centralRightMinRatio=min(this.comparison.centralRightMinRatio,right);if(left<.35&&right<.35)this.comparison.bilateralClosedFrames++}
  if(this.earBaseline&&signals.ear.left!==null&&signals.ear.right!==null&&this.earBaseline.left>0&&this.earBaseline.right>0){this.comparison.validEarFrames++;this.comparison.earLeftMinRatio=min(this.comparison.earLeftMinRatio,signals.ear.left/this.earBaseline.left);this.comparison.earRightMinRatio=min(this.comparison.earRightMinRatio,signals.ear.right/this.earBaseline.right)}
  if(signals.blendshapes.left!==null&&signals.blendshapes.right!==null){this.comparison.blendshapeFrames++;this.comparison.maximumBlinkScoreLeft=max(this.comparison.maximumBlinkScoreLeft,signals.blendshapes.left);this.comparison.maximumBlinkScoreRight=max(this.comparison.maximumBlinkScoreRight,signals.blendshapes.right)}
  const ordinary=after.outcomes.ordinary-before.ordinary, intentional=after.outcomes.confirmed-before.confirmed
  this.ordinary+=ordinary;this.intentional+=intentional
  if(ordinary||intentional){this.lastEvent=intentional?'intentional':'ordinary';this.eventAt=now}
  this.reason=!running?'camera-not-running':signals.reason??after.reason
  return this.view(signals,now)
 }
 private view(signals:ReturnType<typeof blinkSignals>,now:number){
  const baseline=this.detector.diagnosticBaseline(),lids=signals.lids
  const ratio=lids?.valid&&baseline?{left:lids.left/baseline.left,right:lids.right/baseline.right}:null
  const eyeState=!ratio?'unavailable':ratio.left<.35&&ratio.right<.35?'closed':ratio.left>.7&&ratio.right>.7?'open':'transition'
  return {signals,baseline,ratio,eyeState,started:this.started,detector:this.detector.summary(),reason:this.reason,delivered:this.delivered,invalid:this.invalid,
   total:this.ordinary+this.intentional,ordinary:this.ordinary,intentional:this.intentional,lastEvent:this.eventAt!==null&&now-this.eventAt<=3000?this.lastEvent:null,frameId:this.lastFrame,timestampMs:this.lastAt}
 }
 summary(){return {schema:'omnisign.physical-blink-test.summary.v1',status:this.started?'in-progress':'not-running',physicalVerification:'not-attested',delivered:this.delivered,invalid:this.invalid,ordinary:this.ordinary,intentional:this.intentional,totalCompletedBlinks:this.ordinary+this.intentional,lastReason:this.reason,detector:this.detector.summary(),comparison:{...this.comparison},actionCallbacksEnabled:false,interpretation:'Standalone raw-eye signal diagnosis; no action permission, raw measurements, baseline values or landmarks exported. Comparison contains aggregate baseline-relative contrast and maximum score only; no per-frame data. A synthetic test does not verify physical detection.'}}
}
