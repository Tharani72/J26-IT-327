import {ProgressiveRecovery,PROGRESSIVE_RECOVERY,type RecoveryKind} from './progressiveRecovery'
import {hybridBounds,pointInBounds,pointWithinBounds,type CalibrationBounds} from './calibrationSurface'
import {CalibrationSession,type CalibrationSample} from './session'
import {calibrationProtocol,type Target} from './protocol'
import {modularTrajectory,type HybridPathKind} from './modularTrajectory'
import {AttentionEvidence} from './attentionEvidence'
import {acceptedCoverage,COVERAGE_RULE} from './adaptiveCoverage'
import {NaturalNeutralWindow,adaptiveEvidence,neutralRelativeAngles} from './adaptiveNatural'
import {headCalibrationVector,HEAD_CALIBRATION_LIMITS} from './headAware'
import {describeCalibrationFeatures} from './featureValidity'
import {reservedForValidation} from './motion'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {ViewportContext,Point2} from '../coordinates/contracts'
import {sameContext,type CaptureContext} from '../contracts'
import type {PoseDirections} from './continuousHead'

export type ModularStrategyId='moving-butterfly-v2'|'stationary-grid16-v1'|'attention-hybrid-v1'
type Task=Target&{kind:'fixation'|'pursuit'|'head'|'refinement';path?:HybridPathKind;condition?:string}
export class ModularCalibrationSession extends CalibrationSession {
 override readonly strategyMetadata:{schema:'omnisign.calibration-strategy.v1';id:ModularStrategyId;version:number}
 private tasks:Task[]=[]
 private usableMargin=.06
 private bounds:CalibrationBounds|undefined
 private readonly stationaryAttemptMs=10000
 override readonly protocol:CalibrationSession['protocol']
 readonly recoveryPolicy=new ProgressiveRecovery()
 private evidenceReady=false
 private workMs=0
 private taskWorkMs=0
 private attentionNoProgress=0
 private acceptedAtAttentionRecovery=0
 private attention=new AttentionEvidence()
 private neutralProof=new NaturalNeutralWindow()
 private path:ReturnType<typeof modularTrajectory>|null=null
 private phaseTiming={referenceMs:0,guidanceMs:0,settlingMs:0,presentationMs:0,followingHoldMs:0,trackingRecoveryMs:0,restMs:0,pausedMs:0,transitionMs:0}
 private taskElapsed=0
 private tickAt:number|null=null
 private attempt=0
 private taskStart=0
 private restUntil:number|null=null
 private deferred=false
 private lastProbe=-1
 private availabilityFrame=-1
 private eyePauseAt:number|null=null
 private badSince:number|null=null
 private frozen=false
 private freezeAt:number|null=null
 private interruptions=0
 private refinements=0
 private terminalAttention:ReturnType<AttentionEvidence['summary']>|null=null
 private failureCoverage:ReturnType<typeof acceptedCoverage>|null=null
 private attentionCounts:Record<string,number>={}
 private observedHeadReady=false
 private rejectedFrame=-1
 private lastPaintPoint:Point2|null=null
 private paintCount=0
 private totalCollectionMs=0
 private startedTasks=0
 private parentTrainingSessionId:string|null=null
 private historicalAvailability={attempted:0,full:0,eyeOnly:0}
 private readonly experiment:boolean
 constructor(strategy:'stationary-grid16-v1'|'attention-hybrid-v1',speed=180,delay=150,directions?:PoseDirections,private grid=5){
  super({method:strategy==='attention-hybrid-v1'?'hybrid':'static',layout:strategy==='attention-hybrid-v1'?'grid9':'grid16',margin:.06,profile:'full',speedPxPerSecond:speed,pursuitDelayMs:delay,directions})
  if(!Number.isInteger(grid)||grid<3||grid>9)throw Error('invalid-coverage-grid')
  this.experiment=strategy==='attention-hybrid-v1';this.strategyMetadata=Object.freeze({schema:'omnisign.calibration-strategy.v1',id:strategy,version:this.experiment?2:1})
  this.tasks=calibrationProtocol(this.experiment?'grid9':'grid16',.06).targets.map(t=>({...t,kind:'fixation'}))
  if(this.experiment){for(const [i,path] of (['horizontal','vertical','diagonal-down','diagonal-up'] as HybridPathKind[]).entries())this.tasks.push({id:`trajectory-${i+1}`,point:{x:.5,y:.5},kind:'pursuit',path})
   // Identical screen points under every head condition prevent requested-position confounding.
   for(const condition of ['neutral','yaw-left','yaw-right','pitch-up','pitch-down','roll-left','roll-right','translate-left','translate-right','translate-up','translate-down','closer','farther','combined'])for(const [i,point] of [{x:.2,y:.2},{x:.8,y:.2},{x:.5,y:.8}].entries())this.tasks.push({id:`head-${condition}-${i}`,point,kind:'head',condition,headCondition:condition})
  }
  const self=this;this.protocol=Object.freeze({...calibrationProtocol(this.experiment?'grid9':'grid16',.06),layout:this.experiment?'hybrid':'grid16',order:strategy,get margin(){return self.usableMargin},get targets(){return Object.freeze(self.tasks.map(({id,point,headCondition})=>Object.freeze({id,point:Object.freeze({...point}),headCondition})))}})
  this.summaries=this.tasks.map(t=>this.blank(t.id))
 }
 private blank(targetId:string){return {targetId,accepted:0,rejected:0,coverageMs:0,retries:0,completed:false,historicalEligibleObservations:0,rejectionDetails:{},lastAttempt:null}}
 /** Fresh training revision, not a validation buffer. Original saved model and
  * session remain immutable; actual frame identities/labels are preserved. */
 static refinementOf(source:ModularCalibrationSession,cellIds:readonly string[],now:number){
  if(source.phase!=='completed'||!source.experiment||source.parentTrainingSessionId)throw Error('one-compatible-completed-hybrid-refinement-only')
  const next=new ModularCalibrationSession('attention-hybrid-v1',source.motionSpeed,source.pursuitDelayMs!,source.directions,source.grid)
  next.tasks=[...source.tasks];next.summaries=source.summaries.map(s=>({...s,rejectionDetails:{...s.rejectionDetails}}));next.samples=source.getCompletedSamples().map((s,i)=>Object.freeze({...s,metadata:Object.freeze({...s.metadata,sessionId:next.id,presentationId:`${next.id}:presentation-import-${i}`})}));next.seen=new Set(source.seen);next.historicalEligible=source.historicalEligible
  next.usableMargin=source.usableMargin;next.bounds=source.bounds;next.targetIndex=next.tasks.length;next.viewport=source.viewport;next.tracking=source.tracking;next.referenceId=source.referenceId;next.referenceBound=true;next.neutralHead=source.neutralHead;next.parentTrainingSessionId=source.id;next.startAt=now
  for(const [i,id] of [...new Set(cellIds)].slice(0,3).entries()){const match=/^cell-(\d+)-(\d+)$/.exec(id);if(!match)throw Error('invalid-refinement-cell');const col=Number(match[1]),row=Number(match[2]);if(Math.max(col,row)>=source.grid)throw Error('invalid-refinement-cell');const point=source.refinementPoint(col,row);if(reservedForValidation(point))throw Error('reserved-validation-refinement');const task:Task={id:`revision-refinement-${i}`,point,kind:'refinement'};next.tasks.push(task);next.summaries.push(next.blank(task.id))}
  if(next.tasks.length===next.targetIndex)throw Error('no-refinement-cells');next.activate(now);return next
 }
 get canRefine(){return this.phase==='completed'&&this.experiment&&!this.parentTrainingSessionId}
 get task(){return this.tasks[this.targetIndex]}
 get resting(){return this.restUntil!==null}
 get attentionHolding(){return this.frozen||this.eyePauseAt!==null||this.recoveryPolicy.active}
 get progressive(){return this.experiment}
 get alignmentNeeded(){return this.experiment&&this.recoveryPolicy.needsAlignment}
 get assistanceNeeded(){return this.experiment&&this.recoveryPolicy.needsAssistance}
 override get moving(){return this.task?.kind==='pursuit'}
 override get motionSegment(){return this.moving?Number(this.task.id.split('-')[1])-1:-1}
 override get target(){return {...this.protocol.targets[this.targetIndex],point:this.moving?this.motionPoint:this.task.point}}
 override get collectionDuration(){return this.moving&&this.path?this.path.durationMs:this.experiment?this.stationaryAttemptMs:this.timing.collectionMs}
 override start(v:ViewportContext,c:CaptureContext,now:number){this.clock(now);if(!v.valid||!v.surfaceFullscreen||this.phase!=='idle')return false;this.usableMargin=Math.max(.06,52/Math.min(v.width,v.height));if(this.usableMargin>=1/this.grid){this.reason='coverage-grid-unreachable-at-this-viewport';return false}if(this.usableMargin>.15){this.reason='viewport-too-small-for-visible-butterfly-anchor';return false}if(this.experiment){try{this.bounds=hybridBounds(v.width,v.height)}catch(error){this.reason=(error as Error).message;return false}}const seed=calibrationProtocol(this.experiment?'grid9':'grid16',this.usableMargin);for(let i=0;i<seed.targets.length;i++){const t=seed.targets[i],point=this.bounds?pointInBounds({x:(t.point.x-this.usableMargin)/(1-2*this.usableMargin),y:(t.point.y-this.usableMargin)/(1-2*this.usableMargin)},this.bounds):t.point;this.tasks[i]={...t,point,kind:'fixation'}};if(this.bounds)for(let i=seed.targets.length;i<this.tasks.length;i++)this.tasks[i]={...this.tasks[i],point:pointInBounds(this.tasks[i].point,this.bounds)};this.viewport=v;this.tracking={...c};this.startAt=now;this.phase='preparing';return true}
 override observe(f:UnifiedFeatures,v:ViewportContext,now:number){
  const id=f.metadata.identity
  if(this.phase==='reference-preparation'){
   const quality=describeCalibrationFeatures(f,'full',f.metadata.reference.id,now,this.timing.maxAgeMs)
   this.neutralProof.add(id?.frameId??-1,id?.timestampMs??now,quality.profiles.full.eligible?headCalibrationVector(f):null);super.observe(f,v,now,true);return
  }
  if(['completed','cancelled','invalidated','insufficient-quality','idle'].includes(this.phase))return
  // A missing face is not a changed camera. External owner/context checks still
  // invalidate stops/resets; missing frames themselves remain ineligible.
  this.checkContext(v,id?.context??this.tracking,f.metadata.reference.id,true,now)
  if(this.phase==='invalidated')return
  const quality=describeCalibrationFeatures(f,'full',this.referenceId,now,this.timing.maxAgeMs)
  if(id&&id.frameId!==this.availabilityFrame){this.availabilityFrame=id.frameId;this.historicalAvailability.attempted++;if(quality.profiles.full.eligible)this.historicalAvailability.full++;if(quality.profiles.eyeOnly.eligible)this.historicalAvailability.eyeOnly++}
  if(this.experiment&&this.phase==='head-recovery'){const ready=this.headReadiness(f,now);this.observedHeadReady=this.recover(f,now,ready.achieved,ready.reason,'head');super.observe(f,v,now,true);return}
  if(this.phase==='head-recovery'){this.observedHeadReady=this.headReadiness(f,now).achieved;super.observe(f,v,now,true);return}
  if(this.experiment&&this.phase==='head-instruction'&&!this.resting){const ready=this.headReadiness(f,now);this.recover(f,now,ready.achieved,ready.reason,quality.profiles.full.eligible?'head':'tracking');if(this.recoveryPolicy.needsAlignment)this.phase='head-recovery';super.observe(f,v,now,true);return}
  if(!['collecting','settling'].includes(this.phase)){super.observe(f,v,now,true);return}
  const rejectExtra=(reason:string)=>{if(!id||id.frameId===this.rejectedFrame)return;this.rejectedFrame=id.frameId;this.attentionCounts[reason]=(this.attentionCounts[reason]??0)+1;this.rejectionReasons[reason]=(this.rejectionReasons[reason]??0)+1;this.summaries[this.targetIndex].rejected++;this.currentDecision={status:'rejected',category:reason,details:[reason]}}
  if(this.experiment){
   const head=this.task.kind==='head'?this.headReadiness(f,now):null
   const eligible=quality.profiles.full.eligible&&(!head||head.achieved)
   const reason=quality.profiles.full.eligible?head?.reason??'head-condition-required':quality.reasons.join('; ')
   if(!eligible){
    this.eyePauseAt??=now;this.reason=reason;rejectExtra(reason)
    this.recover(f,now,false,reason,quality.profiles.full.eligible?'head':'tracking')
    if(this.recoveryPolicy.needsAlignment)this.phase='head-recovery'
    const epoch=this.motionEpoch;super.observe(f,v,now,true);if(this.recoveryPolicy.state==='quiet')this.motionEpoch=epoch;return
   }
   if(this.recoveryPolicy.active&&this.recoveryPolicy.kind!=='attention'){
    if(!this.recover(f,now,true,'fresh-compatible-observation','tracking')){super.observe(f,v,now,true);return}
   }
   if(this.eyePauseAt!==null){
    // Keep genuinely recent open-eye evidence/presentation labels across a blink.
    // AttentionEvidence itself rejects gaps over 250 ms; no stale evidence is credited.
    this.eyePauseAt=null;this.motionHolding=false;this.motionWarmAt=null;this.motionLast=null;this.reason=null
   }
  }
  if(!this.experiment&&!quality.profiles.full.eligible&&f.groups.headPosition.valid&&f.groups.headPose.valid&&quality.fresh&&quality.reference.compatible){this.eyePauseAt??=now;this.reason='open-eye-sample-eligibility-unavailable';if(now-this.eyePauseAt<2000){rejectExtra('eye-state-unavailable');super.observe(f,v,now,true);return}}
  if(!this.experiment&&quality.profiles.full.eligible&&this.eyePauseAt!==null){this.eyePauseAt=null;this.motionEpoch++;this.motionHistory.clear();this.motionHolding=false;this.motionWarmAt=null;this.motionLast=null;this.attention.resetWindow()}
  if(!quality.profiles.full.eligible){this.reason=quality.reasons.join('; ');this.interruptions++;this.phase='head-recovery';this.attention.resetWindow();this.motionLast=null;this.motionEpoch++;super.observe(f,v,now,true);return}
  if(!id||id.frameId===this.lastProbe){super.observe(f,v,now,true);return}this.lastProbe=id.frameId
  if(this.task.kind==='head'&&!this.headReadiness(f,now).achieved){this.reason=this.headReadiness(f,now).reason;this.phase='head-recovery';this.interruptions++;super.observe(f,v,now,true);return}
  if(this.phase==='settling'){if(this.experiment&&!this.moving)this.attention.observe(id.frameId,id.timestampMs,f.profiles.eyeOnly.vector,this.lastPaintPoint,false);super.observe(f,v,now,true);return}
  const label=this.moving?this.motionHistory.at(id.timestampMs,this.pursuitDelayMs!,this.motionEpoch,this.motionSegment)?.point??null:this.task.point
  const evidence=this.experiment?this.attention.observe(id.frameId,id.timestampMs,f.profiles.eyeOnly.vector,this.frozen?this.lastPaintPoint:label,this.moving&&!this.frozen):{eligible:true,reason:'stationary-baseline-original-eligibility',windowCount:0,correlation:null}
  this.evidenceReady=evidence.eligible
  if(!evidence.eligible){
   rejectExtra(evidence.reason);this.reason=evidence.reason
   const warming=['attention-evidence-warming','attention-valid-open-eye-and-label-required','attention-target-motion-not-observable'].includes(evidence.reason)
   if(!warming||this.frozen)this.badSince??=now
   if(this.moving&&this.badSince!==null&&now-this.badSince>1800&&!this.frozen){
    this.frozen=true;this.freezeAt=now;this.interruptions++;this.attention.resetWindow()
    if(this.pending.length<=this.acceptedAtAttentionRecovery)this.attentionNoProgress++;else this.attentionNoProgress=0
    this.acceptedAtAttentionRecovery=this.pending.length
   }
   if(this.frozen)this.recover(f,now,false,evidence.reason,'attention')
   super.observe(f,v,now,true);return
  }
  this.badSince=null;this.reason=null
  if(this.frozen){
   // An unknown seed sign cannot be repaired by holding a frontal pose.
   const signs=this.attention.summary()
   if(signs.horizontalSeedSign===null||signs.verticalSeedSign===null||this.attentionNoProgress>2){
    this.reason=signs.horizontalSeedSign===null||signs.verticalSeedSign===null?'attention-direction-not-established-from-stationary-seeds':'attention-recovery-without-sample-progress'
    this.recover(f,now,false,this.reason,'attention');super.observe(f,v,now,true);return
   }
   if(this.experiment&&!this.recover(f,now,true,'following-evidence-restored','attention')){super.observe(f,v,now,true);return}
   this.frozen=false;this.freezeAt=null;this.motionHolding=false;this.motionLast=null;this.motionEpoch++;this.motionHistory.clear();this.attention.resetWindow();this.reason='following-evidence-recovered';super.observe(f,v,now,true);return
  }
  const before=this.pending.length;super.observe(f,v,now)
  if(this.pending.length>before){const s=this.pending[this.pending.length-1];this.pending[this.pending.length-1]=Object.freeze({...s,metadata:Object.freeze({...s.metadata,provenance:Object.freeze({...s.metadata.provenance!,strategyId:this.strategyMetadata.id,headCondition:this.task.condition??'neutral'})})});if(this.experiment&&this.task.kind==='fixation')this.attention.seedFixation(this.task.id,s.metadata.targetNormalized,s.profiles.eyeOnly!.vector)}
 }
 override begin(ref:string|null,now:number){const neutral=this.neutralProof.freshReference(now);if(!neutral){this.reason='waiting-for-synchronized-stable-neutral';return false}this.neutralHead=Object.freeze([...neutral]);if(!ref||this.phase!=='reference-preparation')return false;this.referenceId=ref;this.referenceBound=true;this.activate(now);return true}
 private activate(now:number){this.taskStart=now;this.taskWorkMs=0;this.evidenceReady=false;this.recoveryPolicy.reset();this.attentionNoProgress=0;this.acceptedAtAttentionRecovery=0;this.taskElapsed=0;this.tickAt=now;this.attempt=0;this.presentationSequence++;this.at=now;this.collectionStart=now;this.pending=[];this.lastProbe=-1;this.motionEpoch++;this.motionHistory.clear();this.motionLast=null;this.motionHolding=false;this.attention.resetWindow();this.frozen=false;this.badSince=null;this.eyePauseAt=null;this.startedTasks++
  this.path=this.task.path&&this.viewport?modularTrajectory(this.task.path,this.viewport.width,this.viewport.height,this.motionSpeed,this.usableMargin,this.bounds):null;this.motionPoint=this.path?.point(0)??this.task.point
  this.deferred=this.task.kind==='head'&&(!this.experiment||this.tasks[this.targetIndex-1]?.condition!==this.task.condition);this.restUntil=this.startedTasks>1&&((this.startedTasks-1)%6===0||this.tasks[this.targetIndex-1]?.kind==='pursuit')?now+3000:null;this.phase=this.deferred||this.resting?'head-instruction':'target-presentation';this.reason=this.resting?'brief-rest':null
 }
 override presented(id:string,now:number){if(this.phase!=='target-presentation'||id!==this.presentationId)return;super.presented(id,now);this.tickAt=now;this.attention.resetWindow()}
 override presentMotion(now:number){this.clock(now);if(!this.moving||!this.path||this.phase!=='collecting'||this.frozen||this.eyePauseAt!==null||this.recoveryPolicy.active||!this.quality?.fresh)return;this.motionPoint=this.path.point(Math.min(1,this.taskElapsed/this.collectionDuration))}
 /** Called after the actual DOM anchor commits, never from desired trajectory alone. */
 recordPaint(now:number,point:Point2){if(!this.viewport||!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<0||point.x>1||point.y<0||point.y>1)return false
  if(!this.moving&&Math.hypot(point.x-this.task.point.x,point.y-this.task.point.y)>.002){this.invalidate('rendered-target-anchor-mismatch',now);return false}
  this.lastPaintPoint={...point};if(this.moving&&this.phase==='collecting'){this.paintCount++;return this.motionHistory.record({atMs:now,point,epoch:this.motionEpoch,segment:this.motionSegment,progress:Math.min(1,this.taskElapsed/this.collectionDuration)})}return true
 }
 override tick(now:number){const delta=this.tickAt===null?0:now-this.tickAt;this.clock(now);this.tickAt=now
  if(!this.active)return
  const bucket=this.resting?'restMs':this.phase==='reference-preparation'||this.phase==='preparing'?'referenceMs':this.phase==='head-instruction'?'guidanceMs':this.phase==='settling'?'settlingMs':this.phase==='collecting'?this.attentionHolding?'followingHoldMs':'presentationMs':this.phase==='head-recovery'?'trackingRecoveryMs':this.phase==='paused'?'pausedMs':'transitionMs';this.phaseTiming[bucket]+=Math.max(0,delta)
  this.recoveryPolicy.tick(now)
  const pausedWork=this.experiment&&this.phase==='collecting'&&!this.evidenceReady||this.recoveryPolicy.active||this.eyePauseAt!==null||this.frozen||['paused','head-recovery','reference-preparation','preparing'].includes(this.phase)
  if(!pausedWork){this.workMs+=Math.max(0,delta);this.taskWorkMs+=Math.max(0,delta)}
  if(this.experiment&&(now-this.startAt>PROGRESSIVE_RECOVERY.maxElapsedMs||this.workMs>PROGRESSIVE_RECOVERY.maxWorkMs)){this.fail(now,'bounded-work-or-elapsed-session-limit');return}
  if(this.experiment&&this.recoveryPolicy.elapsed(now)>=PROGRESSIVE_RECOVERY.continuousFailureMs){this.fail(now,'persistent-unrecoverable-calibration-input-limit');return}
  if(!this.experiment&&(now-this.startAt>COVERAGE_RULE.maxElapsedMs||this.interruptions>COVERAGE_RULE.maxInterruptions)){this.fail(now,'bounded-session-or-recovery-limit');return}
  if(this.restUntil!==null){if(now<this.restUntil)return;this.restUntil=null;this.phase=this.deferred?'head-instruction':'target-presentation';this.at=now;return}
  if((this.experiment?this.taskWorkMs:now-this.taskStart)>45000&&!['preparing','reference-preparation'].includes(this.phase)){this.fail(now,'task-tracking-or-following-timeout');return}
  if(this.phase==='settling'&&now-this.at>=this.timing.settlingMs){this.phase='collecting';this.collectionStart=now;if(this.moving)this.attention.resetWindow();return}
  if(this.phase==='collecting'){
   const fresh=!!this.quality?.source&&now>=this.quality.source.timestampMs&&now-this.quality.source.timestampMs<=this.timing.maxAgeMs
   if(!fresh){
    if(this.experiment){this.recoveryPolicy.observe({valid:false,kind:'tracking',reason:'fresh-observation-required',key:this.target.id,frame:-1,timestamp:NaN,now});this.eyePauseAt??=now;if(this.recoveryPolicy.needsAlignment)this.phase='head-recovery';this.collectionStart+=delta;this.reason='fresh-observation-required';return}
    this.phase='head-recovery';this.interruptions++;this.reason='fresh-observation-required';return
   }
   if(this.frozen||this.eyePauseAt!==null||this.recoveryPolicy.active){this.collectionStart+=delta;return}
   this.taskElapsed+=Math.max(0,delta);this.motionElapsed=this.taskElapsed;this.totalCollectionMs+=Math.max(0,delta)
   const span=this.pending.length?this.pending[this.pending.length-1].metadata.identity.timestampMs-this.pending[0].metadata.identity.timestampMs:0
   const sufficient=this.pending.length>=this.timing.minSamples&&span>=this.timing.minCoverageMs
   const minimum=this.experiment&&!this.moving?this.timing.collectionMs:this.collectionDuration
   if(this.taskElapsed<minimum||(!sufficient&&this.taskElapsed<this.collectionDuration))return
   if(!sufficient){this.attempt++;if(this.attempt>COVERAGE_RULE.maxTaskRetries){this.fail(now,'insufficient-attention-eligible-task-samples');return}this.summaries[this.targetIndex].retries++;this.presentationSequence++;this.taskElapsed=0;this.collectionStart=now;this.at=now;this.phase='target-presentation';this.motionEpoch++;this.motionHistory.clear();this.motionHolding=false;this.motionLast=null;this.eyePauseAt=null;this.badSince=null;this.frozen=false;this.attention.resetWindow();return}
   const summary=this.summaries[this.targetIndex];summary.completed=true;summary.accepted=this.pending.length;summary.coverageMs=span;this.samples.push(...this.pending);this.pending=[];this.phase='target-accepted';return
  }
  if(this.phase==='target-accepted'){
   if(this.targetIndex===8&&this.experiment)this.attention.freezeSigns()
   if(this.targetIndex===this.tasks.length-1&&this.experiment){const coverage=acceptedCoverage(this.samples,this.neutralHead,this.grid,this.bounds),missing=coverage.cells.filter(c=>!c.complete);if(missing.length){if(this.refinements>=COVERAGE_RULE.maxRefinements){this.fail(now,'spatial-coverage-refinement-limit');return}const cell=missing.sort((a,b)=>a.acceptedCount-b.acceptedCount)[0];let point:Point2;try{point=this.refinementPoint(cell.col,cell.row)}catch{this.fail(now,'missing-cell-conflicts-with-reserved-validation');return};if(reservedForValidation(point)){this.fail(now,'missing-cell-conflicts-with-reserved-validation');return}const task:Task={id:`refinement-${++this.refinements}`,point,kind:'refinement'};this.tasks.push(task);this.summaries.push(this.blank(task.id))}}
   if(this.targetIndex===this.tasks.length-1){this.phase='completed';this.endedAt=now;return}this.targetIndex++;this.activate(now)
  }
 }
 private recover(f:UnifiedFeatures,now:number,valid:boolean,reason:string,kind:RecoveryKind){const id=f.metadata.identity;return this.recoveryPolicy.observe({valid,reason,kind,key:`${this.id}:${this.target.id}:${this.referenceId}`,frame:id?.frameId??-1,timestamp:id?.timestampMs??NaN,now})}
 coverageCellFor(point:Point2){const p=this.bounds?pointWithinBounds(point,this.bounds):point;return `cell-${Math.max(0,Math.min(this.grid-1,Math.floor(p.x*this.grid)))}-${Math.max(0,Math.min(this.grid-1,Math.floor(p.y*this.grid)))}`}
 private refinementPoint(col:number,row:number){
  for(const [dx,dy] of [[.5,.5],[.2,.2],[.8,.8],[.2,.8],[.8,.2],[.01,.01],[.99,.99],[.01,.99],[.99,.01]]){const unit={x:(col+dx)/this.grid,y:(row+dy)/this.grid},p=this.bounds?pointInBounds(unit,this.bounds):unit;if(!reservedForValidation(p))return p}
  throw Error('missing-cell-conflicts-with-reserved-validation')
 }
 movementReadiness(f:UnifiedFeatures,now:number,condition=this.task?.condition??'natural'){return this.conditionReadiness(f,now,condition,false)}
 override headReadiness(f:UnifiedFeatures,now:number,condition=this.task?.condition??'natural'){return this.conditionReadiness(f,now,condition,true)}
 private conditionReadiness(f:UnifiedFeatures,now:number,condition:string,sampleEligible:boolean){
  const q=describeCalibrationFeatures(f,'full',this.referenceId,now,this.timing.maxAgeMs),id=f.metadata.identity
  const fail=(reason:string)=>({achieved:false,status:reason.includes('out-of-frame')?'face-outside':'tracking-unavailable',reason,progress:0})
  if(this.resting)return {achieved:false,status:'waiting',reason:'brief-rest',progress:0}
  const geometry=q.fresh&&q.reference.compatible&&f.groups.headPosition.valid&&f.groups.headPose.valid
  if(!(sampleEligible?q.profiles.full.eligible:geometry)||!id||!this.tracking||!sameContext(id.context,this.tracking))return fail(q.reasons.join('; ')||'compatible-full-profile-required')
  if(condition==='natural'||(this.phase!=='completed'&&!this.task?.condition&&condition==='neutral'))return {achieved:true,status:'ready',reason:'fresh-compatible-natural-position',progress:1}
  const pose=f.groups.headPose.values,head=f.groups.headPosition.values
  const vector=sampleEligible?headCalibrationVector(f):pose&&head?[pose[0],pose[1],pose[2],head[0],head[1],head[4]]:null,neutral=this.neutralHead
  if(!vector||!neutral)return fail('stable-reference-required')
  if(condition.startsWith('roll-')){const r=neutralRelativeAngles(neutral.slice(0,3),vector.slice(0,3));if(!r)return fail('relative-rotation-unavailable');const amount=(condition==='roll-left'?-1:1)*r[2],ok=amount>=HEAD_CALIBRATION_LIMITS.rotationMinDeg&&amount<=HEAD_CALIBRATION_LIMITS.rotationMaxDeg;return {achieved:ok,status:ok?'ready':amount<0?'wrong-direction':amount>HEAD_CALIBRATION_LIMITS.rotationMaxDeg?'too-far':'more',reason:amount>HEAD_CALIBRATION_LIMITS.rotationMaxDeg?'provisional-roll-range-exceeded':'provisional-roll-condition',progress:Math.max(0,Math.min(1,amount/HEAD_CALIBRATION_LIMITS.rotationMinDeg))}}
  if(condition==='combined'){const r=neutralRelativeAngles(neutral.slice(0,3),vector.slice(0,3));const n=r?[...r,vector[3]-neutral[3],vector[4]-neutral[4],vector[5]/neutral[5]-1]:[];const count=n.filter((v,i)=>Math.abs(v)>=(i<3?5:.05)).length;if(n.some((v,i)=>Math.abs(v)>(i<3?HEAD_CALIBRATION_LIMITS.rotationMaxDeg:i<5?HEAD_CALIBRATION_LIMITS.translationMax:HEAD_CALIBRATION_LIMITS.scaleMax)))return {achieved:false,status:'too-far',reason:'combined-movement-exceeds-existing-calibration-envelope',progress:0};return {achieved:count>=2,status:count>=2?'ready':'more',reason:'two-or-more-observed-head-axes',progress:Math.min(1,count/2)}}
  return adaptiveEvidence(condition,vector,neutral,this.directions)
 }
 override autoCondition(condition=this.task?.condition??'neutral'){return !/^(yaw|pitch)-/.test(condition)||this.directions.verified}
 override confirmHeadCondition(f:UnifiedFeatures,now:number,_manual=true){this.clock(now);if(this.resting||this.phase!=='head-instruction'||!this.autoCondition()||!this.headReadiness(f,now).achieved)return false;this.phase='target-presentation';this.at=now;return true}
 override holdHeadRecovery(now:number){this.clock(now);if(!['head-recovery','target-presentation'].includes(this.phase))return false;this.phase='head-recovery';this.motionLast=null;this.motionEpoch++;return true}
 override resumeHeadRecovery(now:number){this.clock(now);const id=this.quality?.source;if(this.phase!=='head-recovery'||!this.observedHeadReady||!this.quality?.profiles.full.eligible||!id||now<id.timestampMs||now-id.timestampMs>this.timing.maxAgeMs)return false;this.phase='target-presentation';this.presentationSequence++;this.motionHolding=false;this.eyePauseAt=null;this.badSince=null;this.frozen=false;this.motionLast=null;this.at=now;this.collectionStart=now;this.motionEpoch++;this.motionHistory.clear();this.attention.resetWindow();this.tickAt=now;return true}

