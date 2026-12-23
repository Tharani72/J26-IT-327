import type {OperatingReadiness} from './headOperatingPolicy'
import {TOLERANCE_POLICY,type ToleranceAxis,type TolerancePose} from '../validation/toleranceProtocol'
import {INTERACTION_LIMITS} from './policies'

export type MovementZone='green'|'amber'|'red'
export interface ZonedReadiness extends OperatingReadiness {zone:MovementZone;recovering:boolean;recoveryCandidate:boolean;combined:boolean;combinedEvidence:'not-established';recoveryFrames:number}
/** Entry never extends a hard bound. Exit uses existing H03 matching bands and
 * the controller's existing 3-frame / 200ms recovery, on distinct source frames.
 * recoveryCandidate lets the existing interaction recovery count these same
 * frames; movementReady still forbids activation until this zone is recovered.
 * These are engineering hysteresis settings, not new accuracy thresholds. */
export class MovementZones {
 private red=false
 private since:number|null=null
 private frames=0
 private lastIdentity:string|null=null
 private lastTimestamp=-Infinity
 reset(){this.red=false;this.since=null;this.frames=0;this.lastIdentity=null;this.lastTimestamp=-Infinity}
 update(readiness:OperatingReadiness,limits:Readonly<TolerancePose>,identity:string|null,timestamp:number):ZonedReadiness {
  const reading=readiness.reading,axes=Object.keys(limits) as ToleranceAxis[]
  const near=!!reading&&axes.some(axis=>Math.abs(reading[axis])>Math.max(0,limits[axis]-(['yaw','pitch','roll'].includes(axis)?TOLERANCE_POLICY.angleBand:TOLERANCE_POLICY.relativeBand)))
  const combined=!!reading&&axes.filter(axis=>Math.abs(reading[axis])>(['yaw','pitch','roll'].includes(axis)?TOLERANCE_POLICY.offAxisAngle:TOLERANCE_POLICY.offAxisRelative)).length>1
  const distinct=!!identity&&identity!==this.lastIdentity&&timestamp>this.lastTimestamp
  const gap=timestamp-this.lastTimestamp>INTERACTION_LIMITS.maxAgeMs
  if(distinct){this.lastIdentity=identity;this.lastTimestamp=timestamp}
  if(!readiness.achieved){this.red=true;this.since=null;this.frames=0}
  else if(this.red){
   if(near||!identity||gap){this.since=null;this.frames=0}
   if(!near&&distinct){this.since??=timestamp;this.frames++}
   if(this.frames>=3&&this.since!==null&&timestamp-this.since>=INTERACTION_LIMITS.recoveryStableMs){this.red=false;this.since=null}
  }
  const recovering=this.red&&readiness.achieved
  return {...readiness,achieved:readiness.achieved&&!this.red,zone:this.red?'red':near?'amber':'green',recovering,recoveryCandidate:recovering&&!near&&!!identity,combined,combinedEvidence:'not-established',recoveryFrames:this.frames,
   ...(recovering?{status:'recovering',reason:near?'Move slightly inside the active boundary; exact neutral is not required.':'Waiting for three distinct fresh head observations spanning 200 ms inside the recovery band.'}:near&&readiness.achieved?{status:'near-boundary',reason:'Approaching the active movement boundary; actions remain eligible when other reliability gates pass.'}:{})}
 }
}
