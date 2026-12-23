import {VALIDATION_TARGETS} from '../calibration/motion'
import {sameContext} from '../contracts'
import {neutralRelativeAngles} from '../calibration/adaptiveNatural'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {PoseDirections} from '../calibration/continuousHead'
export const TOLERANCE_LEVELS={yaw:[0,5,-5,10,-10,15,-15,18,-18],pitch:[0,5,-5,10,-10],roll:[0,5,-5,10,-10],horizontal:[0,.05,-.05,.10,-.10,.15,-.15,.20,-.20],vertical:[0,.05,-.05,.10,-.10,.15,-.15,.20,-.20],scale:[0,.05,-.05,.10,-.10,.15,-.15]} as const
export type ToleranceAxis=keyof typeof TOLERANCE_LEVELS
export type TolerancePose=Record<ToleranceAxis,number>
export const ZERO_POSE:TolerancePose={yaw:0,pitch:0,roll:0,horizontal:0,vertical:0,scale:0}
export const TOLERANCE_POLICY=Object.freeze({schema:'omnisign.tolerance-policy.v1',angleBand:1,relativeBand:.015,offAxisAngle:3,offAxisRelative:.03,settlingMs:1000,collectionMs:3000,guidanceMs:20000,interactionMs:12000,activeSessionMs:2700000,elapsedSessionMs:3600000,minTrials:4,minTargets:2,minRepeats:2,minCoverageFraction:.8,minimumAvailability:.9,maxOob:.05,minimumHitRate:.9,minimumConfirmationRate:.8})
export const TASK_CRITERIA={navigation:{width:240,height:180,maxP90:90,maxJitter:30},picture:{width:180,height:180,maxP90:90,maxJitter:20}} as const
export type ToleranceTask=keyof typeof TASK_CRITERIA
export interface ToleranceStep {id:string;conditionKey:string;axis:ToleranceAxis|'combined';level:number;desired:TolerancePose;target:typeof VALIDATION_TARGETS[number];repeat:number;returnNeutral:boolean;combined:boolean}
export function tolerancePlan(axes:readonly ToleranceAxis[],combined=false):ToleranceStep[]{
 if(!axes.length||new Set(axes).size!==axes.length||axes.some(a=>!TOLERANCE_LEVELS[a]))throw Error('select-valid-distinct-axes')
 const steps:ToleranceStep[]=[]
 for(let repeat=1;repeat<=2;repeat++)for(const target of [VALIDATION_TARGETS[0],VALIDATION_TARGETS[5]])for(const axis of axes){
  const levels=repeat===1?TOLERANCE_LEVELS[axis]:[0,...TOLERANCE_LEVELS[axis].slice(1).map(n=>-n)]
  for(const level of levels){const desired={...ZERO_POSE,[axis]:level},key=`${axis}:${level}`;steps.push({id:`${key}:${target.id}:${repeat}`,conditionKey:key,axis,level,desired,target,repeat,returnNeutral:false,combined:false});if(level!==0)steps.push({id:`return:${key}:${target.id}:${repeat}`,conditionKey:`return:${key}`,axis,level:0,desired:{...ZERO_POSE},target,repeat,returnNeutral:true,combined:false})}
 }
 if(combined)for(let repeat=1;repeat<=2;repeat++)for(const target of [VALIDATION_TARGETS[0],VALIDATION_TARGETS[5]])for(const sign of [1,-1])for(const [key,values] of Object.entries({yawPitch:{yaw:5*sign,pitch:5*sign},translation:{horizontal:.05*sign,vertical:.05*sign},rollScale:{roll:5*sign,scale:.05*sign}})){
 const conditionKey=`combined:${key}:${sign}`;steps.push({id:`${conditionKey}:${target.id}:${repeat}`,conditionKey,axis:'combined',level:sign,desired:{...ZERO_POSE,...values},target,repeat,returnNeutral:false,combined:true});steps.push({id:`return:${conditionKey}:${target.id}:${repeat}`,conditionKey:`return:${conditionKey}`,axis:'combined',level:0,desired:{...ZERO_POSE},target,repeat,returnNeutral:true,combined:true})
 }
 return steps
}
export function toleranceReading(features:UnifiedFeatures,baseline:readonly number[],now:number):TolerancePose|null {
 const id=features.metadata.identity,pose=features.groups.headPose,head=features.groups.headPosition
 if(!id||now<id.timestampMs||now-id.timestampMs>250||baseline.length!==6||!baseline.every(Number.isFinite)||baseline[5]<=0)return null
 const valid=(g:typeof pose)=>g.valid&&g.synchronized&&!!g.values&&!!g.identity&&g.identity.frameId===id.frameId&&g.identity.timestampMs===id.timestampMs&&g.identity.mediaTimeSeconds===id.mediaTimeSeconds&&sameContext(g.identity.context,id.context)
 if(!valid(pose)||!valid(head))return null
 const angles=neutralRelativeAngles(baseline.slice(0,3),pose.values!)
 if(!angles)return null
 return {yaw:angles[0],pitch:angles[1],roll:angles[2],horizontal:head.values![0]-baseline[3],vertical:head.values![1]-baseline[4],scale:head.values![4]/baseline[5]-1}
}
export function toleranceAlignment(step:ToleranceStep,reading:TolerancePose|null,directions:PoseDirections){
 if(!reading)return {achieved:false,status:'tracking-unavailable',reason:'Fresh synchronized head pose and position required; inspect required landmarks including 152.',progress:0,correction:'restore-tracking'}
 const axes=Object.keys(ZERO_POSE) as ToleranceAxis[],rotation=(a:ToleranceAxis)=>['yaw','pitch','roll'].includes(a)
 if((step.desired.yaw||step.desired.pitch)&&!directions.verified)return {achieved:false,status:'direction-unverified',reason:'Facilitator must attest anatomical yaw/pitch signs before signed trials.',progress:0,correction:'confirm-direction'}
 let worst=0,correction='hold',reason='Condition reached. Hold comfortably.'
 for(const axis of axes){const target=step.desired[axis]*(axis==='yaw'?directions.yawLeft:axis==='pitch'?directions.pitchUp:1),value=reading[axis],band=target===0?(rotation(axis)?TOLERANCE_POLICY.offAxisAngle:TOLERANCE_POLICY.offAxisRelative):(rotation(axis)?TOLERANCE_POLICY.angleBand:TOLERANCE_POLICY.relativeBand),ratio=Math.abs(value-target)/band
 if(!Number.isFinite(value))return {achieved:false,status:'tracking-unavailable',reason:'Nonfinite head reading.',progress:0,correction:'restore-tracking'}
 if(ratio>worst){worst=ratio;correction=target===0?'return-neutral':value*target<0?'change-direction':Math.abs(value)<Math.abs(target)?'move-more':'move-back';reason=`${axis}: measured ${value.toFixed(3)}, required ${target.toFixed(3)} +/- ${band}. ${correction}.`}
 }
 return {achieved:worst<=1,status:worst<=1?'ready':'adjust',reason:worst<=1?'Condition reached. Hold comfortably.':reason,progress:worst<=1?1:1/(1+worst),correction:worst<=1?'hold':correction}
}
export interface ToleranceEvidence {interactionTested?:boolean;qualified:boolean;targetId:string;repeat:number;trackingAvailability:number;predictionAvailability:number;hitRate:number;p90:number|null;jitter:number|null;oob:number;dwell:boolean;confirmed:boolean;intentMarked:boolean;falseActivations:number;neutralChecksValid:boolean}
export function classifyTolerance(rows:readonly ToleranceEvidence[],task:ToleranceTask,blink=true,predictionOnly=false){
 const qualified=rows.filter(r=>r.qualified&&r.neutralChecksValid),c=TASK_CRITERIA[task],p=TOLERANCE_POLICY
 if(!rows.length)return {status:'untested' as const,reason:'No trial attempted.'}
 if(new Set(qualified.map(r=>`${r.targetId}:${r.repeat}`)).size<p.minTrials||qualified.length<p.minTrials||new Set(qualified.map(r=>r.targetId)).size<p.minTargets||new Set(qualified.map(r=>r.repeat)).size<p.minRepeats)return {status:'insufficient-evidence' as const,reason:'Four qualified trials across two targets/two repetitions, with valid neutral checks, required.'}
 const meets=qualified.every(r=>r.trackingAvailability>=p.minimumAvailability&&r.predictionAvailability>=p.minimumAvailability&&r.hitRate>=p.minimumHitRate&&r.p90!==null&&r.p90<=c.maxP90&&r.jitter!==null&&r.jitter<=c.maxJitter&&r.oob<=p.maxOob)
 if(!meets||qualified.some(r=>r.falseActivations>0))return {status:'unsupported' as const,reason:'Predeclared task metric or false-activation criterion failed in a qualified trial.'}
 if(predictionOnly)return {status:'supported' as const,reason:'Predeclared prediction criteria met in this pilot; no production permission or scientific validation.'}
 if(blink&&qualified.filter(r=>r.intentMarked).length<p.minTrials)return {status:'insufficient-evidence' as const,reason:'Operator-labelled intentional-blink attempts missing; detector events alone are insufficient.'}
 if(!blink&&qualified.filter(r=>r.interactionTested!==false).length<p.minTrials)return {status:'insufficient-evidence' as const,reason:'Isolated dwell trials were skipped before a complete observation opportunity.'}
 const rate=qualified.filter(r=>blink?r.confirmed&&r.intentMarked:r.dwell).length/qualified.length
 return {status:rate>=p.minimumConfirmationRate?'supported' as const:'unsupported' as const,reason:`Pilot shadow ${blink?'dwell+blink':'dwell'} completion rate ${rate.toFixed(2)}; no production permission or scientific validation.`}
}

/** Preview instructions use the same anatomical convention as the verified detector. */
export function toleranceCorrectionCondition(condition:string,correction:string){
 if(correction==='return-neutral')return 'neutral'
 if(!['move-back','change-direction'].includes(correction))return condition
 const opposite:Record<string,string>={'yaw-left':'yaw-right','yaw-right':'yaw-left','pitch-up':'pitch-down','pitch-down':'pitch-up','translate-left':'translate-right','translate-right':'translate-left','translate-up':'translate-down','translate-down':'translate-up',closer:'farther',farther:'closer'}
 return opposite[condition]??condition
}