 override pause(now:number){this.clock(now);if(this.active){if(this.experiment)this.recoveryPolicy.reset();this.phase='paused';this.motionEpoch++;this.motionHistory.clear();this.attention.resetWindow()}}
 override resume(now:number){this.clock(now);if(this.phase==='paused'){if(this.experiment)this.recoveryPolicy.reset();this.presentationSequence++;this.at=now;this.collectionStart=now;this.tickAt=now;this.phase='target-presentation';this.motionHolding=false;this.eyePauseAt=null;this.badSince=null;this.frozen=false;this.motionEpoch++;this.motionHistory.clear();this.attention.resetWindow()}}
 override restartHeadCondition(now:number){
  if(!this.experiment){super.restartHeadCondition(now);return}
  this.clock(now)
  if(this.recoveryPolicy.needsAssistance){
   if(this.recoveryPolicy.kind==='attention'&&(this.attention.summary().horizontalSeedSign===null||this.attention.summary().verticalSeedSign===null)){this.fail(now,'stationary-direction-bootstrap-restart-required');return}
   if(!this.recoveryPolicy.retry(now)){this.fail(now,'recovery-retry-limit');return}
  }
  this.observedHeadReady=false;this.reason=this.recoveryPolicy.reason;this.phase='head-recovery'
 }
 override retry(now:number){if(this.phase==='paused')this.resume(now);else this.restartHeadCondition(now)}
 private fail(now:number,reason:string){this.failureCoverage=acceptedCoverage(this.samples,this.neutralHead,this.grid,this.bounds);super.insufficient(now,reason);this.clearPrivateEvidence()}
 private clearPrivateEvidence(){this.terminalAttention=this.attention.summary();this.attention.clear();this.neutralProof.clear();this.eyePauseAt=null;this.frozen=false}
 override cancel(now:number){this.failureCoverage=acceptedCoverage(this.samples,this.neutralHead,this.grid,this.bounds);super.cancel(now);this.clearPrivateEvidence()}
 override invalidate(reason:string,now:number){this.failureCoverage=acceptedCoverage(this.samples,this.neutralHead,this.grid,this.bounds);super.invalidate(reason,now);this.clearPrivateEvidence()}
 override summary(){const value=super.summary();return {...value,collectionDurationMs:this.totalCollectionMs,motion:value.motion?{...value.motion,segments:this.tasks.filter(t=>t.kind==='pursuit').length}:null}}
 strategySummary(){return {schema:'omnisign.modular-calibration.summary.v1',strategy:this.strategyMetadata,coverageRules:this.experiment?{...COVERAGE_RULE,maxInterruptions:'successful-recoveries-are-not-a-failure-budget',maxElapsedMs:PROGRESSIVE_RECOVERY.maxElapsedMs}:COVERAGE_RULE,trainingHeadConditionRules:HEAD_CALIBRATION_LIMITS,parentTrainingSessionId:this.parentTrainingSessionId,status:this.phase,recovery:this.recoveryPolicy.summary(this.lastNow),headProtocol:'three-identical-noncollinear-fixed-screen-locations-per-condition',coverageScope:this.failureCoverage?'historical-before-terminal-sample-clear':'retained-compatible-training',attentionActive:this.experiment,coverage:this.failureCoverage??acceptedCoverage(this.samples,this.neutralHead,this.grid,this.bounds),temporaryEyeEvidenceCount:this.attention.temporaryCount,attention:this.terminalAttention??this.attention.summary(),attentionRejections:{...this.attentionCounts},attentionHolding:this.attentionHolding,refinements:this.refinements,interruptions:this.experiment?this.recoveryPolicy.summary(this.lastNow).guidancePresentations:this.interruptions,actualPaintRecords:this.paintCount,timing:{phaseBucketsMs:{...this.phaseTiming},usableMargin:this.usableMargin,usableBounds:this.bounds??null,stationaryMinimumMs:this.timing.collectionMs,stationaryAttemptLimitMs:this.experiment?this.stationaryAttemptMs:this.timing.collectionMs,nominalSpeedCssPx:this.motionSpeed,peakEasedSpeedCssPx:this.motionSpeed*1.5,pursuitDelayMs:this.pursuitDelayMs,delayIndependentlyValidated:false,collectionMs:this.totalCollectionMs,elapsedMs:Math.max(0,(this.endedAt??this.lastNow)-this.startAt),resting:this.resting,workingMs:this.workMs,taskWorkingMs:this.taskWorkMs,maximumWorkingMs:this.experiment?PROGRESSIVE_RECOVERY.maxWorkMs:COVERAGE_RULE.maxElapsedMs,maximumElapsedMs:this.experiment?PROGRESSIVE_RECOVERY.maxElapsedMs:COVERAGE_RULE.maxElapsedMs},availability:{...this.historicalAvailability},labelMeaning:'Actual DOM anchor commit estimate minus predeclared pursuit delay; not photon time or verified fixation.',robustness:'Head coverage is not demonstrated physical compensation or independent accuracy.'}}
}
