import {assessOperatingPose,NEUTRAL_OPERATING_LIMITS,type OperatingReadiness} from '../interaction/headOperatingPolicy'
import {POSITION_LIMITS} from './initialPosition'
import type {TolerancePose} from '../validation/toleranceProtocol'
import type {PoseDirections} from '../calibration/continuousHead'
import {correctionDirection} from './headAlignment'
/** Presentation only. All admission thresholds remain in the existing policy. */
export function alignmentCue(correction:string,directions:PoseDirections,roll:number|null=null){
 if(/^(yaw|pitch)/.test(correction)&&!directions.verified)return null
 if(correction.startsWith('roll-')&&roll===null)return {direction:correction==='roll-left'?'roll-counterclockwise':'roll-clockwise',symbol:correction==='roll-left'?'↶':'↷',kind:'roll'}
 if(roll!==null)return {direction:roll>0?'roll-counterclockwise':'roll-clockwise',symbol:roll>0?'↶':'↷',kind:'roll'}
 const direction=correctionDirection(correction,false,true),rotation=/^(yaw|pitch)/.test(correction)
 return {direction,symbol:rotation?(direction==='left'?'↶':direction==='right'?'↷':direction==='up'?'⤴':'⤵'):({left:'←',right:'→',up:'↑',down:'↓',expand:'⤢',contract:'⤡',center:'◎'} as Record<string,string>)[direction],kind:rotation?'rotation':['closer','farther'].includes(correction)?'distance':'translation'}
}
export function alignmentCues(readiness:OperatingReadiness,limits:Readonly<TolerancePose>,directions:PoseDirections){
 if(!readiness.reading||readiness.achieved)return []
 const reading=readiness.reading
 return (Object.keys(limits) as (keyof TolerancePose)[]).filter(axis=>Math.abs(reading[axis])>limits[axis]).sort((a,b)=>Math.abs(reading[b])/limits[b]-Math.abs(reading[a])/limits[a]).flatMap(axis=>{
  const isolated={yaw:0,pitch:0,roll:0,horizontal:0,vertical:0,scale:0,[axis]:reading[axis]},gate=assessOperatingPose(isolated,limits,directions),cue=alignmentCue(gate.correction,directions,axis==='roll'?reading.roll:null)
  return cue?[{...cue,axis,amount:Math.min(3,Math.max(1,Math.ceil(Math.abs(reading[axis])/Math.max(limits[axis],Number.EPSILON)-1)))}]:[]
 })
}
/** Before a reference exists, illustrate the existing absolute acquisition
 * bounds using the already-computed pose, without changing admission. */
export function initialRotationCues(pose:readonly number[]|null|undefined,directions:PoseDirections){
 if(!pose||pose.length!==3||!pose.every(Number.isFinite))return []
 const reading={yaw:pose[0],pitch:pose[1],roll:pose[2],horizontal:0,vertical:0,scale:0},limits={...NEUTRAL_OPERATING_LIMITS,yaw:POSITION_LIMITS.maxYawPitchDeg,pitch:POSITION_LIMITS.maxYawPitchDeg,roll:POSITION_LIMITS.maxRollDeg}
 const gate=assessOperatingPose(reading,limits,directions),cues=alignmentCues(gate,limits,directions)
 if(!directions.verified)for(const axis of ['yaw','pitch'] as const)if(Math.abs(reading[axis])>limits[axis])cues.push({axis,direction:axis==='yaw'?'turn-toward-front':'tip-toward-front',symbol:axis==='yaw'?'↶↷':'↕',kind:'rotation',amount:1})
 return cues
}
