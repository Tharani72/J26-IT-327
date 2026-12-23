import {MovementReadiness} from '../adventure/readiness'

/** Presentation/recovery policy only. Never makes an observation sample-eligible. */
export const PROGRESSIVE_RECOVERY = Object.freeze({quietMs:400,guidanceMs:1800,assistanceMs:15000,continuousFailureMs:45000,maxRetries:2,maxWorkMs:360000,maxElapsedMs:480000})
export type RecoveryKind='tracking'|'head'|'attention'
export type RecoveryState='normal'|'quiet'|'recovering'|'guidance'|'assistance'
export class ProgressiveRecovery {
 state:RecoveryState='normal'
 kind:RecoveryKind='tracking'
 reason:string|null=null
 private started:number|null=null
 private gate=new MovementReadiness()
 private correcting=false
 private validAt=-Infinity
 private retries=0
 private episodes=0
 private guided=0
 private recovered=0
 private lastBlocked:string|null=null
 private history:{state:RecoveryState;reason:string|null;atMs:number}[]=[]
 get active(){return this.started!==null}
 get needsAlignment(){return this.kind!=='attention'&&['guidance','assistance'].includes(this.state)}
 get needsAssistance(){return this.state==='assistance'}
 elapsed(now:number){return this.started===null?0:Math.max(0,now-this.started)}
 observe(input:{valid:boolean;kind:RecoveryKind;reason:string;key:string;frame:number;timestamp:number;now:number}){
  const valid=input.valid&&Number.isSafeInteger(input.frame)&&input.frame>=0&&Number.isFinite(input.timestamp)&&input.timestamp<=input.now&&input.now-input.timestamp<=250
  if(valid){
   this.correcting=true;this.validAt=input.timestamp
   if(!this.active)return true
   // A brief rejected observation is not a positioning exercise. Longer loss
   // uses the existing five-distinct-frame / 500 ms fresh stability proof.
   if(this.elapsed(input.now)<PROGRESSIVE_RECOVERY.quietMs||this.gate.observe(input.key,input.frame,input.timestamp,input.now,true)){
    this.recovered++;this.started=null;this.retries=0;this.reason=null;this.gate.reset();this.transition('normal',input.now);return true
   }
  }else{
   this.correcting=false;this.gate.reset();this.lastBlocked=this.reason=input.reason
   if(!this.active){this.started=input.now;this.episodes++}
   this.kind=input.kind
  }
  this.tick(input.now);return false
 }
 tick(now:number){
  if(!this.active)return
  // Do not introduce a new warning while corrected fresh frames are already
  // proving stability. An existing guide stays until that proof completes.
  if(this.correcting&&now-this.validAt<=250)return
  const age=this.elapsed(now)
  this.transition(age>=PROGRESSIVE_RECOVERY.assistanceMs?'assistance':age>=PROGRESSIVE_RECOVERY.guidanceMs?'guidance':age>=PROGRESSIVE_RECOVERY.quietMs?'recovering':'quiet',now)
 }
 retry(now:number){
  if(!this.needsAssistance||this.retries>=PROGRESSIVE_RECOVERY.maxRetries)return false
  this.retries++;this.started=now;this.correcting=false;this.gate.reset();this.transition('recovering',now);return true
 }
 reset(){this.correcting=false;this.started=null;this.state='normal';this.reason=null;this.retries=0;this.gate.reset()}
 private transition(state:RecoveryState,now:number){if(this.state===state)return;if(state==='guidance'&&this.state!=='assistance')this.guided++;this.state=state;this.history.push({state,reason:this.reason,atMs:now});if(this.history.length>32)this.history.shift()}
 summary(now:number){return {schema:'omnisign.calibration-recovery.v1',state:this.state,kind:this.kind,reason:this.reason,lastBlockedReason:this.lastBlocked,episodeElapsedMs:this.elapsed(now),episodes:this.episodes,guidancePresentations:this.guided,successfulRecoveries:this.recovered,retries:this.retries,needsAlignment:this.needsAlignment,needsAssistance:this.needsAssistance,transitions:this.history.map(v=>({...v})),limits:PROGRESSIVE_RECOVERY}}
}
