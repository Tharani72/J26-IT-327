import { researchResults } from '../research/results'
export type RuntimeStage = 'camera'|'inferenceStart'|'inference'|'feature'|'rawPrediction'|'stabilizedPrediction'|'cursorRender'
/** Bounded timing/state summaries only; never receives coordinates or landmarks. */
export class RuntimeMonitor {
  private times: Partial<Record<RuntimeStage,number>> = {}
  private counts: Partial<Record<RuntimeStage,number>> = {}
  private history: {stage:RuntimeStage;at:number}[]=[]
  private lastPoll:number|null=null
  private lastFailure:string|null=null
  private events: unknown[]=[]
  private enabledSince=0
  private enabled=false
  private session=''
  private state:Record<string,unknown>={}
  expected=false
  beat(stage:RuntimeStage,at=performance.now()){if(!Number.isFinite(at)||at===this.times[stage])return;this.times[stage]=at;this.counts[stage]=(this.counts[stage]??0)+1;this.history.push({stage,at});this.history=this.history.filter(e=>at-e.at<=1000).slice(-420)}
  disable(){this.enabled=false;this.expected=false;this.lastFailure=null}
  annotate(state:Record<string,unknown>){this.state={...this.state,...state}}
  configure(enabled:boolean,session:string,state:Record<string,unknown>){if(enabled&&(!this.enabled||session!==this.session))this.enabledSince=performance.now();this.enabled=enabled;this.session=session;this.state=state}
  poll(now=performance.now()){
    if(!this.enabled){this.lastPoll=now;this.lastFailure=null;return null}
    if(now-this.enabledSince<1000){this.lastPoll=now;return null}
    const gap=this.lastPoll===null?0:now-this.lastPoll;this.lastPoll=now
    const stages:RuntimeStage[]=['camera','inference','feature','rawPrediction','stabilizedPrediction',...(this.expected?['cursorRender' as const]:[])]
    const stale=stages.find(s=>this.times[s]===undefined||now-this.times[s]!>1000)
    const stage=gap>1500?'main-thread-or-background-gap':stale??null
    if(!stage){this.lastFailure=null;return null}
    if(stage===this.lastFailure)return null
    this.lastFailure=stage
    return this.capture(stage,now,gap)
  }
  capture(stage:string,now=performance.now(),gap=0){
    if(!this.enabled)return null
    const stages:RuntimeStage[]=['camera','inference','feature','rawPrediction','stabilizedPrediction','cursorRender']
    const event={schema:'omnisign.cursor.runtime.summary.v1',status:'interrupted',capturedAtMs:now,capturedAt:new Date().toISOString(),firstDetectedStage:stage,heartbeatGapMs:gap,
      lastStageTimesMs:{...this.times},stageCounts:{...this.counts},ratesHz:Object.fromEntries(stages.map(s=>[s,this.history.filter(e=>e.stage===s&&now-e.at<=1000).length])),
      ...this.state,timeSinceSuccessfulSelectionMs:typeof this.state.lastSuccessfulSelectionAtMs==='number'?Math.max(0,now-this.state.lastSuccessfulSelectionAtMs):null,interpretation:'First observed stale stage, not proof of physical root cause. Background/main-thread gaps cannot be sampled while JavaScript is blocked. No coordinates or biometric observations retained.'}
    this.events.push(event);this.events=this.events.slice(-32)
    if(this.session)researchResults.record(this.session,researchResults.snapshot().find(row=>row.sessionId===this.session)?.method??'continuousCursor','cursor-runtime','latest-failure',event)
    return event
  }
  summary(){return {schema:'omnisign.cursor.runtime.monitor.v1',monitorEnabled:this.enabled,monitorSession:this.session,lastPollMs:this.lastPoll,events:[...this.events],lastStageTimesMs:{...this.times},stageCounts:{...this.counts},...this.state}}
}
export const runtimeMonitor=new RuntimeMonitor()
