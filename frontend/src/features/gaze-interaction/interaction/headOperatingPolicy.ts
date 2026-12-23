import {sameContext,type CaptureContext} from '../contracts'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {RegressionModel} from '../regression/contracts'
import type {RegressionProfile} from '../regression/interactionFeatures'
import type {PoseDirections} from '../calibration/continuousHead'
import {toleranceReading,TOLERANCE_POLICY,type TolerancePose,type ToleranceAxis} from '../validation/toleranceProtocol'

export const NEUTRAL_OPERATING_LIMITS=Object.freeze({yaw:5,pitch:5,roll:5,horizontal:.05,vertical:.05,scale:.05})
/** Literature experimental ranges for yaw/pitch; existing H03 pilot settings for the others. NOT accuracy guarantees. */
export const ADULT_PILOT_LIMITS=Object.freeze({yaw:18,pitch:10,roll:10,horizontal:.20,vertical:.20,scale:.15})
export interface OperatingReadiness {achieved:boolean;status:string;reason:string;progress:number;correction:string;reading:TolerancePose|null;axis:ToleranceAxis|null;limit:number|null;zone?:'green'|'amber'|'red';recovering?:boolean;recoveryCandidate?:boolean;combined?:boolean;combinedEvidence?:'not-established'}
export function neutralInteractionReadiness(features:UnifiedFeatures,neutral:readonly number[]|null,referenceId:string|null,capture:CaptureContext|null,now:number,directions:PoseDirections={verified:false,yawLeft:1,pitchUp:1}):OperatingReadiness {
 return operatingReadiness(features,neutral,referenceId,capture,now,NEUTRAL_OPERATING_LIMITS,directions)
}
export function operatingReadiness(features:UnifiedFeatures,neutral:readonly number[]|null,referenceId:string|null,capture:CaptureContext|null,now:number,limits:Readonly<TolerancePose>,directions:PoseDirections):OperatingReadiness {
 const id=features.metadata.identity,head=features.groups.headPosition,pose=features.groups.headPose
 const reading=neutral?toleranceReading(features,neutral,now):null
 const reason=!id||now<id.timestampMs||now-id.timestampMs>250?'fresh-head-observation-required':!capture||!sameContext(id.context,capture)?'head-capture-context-incompatible':!referenceId||!features.metadata.reference.available||features.metadata.reference.id!==referenceId?'head-reference-incompatible':!head.valid?`headPosition:${head.reason}`:!pose.valid?`headPose:${pose.reason}`:!reading?'synchronized-neutral-relative-head-measurement-required':Object.values(reading).some(value=>!Number.isFinite(value))?'nonfinite-head-measurement':null
 if(reason)return {achieved:false,status:'tracking-unavailable',reason,progress:0,correction:'neutral',reading:null,axis:null,limit:null}
 return assessOperatingPose(reading!,limits,directions)
}
/** Shared six-axis position policy; validity/context are checked by the caller. */
export function assessOperatingPose(reading:TolerancePose,limits:Readonly<TolerancePose>,directions:PoseDirections):OperatingReadiness {
 if(!Object.values(reading).every(Number.isFinite))return {achieved:false,status:'tracking-unavailable',reason:'nonfinite-head-measurement',progress:0,correction:'neutral',reading:null,axis:null,limit:null}
 let worst=0,axis:ToleranceAxis|null=null
 for(const key of Object.keys(limits) as ToleranceAxis[]){const ratio=limits[key]>0?Math.abs(reading[key])/limits[key]:reading[key]===0?0:Infinity;if(ratio>worst){worst=ratio;axis=key}}
 const correction=!axis?'neutral':axis==='yaw'?(reading!.yaw*directions.yawLeft>0?'yaw-right':'yaw-left'):axis==='pitch'?(reading!.pitch*directions.pitchUp>0?'pitch-down':'pitch-up'):axis==='horizontal'?(reading!.horizontal>0?'translate-right':'translate-left'):axis==='vertical'?(reading!.vertical>0?'translate-up':'translate-down'):axis==='scale'?(reading!.scale>0?'farther':'closer'):'neutral'
 // Decimal ratios such as 1.05-1 differ by a few floating-point ULPs; this is not a physical tolerance margin.
 const inside=worst<=1+8*Number.EPSILON
 return {achieved:inside,status:inside?'ready':'return-neutral',reason:inside?'head-within-operating-policy':`${axis}: ${reading![axis!].toFixed(3)} exceeds +/-${limits[axis!]} ${['yaw','pitch','roll'].includes(axis!)?'degrees':'reference-relative units'}`,progress:inside?1:1/worst,correction,reading,axis,limit:axis?limits[axis]:null}
}
export function modelMovementLimits(model:RegressionModel,adultPilot:boolean):Readonly<TolerancePose>{
 const limits:TolerancePose={...NEUTRAL_OPERATING_LIMITS}
 if(!adultPilot||model.profile==='eyeOnly')return limits
 const indices:Partial<Record<ToleranceAxis,number>>=model.profile==='eyeRotation'?{yaw:10,pitch:11,roll:12}:{horizontal:10,vertical:11,scale:14,yaw:15,pitch:16,roll:17}
 for(const axis of Object.keys(indices) as ToleranceAxis[]){const index=indices[axis]!;if(model.parameters.constant[index]===false)limits[axis]=ADULT_PILOT_LIMITS[axis]}
 return Object.freeze(limits)
}
/** Read reported H03 evidence only. Never infer an interval, tune coefficients, or treat synthetic/unknown provenance as physical validation. */
export function reportedToleranceConditions(reports:readonly unknown[],model:RegressionModel,task:'navigation'|'picture',status:'supported'|'unsupported'='supported'){
 const conditions=new Set<string>()
 for(const unknownReport of reports){const report=unknownReport as any;if(report?.schema!=='omnisign.head-tolerance.summary.v1'||report.status!=='completed'||report.modelIds?.[model.profile]!==model.id||report.task!==task)continue
 for(const row of report.comparison??[]){if(row.profiles?.some((p:any)=>p.profile===model.profile&&p.gazeQuality?.status===status))conditions.add(String(row.condition))}}
 return [...conditions].sort()
}
/** Reported failures can only restrict adult pilot caps, never expand a learner envelope. */
export function empiricalPilotLimits(model:RegressionModel,reports:readonly unknown[]=[]){
 const limits:TolerancePose={...modelMovementLimits(model,true)},failures=[...new Set((['navigation','picture'] as const).flatMap(task=>reportedToleranceConditions(reports,model,task,'unsupported')))];let blocked=false
 for(const condition of failures){const [axis,text]=condition.split(':'),level=Number(text);if(axis==='combined'){blocked=true;continue}if(!(axis in limits)||!Number.isFinite(level))continue;if(level===0){blocked=true;continue}const band=['yaw','pitch','roll'].includes(axis)?TOLERANCE_POLICY.angleBand:TOLERANCE_POLICY.relativeBand;limits[axis as ToleranceAxis]=Math.min(limits[axis as ToleranceAxis],Math.max(0,Math.abs(level)-band))}
 return {limits:Object.freeze(limits),reportedFailures:failures,blocked}
}
export function headPolicySummary(model:RegressionModel,adultPilot:boolean,reportedConditions:readonly string[]=[],reports:readonly unknown[]=[]){const empirical=empiricalPilotLimits(model,reports);return {schema:'omnisign.head-operating-policy.v1',profile:model.profile,modelId:model.id,adultDeveloperOnly:adultPilot,limits:adultPilot?empirical.limits:modelMovementLimits(model,false),reportedFailures:empirical.reportedFailures,empiricalBlock:adultPilot&&empirical.blocked,movementZones:{amberBandDegrees:TOLERANCE_POLICY.angleBand,amberBandReferenceUnits:TOLERANCE_POLICY.relativeBand,redEntry:'immediate-hard-bound-or-invalid-tracking',redExit:'three-distinct-fresh-frames-spanning-200ms-inside-amber-band',combinedAccuracy:'not-established-by-individual-axis-caps'},trainingCoverage:'Nonconstant columns checked; saved records do not establish spatial/head coverage or joint-motion accuracy. Use existing H03 and targeted calibration if evidence is insufficient.',mode:adultPilot?'experimental-adult-pilot':'neutral-default',reportedConditions:[...reportedConditions],localPhysicalValidation:'not-established-by-neutral-six-flower-check',compensation:model.profile==='interaction'?'existing-22-feature-learned-eye-head-interaction-ridge':model.profile==='full'?'existing-18-feature-additive-eye-head-ridge':model.profile==='eyeRotation'?'existing-13-feature-additive-eye-rotation-ridge':'eye-only-no-head-compensation',interpretation:'Published experimental caps and H03 provisional pilot levels are not locally validated operating limits. Reported failures restrict adult caps below the failed matching band; neutral/combined failure blocks experimental activation. No interpolation from reported discrete support conditions. Nonconstant training is necessary, not accuracy proof.'}}

export type HeadPolicySummary=ReturnType<typeof headPolicySummary>
