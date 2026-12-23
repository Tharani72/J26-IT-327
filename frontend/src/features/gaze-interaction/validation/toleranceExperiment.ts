import {sameContext,type CaptureContext} from '../contracts'
import type {ViewportContext,Point2} from '../coordinates/contracts'
import {compatibleViewportContexts} from '../coordinates/conversions'
import {validationProfiles,type ValidationModels} from '../calibration/independentValidation'
import {GazeHeadValidation,type ValidationTraining} from './gazeHeadValidation'
import {HEAD_VALIDATION_LIMITS} from './gazeHeadProtocol'
import {mergeErrorMetrics,summarizePredictions} from './gazeHeadMetrics'
import {MovementReadiness} from '../adventure/readiness'
import {InteractionController} from '../interaction/controller'
import type {InteractionPreferences} from '../interaction/policies'
import {assessReliability,type ReliabilityInput} from '../interaction/reliability'
import type {ToleranceObservation} from './toleranceRuntime'
import {toleranceAlignment,toleranceReading,tolerancePlan,classifyTolerance,TASK_CRITERIA,TOLERANCE_POLICY,TOLERANCE_LEVELS,type ToleranceAxis,type ToleranceTask,type ToleranceStep,type TolerancePose,type ToleranceEvidence} from './toleranceProtocol'
import type {PoseDirections} from '../calibration/continuousHead'
import type {RegressionProfile} from '../regression/interactionFeatures'
import type {LiveGazeSnapshot} from '../live/liveGaze'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
// Only required to give the existing validation source an honest empty retained sample set.
export interface ToleranceConfig {axes:readonly ToleranceAxis[];task:ToleranceTask;combined:boolean;feasibility:boolean;directions:PoseDirections}
export interface ShadowInput {gates:ReliabilityInput;live:LiveGazeSnapshot;cursor:Point2|null}
type Metrics=ReturnType<typeof mergeErrorMetrics>
type ProfileWindow={profile:RegressionProfile;own:Metrics;common:Metrics;ownHitRate:number|null;commonHitRate:number|null;qualified:boolean;predictionAvailability:number;observedAvailability:number|null;rejectionReasons:Record<string,number>}
export interface ToleranceWindow {step:ToleranceStep;status:string;reason:string|null;matchingFraction:number;trackingAvailability:number;measured:Record<ToleranceAxis,{mean:number;min:number;max:number}|null>;profiles:ProfileWindow[];productionRejections:Record<string,number>;landmark152:Record<string,number>;returnNeutralMs:number|null;recovery:{count:number;meanMs:number|null;maxMs:number|null};interaction:{baselineReady:boolean;intentMarked:boolean;dwell:boolean;confirmed:boolean;falseActivations:number;durationMs:number;reason:string|null;detectorReason?:string;confirmationReason?:string|null;blinkDurationMs?:number|null;ordinaryClassifications?:number};cursor:{availability:number;metrics:Metrics}}
const count=(row:Record<string,number>,reason:string)=>row[reason]=(row[reason]??0)+1
const axes=Object.keys(TOLERANCE_LEVELS) as ToleranceAxis[]
export class ToleranceExperiment {
 readonly id=`head-tolerance-${crypto.randomUUID()}`;readonly policy=TOLERANCE_POLICY;readonly config:ToleranceConfig;readonly steps:readonly ToleranceStep[];readonly local=new InteractionController();readonly modelIds:Record<string,string>
 phase:'guidance'|'measurement'|'interaction'|'break'|'paused'|'completed'|'cancelled'|'invalidated'='guidance';reason:string|null=null;index=0;reading:TolerancePose|null=null
 private base:GazeHeadValidation|null=null;private gate=new MovementReadiness();private guideAt:number;private started:number;private pauseAt:number|null=null;private pausedTotal=0;private beforePause:ToleranceExperiment['phase']='guidance';private activeAt=0;private collectionAt:number|null=null;private interactionAt=0
 private lastFrame=-1;private lastStamp=-1;private lastNow:number;private current: ToleranceWindow|null=null;private results:ToleranceWindow[]=[];private gateReady=false;private pendingCombined=false
 private localPrimed=false;private latest:UnifiedFeatures|null=null;private latestShadow:ShadowInput|null=null;private lastTrack=-Infinity;private lastPrediction:Partial<Record<RegressionProfile,number>>={};private trackedMs=0;private predictedMs:Partial<Record<RegressionProfile,number>>={};private timeAt:number;private lossAt:number|null=null;private recoveryTimes:number[]=[]
 private points:{at:number;predictions:Partial<Record<RegressionProfile,Point2>>}[]=[];private cursorPoints:Point2[]=[];private cursorObserved=0;private windowFrames=0;private matches=0;private production:Record<string,number>={};private readings:TolerancePose[]=[]
 private unregister:(()=>void)|null=null;private interactionMarked=false;private dwellSeen=false;private localActivations=0;private falseActivations=0
 private cached:ReturnType<ToleranceExperiment['buildReport']>|null=null;private cacheCount=-1
 private models:ValidationModels
 constructor(models:ValidationModels,readonly selected:RegressionProfile,readonly viewport:ViewportContext,readonly capture:CaptureContext,readonly referenceId:string,readonly neutral:readonly number[],config:ToleranceConfig,now:number,preferences?:Partial<InteractionPreferences>){
  if(!models[selected]||!referenceId||neutral.length!==6||!neutral.every(Number.isFinite)||!viewport.valid||Math.min(viewport.width,viewport.height)<600)throw Error('validated-frozen-model-context-and-laptop-viewport-required')
  this.models=structuredClone(models);this.config=structuredClone(config);this.modelIds=Object.fromEntries(validationProfiles(models).map(p=>[p,models[p]!.id]));
  const plan=tolerancePlan(config.axes,config.combined),kept=new Set(plan.filter(s=>!s.returnNeutral&&(!config.feasibility||s.combined||Math.abs(s.level)<=(['yaw','pitch','roll'].includes(s.axis)?5:.05))).map(s=>s.id));this.steps=Object.freeze(plan.filter(s=>kept.has(s.id)||s.returnNeutral&&kept.has(s.id.slice(7))))
  this.started=this.guideAt=this.lastNow=this.timeAt=now;this.local.configure({...preferences,confirmation:'blink'});this.local.blink.calibrate(now);this.makeWindow(now)
 }
 get step(){return this.steps[this.index]}
 alignment(now:number){return toleranceAlignment(this.step,this.latest?toleranceReading(this.latest,this.neutral,now):null,this.config.directions)}
 private makeWindow(now:number){
  this.guideAt=now;this.collectionAt=null;this.current=null;this.gate.reset();this.gateReady=false;this.points=[];this.readings=[];this.cursorPoints=[];this.cursorObserved=this.windowFrames=this.matches=this.trackedMs=0;this.production={};this.predictedMs={};this.lastPrediction={};this.lastTrack=-Infinity;this.timeAt=now;this.lossAt=null;this.recoveryTimes=[];this.interactionMarked=this.dwellSeen=false;this.localActivations=this.falseActivations=0
  const source:ValidationTraining={id:this.models.full.context.calibrationSessionId,phase:'completed',purpose:'training',method:'continuousHeadAware',getCompletedSamples:()=>[],compatibleViewport:v=>compatibleViewportContexts(v,this.viewport),autoCondition:()=>true,headReadiness:()=>({achieved:this.gateReady,status:this.gateReady?'ready':'adjust',reason:this.reason??'Reach the requested condition.',progress:this.gateReady?1:0})}
  const step={id:this.step.id,target:this.step.target,condition:'neutral' as const,instruction:'Independent frozen-model tolerance measurement; requested movement is recorded separately.'}
  this.base=new GazeHeadValidation(source,this.models,this.viewport,'tolerance',now,{collectionMs:this.policy.collectionMs},(features,predictions)=>{
   this.windowFrames++;const reading=toleranceReading(features,this.neutral,features.metadata.identity!.timestampMs),matched=toleranceAlignment(this.step,reading,this.config.directions).achieved
   if(reading)this.readings.push(reading)
   for(const profile of validationProfiles(this.models))if(predictions[profile])this.lastPrediction[profile]=features.metadata.identity!.timestampMs
   if(matched){this.matches++;this.points.push({at:features.metadata.identity!.timestampMs,predictions:Object.fromEntries(Object.entries(predictions).filter(([,p])=>!!p))});if(this.latestShadow?.cursor){this.cursorPoints.push({...this.latestShadow.cursor});this.cursorObserved++}}
  },[step])
 }
 painted(now:number,id=this.step.id){if(this.phase==='measurement'&&id===this.step.id)this.base?.painted(now)}
 private bounds(point:Point2){const size=TASK_CRITERIA[this.config.task];return Math.abs(point.x-this.step.target.point.x)*this.viewport.width<=size.width/2&&Math.abs(point.y-this.step.target.point.y)*this.viewport.height<=size.height/2}
 private integrate(now:number){if(this.collectionAt===null||this.base?.phase!=='collecting')return;const a=Math.max(this.timeAt,this.collectionAt),b=Math.min(now,this.collectionAt+this.policy.collectionMs);if(b>a){this.trackedMs+=Math.max(0,Math.min(b,this.lastTrack+250)-a);for(const p of validationProfiles(this.models))this.predictedMs[p]=(this.predictedMs[p]??0)+Math.max(0,Math.min(b,(this.lastPrediction[p]??-Infinity)+250)-a)}this.timeAt=now}
 observe(frame:ToleranceObservation,shadow:ShadowInput){
  if(['completed','cancelled','invalidated','paused','break'].includes(this.phase))return
  this.checkContext(this.viewport,frame.features.metadata.identity?.context??this.capture,frame.features.metadata.reference.id,frame.tracking,frame.now)
  if(this.phase==='invalidated')return
  this.latest=frame.features;this.latestShadow=shadow;this.reading=toleranceReading(frame.features,this.neutral,frame.now)
  const id=frame.features.metadata.identity;if(!id||id.frameId<=this.lastFrame||id.timestampMs<=this.lastStamp)return
  this.lastFrame=id.frameId;this.lastStamp=id.timestampMs
  if(frame.now<id.timestampMs||frame.now-id.timestampMs>250)return
  if(!this.localPrimed){this.local.ingest({at:id.timestampMs,now:frame.now,identity:String(id.frameId),context:this.id,point:null,input:shadow.gates,lids:null,blinkBridge:false,blinkObservationEligible:false});this.local.blink.calibrate(frame.now);this.localPrimed=true}
  if(frame.features.metadata.reason!=='no-face')this.lastTrack=id.timestampMs
  const alignment=this.alignment(frame.now);this.reason=alignment.reason
  if(!this.local.blink.ready&&this.step.level===0)this.local.blink.observe(frame.lids,frame.now,false,alignment.achieved,!!frame.lids?.valid)
  if(this.phase==='guidance'){
   // Existing personalized blink baseline method; freeze once ready, never re-learn at each pose.
   this.gateReady=this.gate.observe(this.step.id,id.frameId,id.timestampMs,frame.now,alignment.achieved)
   if(this.gateReady&&this.base?.confirmObservedAction(frame.features,frame.now)){this.phase='measurement';this.activeAt=frame.now}
  }else if(this.phase==='measurement'){
   const production=assessReliability(shadow.gates);if(!production.eligible)count(this.production,production.reason);else if(production.state==='limited'&&this.config.task==='picture')count(this.production,'task-requires-reliable-input:pointer-moving')
   this.base?.observe(frame.features,frame.chin,frame.now)
  }else if(this.phase==='interaction'){
   const raw=shadow.live.raw,pred=shadow.live.prediction,matched=!!pred?.inputIdentity&&pred.inputIdentity.frameId===id.frameId&&pred.inputIdentity.timestampMs===id.timestampMs
   const point=raw?{x:raw.x*this.viewport.width,y:raw.y*this.viewport.height}:null
   this.local.ingest({at:id.timestampMs,now:frame.now,identity:`${id.sessionId}:${id.frameId}`,context:this.id,point,presentationPoint:shadow.cursor,input:{...shadow.gates,fresh:shadow.gates.fresh&&matched,head:frame.features.groups.headPosition.valid&&frame.features.groups.headPose.valid,supported:alignment.achieved},lids:frame.lids,blinkBridge:false,blinkObservationEligible:!!frame.lids?.valid&&frame.tracking&&!!frame.lids.context&&sameContext(frame.lids.context,this.capture)&&frame.now>=frame.lids.timestamp&&frame.now-frame.lids.timestamp<=250})
   this.dwellSeen ||= !!this.local.pending||this.local.progress>=1||this.localActivations>0
   if(this.localActivations>0)this.finishInteraction(frame.now,null)
  }
 }
 checkContext(viewport:ViewportContext,capture:CaptureContext|null,referenceId:string|null,running:boolean,now:number){if(['completed','cancelled','invalidated'].includes(this.phase))return;if(!running||!capture||!sameContext(capture,this.capture)||referenceId!==this.referenceId||!compatibleViewportContexts(viewport,this.viewport))this.stop(now,'invalidated','camera-viewport-or-reference-changed')}
 tick(now:number){
  if(!Number.isFinite(now)||now<this.lastNow)throw Error('invalid-tolerance-clock');this.lastNow=now
  if(['completed','cancelled','invalidated'].includes(this.phase))return
  if(now-this.started>=this.policy.elapsedSessionMs||now-this.started-this.pausedTotal>=this.policy.activeSessionMs){this.stop(now,'cancelled','finite-session-time-limit');return}
  if(['paused','break'].includes(this.phase))return
  this.integrate(now)
  if(this.collectionAt!==null){const available=now>=this.lastTrack&&now-this.lastTrack<=250;if(!available)this.lossAt??=Math.max(this.collectionAt,this.lastTrack+250);else if(this.lossAt!==null){this.recoveryTimes.push(now-this.lossAt);this.lossAt=null}}
  if(this.phase==='guidance'&&now-this.guideAt>=this.policy.guidanceMs){this.recordEmpty('requested-condition-not-reached');this.advance(now);return}
  if(this.phase==='measurement'){
   const before=this.base!.phase;this.base!.tick(now);if(before==='settling'&&this.base!.phase==='collecting'){this.collectionAt=this.timeAt=now}
   if(this.base!.phase==='review')this.finishMeasurement(now)
  }else if(this.phase==='interaction'&&now-this.interactionAt>=this.policy.interactionMs)this.finishInteraction(now,'isolated-confirmation-deadline')
 }
 private finishMeasurement(now:number){
  const report=this.base!.report(),raw=report.windows[0],profiles=validationProfiles(this.models),common=this.points.filter(r=>profiles.every(p=>r.predictions[p]))
  const sufficient=(rows:typeof this.points)=>{const a=this.collectionAt!,end=a+this.policy.collectionMs;return rows.length>=HEAD_VALIDATION_LIMITS.minSamples&&rows[rows.length-1].at-rows[0].at>=HEAD_VALIDATION_LIMITS.minCoverageMs&&Math.max(rows[0].at-a,end-rows[rows.length-1].at,...rows.slice(1).map((r,i)=>r.at-rows[i].at))<=HEAD_VALIDATION_LIMITS.maxGapMs}
  const summarize=(rows:typeof this.points,p:RegressionProfile)=>{const result=summarizePredictions(rows.flatMap(r=>r.predictions[p]?[r.predictions[p]!]:[]),this.step.target.point,this.viewport.width,this.viewport.height);return result?mergeErrorMetrics([result.stats]):null}
  const matching=this.windowFrames?this.matches/this.windowFrames:0
  this.current={step:structuredClone(this.step),status:'measured',reason:null,matchingFraction:matching,trackingAvailability:Math.min(1,this.trackedMs/this.policy.collectionMs),measured:Object.fromEntries(axes.map(axis=>{const v=this.readings.map(r=>r[axis]);return [axis,v.length?{mean:v.reduce((a,b)=>a+b/v.length,0),min:Math.min(...v),max:Math.max(...v)}:null]})) as ToleranceWindow['measured'],profiles:profiles.map(p=>{const own=this.points.filter(r=>r.predictions[p]),base=raw.profiles.find(r=>r.profile===p)!;return {profile:p,own:summarize(own,p),common:sufficient(common)?summarize(common,p):null,ownHitRate:own.length?own.filter(r=>this.bounds(r.predictions[p]!)).length/own.length:null,commonHitRate:common.length?common.filter(r=>this.bounds(r.predictions[p]!)).length/common.length:null,qualified:matching>=this.policy.minCoverageFraction&&sufficient(own),predictionAvailability:Math.min(1,(this.predictedMs[p]??0)/this.policy.collectionMs),observedAvailability:base.availability,rejectionReasons:base.rejectionReasons}}),productionRejections:{...this.production},landmark152:{...raw.landmark152},returnNeutralMs:this.step.returnNeutral?this.activeAt-this.guideAt:null,recovery:{count:this.recoveryTimes.length,meanMs:this.recoveryTimes.length?this.recoveryTimes.reduce((a,b)=>a+b/this.recoveryTimes.length,0):null,maxMs:this.recoveryTimes.length?Math.max(...this.recoveryTimes):null},interaction:{baselineReady:this.local.blink.ready,intentMarked:false,dwell:false,confirmed:false,falseActivations:0,durationMs:0,reason:null},cursor:{availability:this.windowFrames?this.cursorObserved/this.windowFrames:0,metrics:(()=>{const points=this.cursorPoints.map(p=>({x:p.x/this.viewport.width,y:p.y/this.viewport.height}));const result=summarizePredictions(points,this.step.target.point,this.viewport.width,this.viewport.height);return result?mergeErrorMetrics([result.stats]):null})()}}
  this.base!.next(now)
  if(this.step.returnNeutral){this.results.push(this.current);this.current=null;this.advance(now);return}
  this.local.startSession(true,true);this.local.configure({confirmation:'blink'});this.unregister?.();this.unregister=this.local.register({id:this.step.id,task:this.config.task==='picture'?'single-answer':'navigation',confirmation:'blink',cancelOnLeave:true,available:()=>this.phase==='interaction',contains:p=>this.bounds({x:p.x/this.viewport.width,y:p.y/this.viewport.height}),action:()=>{this.localActivations++;if(!this.interactionMarked)this.falseActivations++}});this.phase='interaction';this.interactionAt=now
 }
 markIntent(){if(this.phase==='interaction'&&this.local.pending)this.interactionMarked=true}
 skipInteraction(now:number){if(this.phase==='interaction')this.finishInteraction(now,'operator-skipped-unlabelled-interaction')}
 private finishInteraction(now:number,reason:string|null){if(!this.current)return;this.current.interaction={baselineReady:this.local.blink.ready,intentMarked:this.interactionMarked,dwell:this.dwellSeen,confirmed:this.localActivations===1&&this.interactionMarked,falseActivations:this.falseActivations,durationMs:now-this.interactionAt,reason:reason??this.local.snapshot().blinkActivation?.reason??null,detectorReason:this.local.blink.summary().reason,confirmationReason:this.local.snapshot().blinkActivation?.reason??null,blinkDurationMs:this.local.blink.summary().durationMs,ordinaryClassifications:this.local.blink.summary().outcomes.ordinary};this.results.push(this.current);this.current=null;this.unregister?.();this.unregister=null;this.local.cancel('isolated-trial-ended');this.advance(now)}
 private recordEmpty(reason:string){this.results.push({step:structuredClone(this.step),status:'insufficient-evidence',reason,matchingFraction:0,trackingAvailability:0,measured:Object.fromEntries(axes.map(a=>[a,null])) as ToleranceWindow['measured'],profiles:[],productionRejections:{...this.production},landmark152:{},returnNeutralMs:null,recovery:{count:0,meanMs:null,maxMs:null},interaction:{baselineReady:this.local.blink.ready,intentMarked:false,dwell:false,confirmed:false,falseActivations:0,durationMs:0,reason},cursor:{availability:0,metrics:null}})}
 private advance(now:number){this.base?.cancel(now);this.base=null;if(this.index===this.steps.length-1){this.phase='completed';return}const previous=this.step;this.index++;this.makeWindow(now);this.phase='guidance';if(this.step.combined&&!previous.combined||this.index%12===0){this.phase='break';this.pauseAt=now;this.pendingCombined=this.step.combined&&!previous.combined}}
 pause(now:number){if(['completed','cancelled','invalidated','paused','break'].includes(this.phase))return;this.beforePause=this.phase;this.phase='paused';this.pauseAt=now;this.base?.pause(now);this.local.cancel('experiment-paused')}
 resume(now:number){if(!['paused','break'].includes(this.phase))return;this.pausedTotal+=now-(this.pauseAt??now);this.pauseAt=null;this.pendingCombined=false;this.phase='guidance';this.makeWindow(now)}
 retry(now:number){if(['completed','cancelled','invalidated'].includes(this.phase))return;if(this.pauseAt!==null){this.pausedTotal+=now-this.pauseAt;this.pauseAt=null}this.local.cancel('experiment-retry');this.phase='guidance';this.makeWindow(now)}
 stop(now:number,status:'cancelled'|'invalidated'='cancelled',reason='operator-cancelled'){if(['completed','cancelled','invalidated'].includes(this.phase))return;if(this.current){this.current.status='interrupted';this.current.reason=reason;this.results.push(this.current);this.current=null}this.base?.cancel(now);this.base=null;this.unregister?.();this.unregister=null;this.local.cancel(reason);this.points=[];this.readings=[];this.cursorPoints=[];this.phase=status;this.reason=reason}
 snapshot(){return {phase:this.phase,step:this.step,index:this.index,total:this.steps.length,completed:this.results.length,reason:this.reason,reading:this.reading,alignment:this.alignment(this.lastNow),measurement:this.base?.snapshot(),interaction:this.local.snapshot(),intentMarked:this.interactionMarked,combinedConsentPending:this.pendingCombined}}
 report(){if(!this.cached||this.cacheCount!==this.results.length){this.cached=this.buildReport();this.cacheCount=this.results.length}return {...this.cached,status:this.phase,reason:this.reason}}
 private buildReport(){
  const evidence=(row:ToleranceWindow,p:RegressionProfile):ToleranceEvidence=>{const own=row.profiles.find(r=>r.profile===p),at=this.results.indexOf(row),before=this.results.slice(0,at).reverse().find(r=>r.step.target.id===row.step.target.id&&r.step.repeat===row.step.repeat&&(r.step.returnNeutral||r.step.level===0)),after=this.results.slice(at+1).find(r=>r.step.id===`return:${row.step.id}`),neutralValid=(r:ToleranceWindow|undefined)=>{const x=r?.profiles.find(v=>v.profile===p);return !!x?.qualified&&x.own!==null&&x.own.p90ErrorCssPx<=TASK_CRITERIA[this.config.task].maxP90};return {interactionTested:row.interaction.dwell||row.interaction.reason==='isolated-confirmation-deadline',qualified:own?.qualified??false,targetId:row.step.target.id,repeat:row.step.repeat,trackingAvailability:row.trackingAvailability,predictionAvailability:own?.predictionAvailability??0,hitRate:own?.ownHitRate??0,p90:own?.own?.p90ErrorCssPx??null,jitter:own?.own?.withinWindowJitterRmsCssPx??null,oob:own?.own?.outOfBoundsRate??1,dwell:row.interaction.dwell,confirmed:row.interaction.confirmed,intentMarked:row.interaction.intentMarked,falseActivations:row.interaction.falseActivations,neutralChecksValid:row.step.level===0?neutralValid(row):neutralValid(before)&&neutralValid(after)}}
  const declared=[...axes.flatMap(axis=>TOLERANCE_LEVELS[axis].map(level=>`${axis}:${level}`)),...new Set(this.steps.filter(s=>s.combined&&!s.returnNeutral).map(s=>s.conditionKey))]
  return {schema:'omnisign.head-tolerance.summary.v1',id:this.id,status:this.phase,reason:this.reason,policy:this.policy,task:this.config.task,taskCriteria:TASK_CRITERIA[this.config.task],config:this.config,modelIds:this.modelIds,selectedProfile:this.selected,completedWindows:this.results.length,totalPlannedWindows:this.steps.length,productionActionsEnabled:false,referenceUpdated:false,modelsRetrained:false,comparison:declared.map(condition=>{const rows=this.results.filter(r=>!r.step.returnNeutral&&r.step.conditionKey===condition);return {condition,profiles:validationProfiles(this.models).map(profile=>({profile,gazeQuality:classifyTolerance(rows.map(r=>evidence(r,profile)),this.config.task,false,true),gazeAndDwell:profile===this.selected?classifyTolerance(rows.map(r=>evidence(r,profile)),this.config.task,false):{status:'untested',reason:'Isolated controller tested the frozen selected profile only.'},dwellAndBlink:profile===this.selected?classifyTolerance(rows.map(r=>evidence(r,profile)),this.config.task,true):{status:'untested',reason:'Isolated controller tested the frozen selected profile only.'}}))}}),windows:this.results.map(({step,...row})=>({...structuredClone(row),step:{id:step.id,conditionKey:step.conditionKey,axis:step.axis,level:step.level,desired:{...step.desired},targetId:step.target.id,repeat:step.repeat,returnNeutral:step.returnNeutral,combined:step.combined}})),interpretation:'Supported means task-specific pilot shadow evidence only, never production permission or scientific validation. Intended fixation and sensor-estimated movement are not independent ground truth. Unmeasured conditions and missing neutral/repetition evidence remain untested/inconclusive. No raw observations, gaze trajectories, coefficients or blink baselines exported.'}
 }
}
