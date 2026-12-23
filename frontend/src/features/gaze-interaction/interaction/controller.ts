import { PointerStabilizer, type ScreenPoint } from './stabilization'
import { assessReliability, type Reliability, type ReliabilityInput } from './reliability'
import { IntentionalBlink, type LidEvidence } from './blink'
import { boundedPreferences, DEFAULT_PREFERENCES, dwellRequirement, INTERACTION_LIMITS as L, TASK_POLICIES, type InteractionPreferences, type TaskKind } from './policies'
import { PickPlaceActivity } from './activity'
export type FallbackInput = 'mouse' | 'touch' | 'keyboard'
export interface InteractionActivation { source: 'gaze' | 'fallback'; inputMethod: FallbackInput | 'gaze'; atMs: number; dwellMs: number | null; selectionLatencyMs?: number | null; confirmation: 'dwell' | 'pointer' | 'explicit' | 'blink' }
export interface InteractionTarget {
  id: string; task: TaskKind; developmentSafe?: () => boolean; role?: 'confirm' | 'cancel'; action: (activation: InteractionActivation) => void; cancelOnLeave?: boolean
  available: () => boolean; contains: (p: ScreenPoint) => boolean; confirmation?: 'blink' | 'dwell-only'; navigationDwellMs?: number; boundsContains?: (p: ScreenPoint) => boolean
}
export interface InteractionFrame { movementReady?: boolean; at: number; now: number; identity: string; context: string; point: ScreenPoint | null; presentationPoint?: ScreenPoint | null; input: ReliabilityInput; lids: LidEvidence | null; blinkBridge: boolean; blinkObservationEligible?: boolean }
export interface BlinkActivationAttempt {id:number;targetId:string;dwellCompleted:boolean;armedAtMs:number;baselineReady:boolean;closureDetected:boolean;durationMs:number|null;blinkAccepted:boolean;trackingRecovered:boolean;confirmationEmitted:boolean;actionExecuted:boolean;outcome:'armed'|'executed'|'cancelled'|'action-error';reason:string|null;endedAtMs:number|null}
const absent: ReliabilityInput = { tracking: false, fresh: false, compatible: false, validated: false, quality: false, eye: false, open: false, head: false, supported: false, finite: false, inBounds: false, stable: false }
export class InteractionController {
  readonly targets = new Map<string, InteractionTarget>()
  private developmentTesting=false
  private developmentPermission:()=>boolean=()=>true
  setDevelopmentTesting(enabled:boolean,permission:()=>boolean=()=>true){this.developmentPermission=permission;if(this.developmentTesting!==enabled){this.cancel('development-testing-mode-changed');this.developmentTesting=enabled}}
  private targetAvailable(target:InteractionTarget|null|undefined):target is InteractionTarget{return !!target&&target.available()&&(!this.developmentTesting||this.developmentPermission()&&target.developmentSafe?.()===true)}
  private actionExecuting=false
  private actionObservers:(()=>void)[]=[]
  /** Reporting runs after the registered callback finishes, including navigation callbacks. */
  afterAction(observer:()=>void){if(this.actionExecuting){this.actionObservers??=[];this.actionObservers.push(observer)}else observer()}
  private actionInhibitors = new Set<symbol>()
  /** Scoped research interlock. Never changes model/thresholds; even fallback callbacks are blocked. */
  inhibitActions(reason='diagnostic-shadow-no-application-actions') {
    this.actionInhibitors??=new Set();const token=Symbol(reason);this.actionInhibitors.add(token);this.cancel(reason)
    return()=>{if(!this.actionInhibitors.delete(token))return;if(!this.actionInhibitors.size&&!this.paused)this.resumeAssistance()}
  }
  get actionsInhibited(){return (this.actionInhibitors?.size??0)>0}

  filter = new PointerStabilizer()
  readonly blink = new IntentionalBlink()
  private activities = { matching: new PickPlaceActivity(), 'drag-drop': new PickPlaceActivity() }
  private activityKind: 'matching' | 'drag-drop' = 'matching'
  get activity() { return this.activities[this.activityKind] }
  setActivity(kind: 'selection' | 'matching' | 'drag-drop') { this.cancel(); this.activity.cancel(); if (kind !== 'selection') this.activityKind = kind }
  preferences: InteractionPreferences = { ...DEFAULT_PREFERENCES }
  reliability: Reliability = assessReliability(absent)
  phase = 'unavailable'; focus: string | null = null; progress = 0; point: ScreenPoint | null = null; rawPoint: ScreenPoint | null = null
  pending: { id: string; source: 'gaze' | 'fallback'; since: number } | null = null
  private assistanceRequired = false; private paused = false
  private recoveryEvents: {id:number;atMs:number;event:string;reason:string;phase:string;targetId:string|null;lastActionTarget:string|null;gates:ReliabilityInput|null;blink:ReturnType<IntentionalBlink['summary']>}[] = []
  private recoverySequence = 0
  private recordRecovery(event:string,reason:string){this.recoveryEvents??=[];this.recoverySequence??=0;this.recoveryEvents.push({id:++this.recoverySequence,atMs:this.lastNow,event,reason,phase:this.phase,targetId:this.pending?.id??this.focus,lastActionTarget:this.lastActivation?.targetId??null,gates:this.lastFrame?{...this.lastFrame.input}:null,blink:this.blink.summary()});this.recoveryEvents=this.recoveryEvents.slice(-32)}
  private context = ''; private lastIdentity = ''; private lastAt = -Infinity; private lastNow = 0
  private entered: number | null = null; private stableSince: number | null = null; private recoveredSince: number | null = null; private recoveryFrames = 0
  private lostAt: number | null = null; private cooldownUntil = 0; private locked: string | null = null
  private accidental = 0; private latencyTotal = 0; private latencyCount = 0; private confirmationTotal = 0; private confirmationCount = 0
  private counts = { attempted: 0, completed: 0, cancelled: 0, uncertain: 0, reliabilityInterruptions: 0, trackingLosses: 0, recoveries: 0, recoveryTimeouts: 0, gaze: 0, fallback: 0 }
  private distribution = { reliable: 0, limited: 0, unreliable: 0, unavailable: 0 }
  private trackingWasAvailable = false
  private lastFrame: InteractionFrame | null = null
  private pendingSelection: InteractionActivation | null = null
  private blinkValidatedAt: number | null = null
  private blinkAttempt: BlinkActivationAttempt | null = null
  private blinkAttemptSequence = 0
  private uncertainLoss = false
  private blockedObservations=0; private repeatedSelections=0; private activatedIds=new Set<string>(); private diagnosticIdentity=''; private blockedReasons:Record<string,number>={}
  private lastActivation: { targetId: string; inputMethod: InteractionActivation['inputMethod']; confirmation: InteractionActivation['confirmation']; latencyMs: number | null; atMs:number } | null = null
  /** Keep new diagnostic fields safe on an existing Vite-retained controller. */
  private prepareLifecycle(){this.blinkAttempt??=null;this.blinkAttemptSequence??=0;this.blockedObservations??=0;this.repeatedSelections??=0;this.activatedIds??=new Set();this.blockedReasons??={};this.diagnosticIdentity??=''}
  startSession(preserveBlink = false, preservePointer = false) { this.prepareLifecycle(); this.suspend('interaction-suspended',preservePointer); this.activities = { matching: new PickPlaceActivity(), 'drag-drop': new PickPlaceActivity() }; this.activityKind = 'matching'; if(!preservePointer)this.filter = new PointerStabilizer(); this.blink.beginSession(preserveBlink); this.lastActivation = null; this.blinkAttempt=null; this.blockedObservations=this.repeatedSelections=0;this.activatedIds.clear();this.blockedReasons={};this.diagnosticIdentity=''; this.latencyTotal = this.latencyCount = this.confirmationTotal = this.confirmationCount = 0; Object.keys(this.counts).forEach(k => this.counts[k as keyof typeof this.counts] = 0); Object.keys(this.distribution).forEach(k => this.distribution[k as keyof typeof this.distribution] = 0); this.lostAt = null; this.cooldownUntil = 0; this.locked = null; this.assistanceRequired = this.paused = this.trackingWasAvailable = false }
  register(target: InteractionTarget) { if (this.targets.has(target.id)) throw new Error('duplicate-interaction-target'); this.targets.set(target.id, target); return () => { this.targets.delete(target.id); if(this.locked===target.id)this.locked=null; if (this.focus === target.id) this.resetDwell(); if (this.pending?.id === target.id) this.cancel('armed-target-unregistered') } }
  /** New page: retain filter/context, but require a new stable recovery window and cooldown. */
  transitionPage(now = performance.now()) { this.cancel('page-transition'); this.recoveredSince=null;this.recoveryFrames=0;this.cooldownUntil=Math.max(this.cooldownUntil,now+this.preferences.cooldownMs);this.phase='recovering' }
  configure(preferences: Partial<InteractionPreferences>) { this.preferences = boundedPreferences({ ...this.preferences, ...preferences }); this.resetDwell(); this.cancel() }
  accidentalIndicator() { this.accidental = Math.min(3, this.accidental + 1) }
  resetPreferences() { this.accidental = 0; this.configure(DEFAULT_PREFERENCES) }
  pause() { this.paused = true; this.suspend('paused-by-user') }
  resumeAssistance() { this.recordRecovery('explicit-retry',this.reliability.reason); this.cancel('explicit-retry'); this.locked=null; this.paused = this.assistanceRequired = false; this.lostAt = null; this.recoveredSince = null; this.recoveryFrames = 0; this.resetDwell(); this.phase='recovering' }
  private resetDwell() { this.focus = null; this.progress = 0; this.entered = this.stableSince = null }
  private updateBlinkAttempt(){const a=this.blinkAttempt;if(!a||a.outcome!=='armed')return;const b=this.blink.summary();a.closureDetected ||= b.closureDetected;if(b.durationMs!==null)a.durationMs=b.durationMs;a.blinkAccepted ||= b.accepted;a.reason=this.blinkValidatedAt!==null?'waiting-for-stable-tracking-recovery':b.reason}
  expireBlink(now:number){if(this.pending&&now-this.pending.since>L.armTimeoutMs){this.lastNow=now;this.cancel(this.pending.source==='gaze'?'arm-confirmation-timeout':'explicit-confirmation-timeout');return true}return false}
  cancel(reason='cancelled') { if(this.pending)this.recordRecovery('confirmation-cancelled',reason); this.updateBlinkAttempt();if(this.pending&&this.blinkAttempt?.outcome==='armed'&&this.blinkAttempt.targetId===this.pending.id){this.blinkAttempt.outcome='cancelled';this.blinkAttempt.reason=reason;this.blinkAttempt.endedAtMs=this.lastNow} if (this.pending) this.counts.cancelled++; this.pending = null; this.pendingSelection = null; this.blinkValidatedAt = null; this.blink.cancel(); this.resetDwell(); if(this.phase==='confirmation')this.phase='recovering' }
  suspend(reason = 'interaction-suspended', preservePointer = false) { this.reliability = { ...assessReliability(absent), reason }; this.phase = 'suspended'; this.point = this.rawPoint = null; this.cancel(reason); this.activity.cancel(); if(!preservePointer)this.filter.reset(); this.recoveredSince = null; this.recoveryFrames = 0 }
  resetContext() { this.suspend('context-or-model-incompatible'); this.blink.reset(); this.context = ''; this.lastIdentity = ''; this.lastAt = -Infinity }
  /** Read-only researcher hit-test evidence uses the exact registered predicates. */
  inspectHits(point: ScreenPoint | null) { return point ? [...this.targets.values()].filter(t => this.targetAvailable(t) && t.contains(point)).map(t => t.id) : [] }
  private targetAt(raw: ScreenPoint, filtered: ScreenPoint) {
    const matches = [...this.targets.values()].filter(t => this.targetAvailable(t) && t.contains(raw) && t.contains(filtered))
    return matches.length === 1 ? matches[0] : null
  }
  private eligible(target: InteractionTarget) { return this.reliability.eligible && (this.reliability.state === 'reliable' || TASK_POLICIES[target.task].limitedAllowed) }
  ingest(frame: InteractionFrame) {
    this.prepareLifecycle();this.ingestFrame(frame);this.updateBlinkAttempt()
    const identity=`${frame.context}:${frame.identity}`
    if(identity!==this.diagnosticIdentity){this.diagnosticIdentity=identity;const reason=this.diagnostics().reason;if(reason){this.blockedObservations++;this.blockedReasons[reason]=(this.blockedReasons[reason]??0)+1}}
  }
  private ingestFrame(frame: InteractionFrame) {
    frame={...frame,input:{...frame.input,developmentTesting:this.developmentTesting&&this.developmentPermission()&&frame.input.developmentTesting===true}}
    this.lastNow = frame.now
    if (frame.context !== this.context) { this.resetContext(); this.context = frame.context }
    const duplicate = frame.identity === this.lastIdentity || frame.at <= this.lastAt
    const sourceFresh = Number.isFinite(frame.at) && frame.now >= frame.at && frame.now - frame.at <= L.maxAgeMs
    const trackingAvailable = frame.input.tracking && sourceFresh
    if (this.trackingWasAvailable && !trackingAvailable) this.counts.trackingLosses++
    this.trackingWasAvailable = trackingAvailable
    const fresh = frame.input.fresh && Number.isFinite(frame.at) && frame.now >= frame.at && frame.now - frame.at <= L.maxAgeMs
    const hadGap = frame.at - this.lastAt > L.maxAgeMs
    if (hadGap) { if(this.blinkValidatedAt!==null)this.cancel('accepted-blink-observation-gap'); this.resetDwell(); this.filter.reset(); this.recoveredSince = null; this.recoveryFrames = 0 }
    this.reliability = assessReliability({ ...frame.input, fresh })
    this.lastFrame = frame
    this.expireBlink(frame.now)

    const pendingTarget = this.pending ? this.targets.get(this.pending.id) : null
    if(this.pending?.source==='gaze'&&!this.targetAvailable(pendingTarget))this.cancel('armed-target-unavailable')
    const armed = (pendingTarget?.confirmation ?? this.preferences.confirmation) === 'blink' && !!this.pending && this.pending.source === 'gaze' && this.targetAvailable(pendingTarget) && !this.paused && !this.assistanceRequired && !this.actionsInhibited
    const armedTarget = this.pending ? this.targets.get(this.pending.id) : null

    // Recognition uses raw native eyelids; final execution still uses all action gates below.
    const rawBlinkEligible=frame.blinkObservationEligible??(frame.blinkBridge&&sourceFresh)
    const reopeningSame = !!frame.point && (!armedTarget || armedTarget.contains(frame.point)) && this.reliability.state === 'reliable'
    const inferred = this.blink.observe(frame.lids, frame.now, armed, frame.blinkObservationEligible===undefined?reopeningSame:rawBlinkEligible, rawBlinkEligible)
    if(this.actionsInhibited){this.phase='diagnostic-shadow';this.reliability={...this.reliability,eligible:false,reason:'diagnostic-shadow-no-application-actions'};this.resetDwell();return}
    if (this.paused) { this.reliability = { ...this.reliability, state: 'unavailable', eligible: false, reason: this.paused ? 'paused-by-user' : 'recovery-assistance-required' }; this.phase = this.paused ? 'suspended' : 'assistance'; this.point = this.rawPoint = null; return }
    if(this.pending?.source==='gaze'&&armedTarget?.cancelOnLeave&&frame.point&&this.reliability.eligible&&(!armedTarget.contains(frame.point)||!!frame.presentationPoint&&!armedTarget.contains(frame.presentationPoint))&&!this.blink.confirmationInProgress&&this.blinkValidatedAt===null)this.cancel('left-armed-target-before-confirmation')
    if (inferred && this.pending) {this.blinkValidatedAt = frame.lids?.timestamp ?? frame.at;this.updateBlinkAttempt()}
    if (this.blinkValidatedAt !== null && frame.now - this.blinkValidatedAt > L.recoveryStableMs + L.maxAgeMs) this.cancel('accepted-blink-recovery-expired')
    this.expireBlink(frame.now)
    if (!this.reliability.eligible) {
      const preservedClosure = armed && rawBlinkEligible && frame.input.compatible && frame.lids?.valid && (this.blink.confirmationInProgress||this.blinkValidatedAt!==null)
      if (this.lostAt === null) { this.lostAt = frame.now; this.counts.reliabilityInterruptions++; this.uncertainLoss = false }
      if (!preservedClosure && !this.uncertainLoss && (this.entered !== null || this.pending)) { this.counts.uncertain++; this.uncertainLoss = true }
      // Closed-eye bridge preserves ONLY an already armed target, never dwell or pickup/drop execution.
      if (this.pending?.source !== 'fallback' && !preservedClosure) this.cancel(`confirmation-unavailable:${this.reliability.reason}:${this.blink.summary().reason}`)
      this.point = this.rawPoint = null; this.resetDwell(); this.filter.reset(); this.recoveredSince = null; this.recoveryFrames = 0; this.phase = this.assistanceRequired?'assistance':'suspended'
      if (!this.assistanceRequired && (frame.input.validated||frame.input.developmentTesting) && frame.now - this.lostAt >= L.recoveryMs) { this.recordRecovery('assistance-entered',this.reliability.reason); this.activity.cancel(); this.cancel(`recovery-timeout:${this.reliability.reason}`); this.phase = 'assistance'; this.assistanceRequired = true; this.counts.recoveryTimeouts++ }
      if (!duplicate) { this.distribution[this.reliability.state]++; this.lastIdentity = frame.identity; this.lastAt = frame.at }
      return
    }
    if (duplicate) return
    this.lastIdentity = frame.identity; this.lastAt = frame.at; this.distribution[this.reliability.state]++
    if (!frame.point) return
    this.rawPoint = { ...frame.point }; this.point = frame.presentationPoint === undefined ? this.filter.update(frame.point, frame.at) : frame.presentationPoint
    this.recoveredSince ??= frame.at; this.recoveryFrames++
    if (this.recoveryFrames < 3 || frame.at - this.recoveredSince < L.recoveryStableMs || frame.movementReady === false) { this.phase = 'recovering'; return }
    if (this.lostAt !== null) { this.recordRecovery('tracking-recovered',this.assistanceRequired?'assistance-cleared-after-stable-recovery':'fresh-stable-recovery'); this.counts.recoveries++; this.lostAt = null }
    this.assistanceRequired=false
    const target = this.point ? this.targetAt(frame.point, this.point) : null
    if (this.blinkValidatedAt !== null && this.pending) {
      if (target?.id === this.pending.id && this.eligible(target)) {if(this.blinkAttempt)this.blinkAttempt.trackingRecovered=true;this.confirm('gaze', frame.now, 'blink')}
      else this.cancel(target?.id===this.pending.id?'recovery-task-reliability-insufficient':'recovery-target-mismatch')
      return
    }
    const lockedTarget=this.locked?this.targets.get(this.locked):null
    const containsLocked=lockedTarget && ((point:ScreenPoint)=>(lockedTarget.boundsContains??lockedTarget.contains).call(lockedTarget,point))
    if(this.locked && (!lockedTarget || containsLocked && !containsLocked(frame.point) && !containsLocked(this.point!)))this.locked=null
    if (!target || !this.eligible(target)) { this.resetDwell(); this.phase = this.pending ? 'confirmation' : 'hover'; return }
    if (this.pending && (this.pending.id===target.id || !target.role)) { this.resetDwell(); this.phase = 'confirmation'; return }
    if (frame.now < this.cooldownUntil || this.locked === target.id) { this.phase = frame.now < this.cooldownUntil ? 'cooldown' : 'awaiting-reentry'; this.resetDwell(); return }
    if (this.focus !== target.id) { this.resetDwell(); this.focus = target.id; this.entered = frame.at; this.phase = 'focus'; return }
    const elapsed = frame.at - this.entered!
    const required = dwellRequirement(target.task === 'navigation' && target.navigationDwellMs !== undefined ? { ...this.preferences, dwellMs: Math.max(700,Math.min(2000,target.navigationDwellMs)) } : this.preferences, target.task, this.reliability.state === 'limited', this.accidental)
    this.progress = Math.max(0, Math.min(1, (elapsed - L.acquisitionMs) / required)); this.phase = 'dwelling'
    if (this.progress >= 1 && this.request(target.id, 'gaze', frame.now)) { this.latencyTotal += elapsed; this.latencyCount++ }
  }
  request(id: string, source: 'gaze' | 'fallback', now = this.lastNow, inputMethod: FallbackInput = 'mouse') {
    if (this.actionsInhibited || !Number.isFinite(now) || now < 0) return false
    const target = this.targets.get(id)
    if (!this.targetAvailable(target) || source === 'gaze' && (this.lastFrame?.movementReady===false || !this.eligible(target) || !this.lastFrame || now < this.lastFrame.at || now - this.lastFrame.at > L.maxAgeMs)) return false
    if(source==='fallback'&&target.role!=='confirm'&&this.pending)this.cancel('manual-input-superseded-confirmation')
    const blinkRequired = source === 'gaze' && (target.confirmation ?? this.preferences.confirmation) === 'blink'
    if (target.role === 'cancel' && !blinkRequired) { this.cancel(); this.activity.cancel(); target.action({ source, inputMethod: source === 'gaze' ? 'gaze' : inputMethod, atMs: now, dwellMs: null, confirmation: source === 'gaze' ? 'dwell' : 'pointer' }); return true }
    if(target.role==='cancel'&&blinkRequired&&this.pending&&this.pending.id!==id)this.cancel('cancel-control-requested')
    if (this.paused || source === 'gaze' && (now < this.cooldownUntil || this.locked === id)) return false
    if (target.role === 'confirm') return this.confirm(source, now, 'explicit', inputMethod)
    if (this.pending) return false
    if (source === 'gaze' && blinkRequired && !this.blink.ready) return false
    this.counts.attempted++; this.counts[source]++
    const activation: InteractionActivation = { source, inputMethod: source === 'gaze' ? 'gaze' : inputMethod, atMs: now, dwellMs: source === 'gaze' && this.entered !== null ? now - this.entered : null, confirmation: source === 'gaze' ? 'dwell' : 'pointer' }
    // Pending confirmation already blocks a second request. Re-entry locking
    // starts only after an actual activation, so cancelled gestures can recover.
    this.resetDwell()
    if (TASK_POLICIES[target.task].confirmation || blinkRequired) { this.pending = { id, source, since: now }; this.pendingSelection = activation; if(source==='gaze'&&blinkRequired){this.prepareLifecycle();this.blink.beginAttempt();this.blinkAttempt={id:++this.blinkAttemptSequence,targetId:id,dwellCompleted:true,armedAtMs:now,baselineReady:this.blink.ready,closureDetected:false,durationMs:null,blinkAccepted:false,trackingRecovered:false,confirmationEmitted:false,actionExecuted:false,outcome:'armed',reason:'armed-waiting-for-closure',endedAtMs:null}} this.phase = 'confirmation'; return true }
    return this.commit(target, now, activation)
  }
  confirm(source: 'gaze' | 'fallback', now = this.lastNow, confirmation: 'explicit' | 'blink' = 'explicit', inputMethod: FallbackInput = 'mouse') {
    if (this.actionsInhibited || !Number.isFinite(now) || now < 0) return false
    const pending = this.pending, target = pending && this.targets.get(pending.id)
    if (!pending || !this.targetAvailable(target) || now - pending.since > L.armTimeoutMs) { this.cancel(); return false }
    if (pending.source === 'gaze' && (this.lastFrame?.movementReady===false || !this.eligible(target) || !this.lastFrame || now - this.lastFrame.at > L.maxAgeMs)) return false
    if(pending.source==='gaze'&&source==='gaze'&&(target.confirmation??this.preferences.confirmation)==='blink'&&(confirmation!=='blink'||this.blinkValidatedAt===null))return false
    const activation = this.pendingSelection
    if (!activation) return false
    if(this.blinkAttempt?.targetId===pending.id)this.blinkAttempt.confirmationEmitted=true
    this.confirmationTotal += now - pending.since; this.confirmationCount++; this.pending = null; this.pendingSelection = null
    this.blinkValidatedAt = null
    return this.commit(target, now, { ...activation, atMs: now, selectionLatencyMs: activation.dwellMs === null ? null : activation.dwellMs + now - pending.since, inputMethod: source === 'gaze' ? 'gaze' : inputMethod, confirmation })
  }
  private commit(target: InteractionTarget, now: number, activation: InteractionActivation) { if(!this.targetAvailable(target))return false;this.lastActivation = { targetId: target.id, inputMethod: activation.inputMethod, confirmation: activation.confirmation, latencyMs: activation.selectionLatencyMs ?? activation.dwellMs, atMs:now }; this.pending=null;this.pendingSelection=null;this.blinkValidatedAt=null;this.blink.cancel();if(this.activatedIds.has(target.id))this.repeatedSelections++;this.activatedIds.add(target.id); this.counts.completed++; this.cooldownUntil = now + this.preferences.cooldownMs; this.locked = target.id; this.phase = 'cooldown'; this.resetDwell(); const attempt=this.blinkAttempt?.targetId===target.id&&this.blinkAttempt.outcome==='armed'?this.blinkAttempt:null;this.actionExecuting=true;try{if(target.role==='cancel')this.activity.cancel();target.action(activation);if(attempt){attempt.actionExecuted=true;attempt.outcome='executed';attempt.reason=null;attempt.endedAtMs=now}}catch(error){if(attempt){attempt.outcome='action-error';attempt.reason='registered-action-threw';attempt.endedAtMs=now}throw error}finally{this.actionExecuting=false;const observers=this.actionObservers??[];this.actionObservers=[];for(const observer of observers)observer()} return true }
  diagnostics() {
    const now=this.lastNow, cooldownRemainingMs=Math.max(0,this.cooldownUntil-now)
    const hit=this.point&&this.rawPoint?this.targetAt(this.rawPoint,this.point):null
    const rawHits=this.inspectHits(this.rawPoint), filteredHits=this.inspectHits(this.point)
    const reason=!this.reliability.eligible?this.reliability.reason:this.pending?(this.confirmationRecoveryActive()?'blink-awaiting-valid-recovery':this.pending.source==='fallback'?'explicit-confirmation-required':'armed-awaiting-intentional-blink'):cooldownRemainingMs>0?'cooldown-active':hit?.id===this.locked?'deliberate-target-reentry-required':this.phase==='recovering'?'fresh-stable-recovery-required':!hit?rawHits.length>1||filteredHits.length>1?'ambiguous-target-overlap':rawHits.length&&filteredHits.length?'raw-and-stabilized-target-disagree':rawHits.length&&!filteredHits.length?'stabilized-pointer-not-inside-raw-target':filteredHits.length&&!rawHits.length?'raw-prediction-outside-visible-pointer-target':'no-unique-common-raw-and-stabilized-hit':!this.eligible(hit)?'task-requires-reliable-input':(hit.confirmation??this.preferences.confirmation)==='blink'&&!this.blink.ready?'blink-baseline-not-ready':this.focus?'dwell-in-progress':'focus-acquisition-required'
    return { recoveryEvents:[...(this.recoveryEvents??[])], blinkActivation:this.blinkAttempt?{...this.blinkAttempt}:null,blinkReason:this.blink.summary().reason,canAccumulateDwell:!!hit&&this.eligible(hit)&&!this.pending&&cooldownRemainingMs===0&&hit.id!==this.locked&&this.phase!=='recovering', actionableCss:this.reliability.eligible&&hit&&this.eligible(hit)?this.point:null,rawHitTargets:rawHits,stabilizedHitTargets:filteredHits,lockedTarget:this.locked,cooldownRemainingMs,cooldownActive:cooldownRemainingMs>0,reason,armedRemainingMs:this.pending?Math.max(0,L.armTimeoutMs-(now-this.pending.since)):0,registeredTargets:this.targets.size }
  }
  private confirmationRecoveryActive(){return this.blinkValidatedAt!==null}
  snapshot() { this.prepareLifecycle();return { recoveryEvents:[...(this.recoveryEvents??[])], blinkActivation:this.blinkAttempt?{...this.blinkAttempt}:null,generatedAtMs:this.lastNow, diagnostics:this.diagnostics(), phase: this.phase, reliability: this.reliability, focus: this.focus, progress: this.progress, point: this.point, rawPoint: this.rawPoint, pending: this.pending, confirmationRecovery: this.blinkValidatedAt === null ? null : 'awaiting-stable-recovery', lastActivation: this.lastActivation, preferences: { ...this.preferences }, blink: this.blink.summary(), activity: this.activity.snapshot() } }
  report(status: string) { this.prepareLifecycle();const outcome = (a: PickPlaceActivity) => ({ correct: a.correct, incorrect: a.incorrect, cancelled: a.cancelled, completedPairs: a.completed.size }); return { recoveryEvents:[...(this.recoveryEvents??[])], schema: 'omnisign.interaction.summary.v1', status,developmentTesting:this.developmentTesting,accuracyValidated:this.developmentTesting?false:!!this.lastFrame?.input.validated, blinkActivation:this.blinkAttempt?{...this.blinkAttempt}:null, selectionLifecycle:{successful:this.counts.completed,blockedObservations:this.blockedObservations,cancelled:this.counts.cancelled,repeatedSelections:this.repeatedSelections,blockedReasons:{...this.blockedReasons},interpretation:'Blocked input identities include cooldown/reentry waits and missing-data watchdog identities; not accuracy failures.'}, counts: { ...this.counts }, reliabilityDistribution: { ...this.distribution }, preferences: { ...this.preferences }, accidentalIndicators: this.accidental, meanDwellCompletionMs: this.latencyCount ? this.latencyTotal / this.latencyCount : null, dwellCompletedCount: this.latencyCount, meanArmToConfirmationMs: this.confirmationCount ? this.confirmationTotal / this.confirmationCount : null, confirmedActions: this.confirmationCount, blink: this.blink.summary(), activity: outcome(this.activity), matchingOutcomes: outcome(this.activities.matching), pickPlaceOutcomes: outcome(this.activities['drag-drop']), stabilization: this.filter.summary(), interpretation: 'Provisional supervised interaction. Dwell latency is first target frame to selection, excluding explicit confirmation. Step RMS includes intended motion; not gaze accuracy. Tracking uncertainty is not an academic error. Completed status means the practice session ended normally, not learner mastery. No raw biometric data retained.' } }
}
