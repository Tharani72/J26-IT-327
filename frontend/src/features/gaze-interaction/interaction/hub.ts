import {MovementZones} from './movementZones'
import {NEUTRAL_OPERATING_LIMITS} from './headOperatingPolicy'
import type {TolerancePose} from '../validation/toleranceProtocol'
import {sameContext,type CaptureContext} from '../contracts'
import { CursorDelivery } from '../live/cursorDelivery'
import { runtimeMonitor } from '../live/runtimeMonitor'
import { PointerStabilizer } from './stabilization'
import { IntentionalBlink } from './blink'
import { activeGazeEngine, type LiveGazeController } from '../live/liveGaze'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import { researchResults } from '../research/results'
import { validationQuality } from './reliability'
import { InteractionController } from './controller'
import type { LidEvidence } from './blink'
export interface InteractionTrace { identity: string | null; at: number; raw: { x: number; y: number } | null; tracking: boolean; fresh: boolean; model: string | null; reasons: string[] }
export type InteractionDestination = 'practice' | 'pictures' | 'picture-debug' | 'cursor-test'
export interface PracticeProof {
  developmentTesting?: {scope:'practice-and-picture';accuracyValidated:false;enabled:()=>boolean}
  captureContext?: CaptureContext
  owner: LiveGazeController; sessionId: string; viewportId: string; revision: number; width: number; height: number
  referenceId: string | null; validated: boolean; p90Fraction: number | null; oobRate: number | null
  movementGuide?: {neutral:readonly number[];directions:import('../calibration/continuousHead').PoseDirections}
  movementPolicyId?: string
  blinkContextId?: string
  movementPolicySummary?: unknown
  movementReadiness?: (features:UnifiedFeatures,now:number)=>import('./headOperatingPolicy').OperatingReadiness
  headSupportReason?: (features: UnifiedFeatures, now: number) => string
  supportsHead: (features: UnifiedFeatures, now: number) => boolean
}
/** One document-wide interaction owner. Consumes existing predictions; never calls inference or predict. */
export class InteractionHub {
  private movementZones = new MovementZones()
  private watchTimer: ReturnType<typeof setInterval> | null = null
  private capturedBlinkFailure: string | null = null
  private capturedRecoveryEvent = 0
  private captureBlinkFailure(now:number){
    const state=this.controller.snapshot(),a=state.blinkActivation
    for(const event of state.recoveryEvents){if(event.id>(this.capturedRecoveryEvent??0)){this.capturedRecoveryEvent=event.id;runtimeMonitor.annotate({interactionRecovery:event,interactionRecoveryHistory:state.recoveryEvents});runtimeMonitor.capture('interaction-state-transition',now)}}
    if(state.progress>=1&&state.diagnostics.reason==='blink-baseline-not-ready'){
      const key=`baseline:${state.focus}:${state.blink.state}`;if(this.capturedBlinkFailure===key)return;this.capturedBlinkFailure=key
      runtimeMonitor.annotate({blinkActivation:{targetId:state.focus,dwellCompleted:true,baselineReady:false,actionExecuted:false,reason:state.blink.state}});runtimeMonitor.capture('blink-baseline-blocked',now);return
    }
    if(!a||!['cancelled','action-error'].includes(a.outcome))return
    const key=`${a.id}:${a.armedAtMs}:${a.reason}`;if(this.capturedBlinkFailure===key)return;this.capturedBlinkFailure=key
    runtimeMonitor.annotate({blinkActivation:a,blinkDetection:state.blink});runtimeMonitor.capture('blink-activation-not-executed',now)
  }
  private cursorWasVisible = false
  private startWatchdog(){
    if(this.watchTimer)return
    this.watchTimer=setInterval(()=>{
      const now=performance.now(),live=activeGazeEngine.snapshot()?.snapshot(now),visible=!!this.cursorSnapshot().point
      runtimeMonitor.annotate({modelValidity:live?.phase??'no-engine',modelReason:live?.reason??null,observationAgeMs:live?.observationAgeMs??null})
      const expired=this.controller.expireBlink(now);this.captureBlinkFailure(now)
      runtimeMonitor.poll(now)
      if(expired||!visible&&this.cursorWasVisible)this.publish()
      this.cursorWasVisible=visible
    },100)
  }
  cursor = new CursorDelivery()
  runtimeSummary(){return runtimeMonitor.summary()}
  cursorSnapshot() { return (this.cursor ??= new CursorDelivery()).snapshot(performance.now()) }
  controller = new InteractionController()
  private listeners = new Set<() => void>()
  private value = this.controller.snapshot()
  private proof: PracticeProof | null = null
  private practiceEntry: ((destination: InteractionDestination) => boolean) | null = null
  private operation: { id: string; session: string; method?: string;developmentTesting:boolean } | null = null
  private lastSaveAt = -Infinity
  private supportedAt = -Infinity
  private supportHead: { position: readonly number[]; pose: readonly number[] } | null = null
  selectionEvidence: Record<string,unknown> | null = null
  firstSelectionBlock: Record<string,unknown> | null = null
  lastSelectionBlock: Record<string,unknown> | null = null
  private blockedSince: number | null = null
  private capturedBlock: string | null = null
  selectionReport(){return {schema:'omnisign.card-selection.diagnosis.v1',recoveryEvents:this.controller.snapshot().recoveryEvents,current:this.selectionEvidence,initialBlock:this.firstSelectionBlock,lastBlocked:this.lastSelectionBlock,blinkActivation:this.controller.snapshot().blinkActivation,blink:this.controller.snapshot().blink,lifecycle:this.controller.report('incomplete').selectionLifecycle}}
  trace: InteractionTrace | null = null
  private sourceVelocity = 0
  private previous: { x: number; y: number; at: number } | null = null
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  snapshot = () => this.value
  registerPracticeEntry(open: (destination: InteractionDestination) => boolean) { this.practiceEntry = open; return () => { if (this.practiceEntry === open) this.practiceEntry = null } }
  /** The owning calibration surface revalidates its real context before reuse. */
  openCompatiblePractice(destination: InteractionDestination = 'practice') { return this.practiceEntry?.(destination) === true }
  currentCalibrationSessionId() { return this.hasInteractionModel() ? this.proof?.sessionId ?? null : null }
  /** Measurement permission is separate from action permission; quality failures remain action-blocked. */
  canMeasureModel(now = performance.now()) {
    const p = this.proof, owner = activeGazeEngine.snapshot(), live = owner?.snapshot(now)
    return !!p && owner === p.owner && p.validated && !!live && !['stopped', 'invalidated'].includes(live.phase)
      && live.viewportId === p.viewportId && live.viewportRevision === p.revision
  }
  measurementSessionId() { return this.canMeasureModel() ? this.proof?.sessionId ?? null : null }
  hasCompatibleModel(now = performance.now()) {
    const p = this.proof, owner = activeGazeEngine.snapshot(), live = owner?.snapshot(now)
    return !!p && owner === p.owner && p.validated && validationQuality(p.p90Fraction, p.oobRate)
      && live?.phase !== 'invalidated' && live?.phase !== 'stopped'
      && live?.viewportId === p.viewportId && live.viewportRevision === p.revision
  }
  isDevelopmentTesting(){const p=this.proof;return !!p?.developmentTesting&&p.developmentTesting.scope==='practice-and-picture'&&p.developmentTesting.accuracyValidated===false&&p.developmentTesting.enabled()&&activeGazeEngine.snapshot()===p.owner}
  /** Context-compatible adult sandbox only; never used as a research-quality proof. */
  hasInteractionModel(now=performance.now()){
    if(this.hasCompatibleModel(now))return true
    const p=this.proof,live=p?.owner.snapshot(now)
    return this.isDevelopmentTesting()&&!!p&&!!live&&!['stopped','invalidated'].includes(live.phase)&&live.viewportId===p.viewportId&&live.viewportRevision===p.revision
  }
  headRecoveryActive(){const gates=this.selectionEvidence?.gates as {tracking?:boolean;compatible?:boolean;supported?:boolean}|undefined,state=this.selectionEvidence?.movementState as {zone?:string}|null;return !!this.proof?.movementReadiness&&gates?.tracking===true&&gates.compatible===true&&(gates.supported===false||state?.zone==='red')}
  movementGuidance(features:UnifiedFeatures,now:number){
    const raw=this.proof?.movementReadiness?.(features,now);if(!raw)return null
    const id=features.metadata.identity,limits=(this.proof?.movementPolicySummary as {limits?:TolerancePose}|undefined)?.limits??NEUTRAL_OPERATING_LIMITS
    return (this.movementZones??=new MovementZones()).update(raw,limits,id?`${id.sessionId}:${id.revision}:${id.frameId}:${id.timestampMs}`:null,id?.timestampMs??now)
  }
  movementGuide(){return this.proof?.movementGuide??null}
  movementPolicy(){return this.proof?.movementPolicySummary??null}
  diagnostics() { const live = activeGazeEngine.snapshot()?.snapshot(performance.now()); return { authorized: !!this.proof, ownerMatches: !!this.proof && this.proof.owner === activeGazeEngine.snapshot(), expectedViewport: this.proof?.viewportId ?? null, currentViewport: live?.viewportId ?? null, expectedRevision: this.proof?.revision ?? null, currentRevision: live?.viewportRevision ?? null, enginePhase: live?.phase ?? 'not-started', engineReason: live?.reason ?? 'no-engine', qualityAllowed: !!this.proof && validationQuality(this.proof.p90Fraction, this.proof.oobRate) } }
  publish() { this.value = this.controller.snapshot(); this.listeners.forEach(fn => fn()) }
  authorize(proof: PracticeProof) { this.controller.setDevelopmentTesting(!!proof.developmentTesting,()=>this.isDevelopmentTesting());this.startWatchdog(); if (this.proof?.owner === proof.owner && this.proof.viewportId === proof.viewportId && this.proof.revision === proof.revision && this.proof.referenceId === proof.referenceId) {const changed=this.proof.movementPolicyId!==proof.movementPolicyId;if(changed){(this.movementZones??=new MovementZones()).reset();this.controller.cancel('movement-policy-changed');this.previous=null;this.supportHead=null;this.supportedAt=-Infinity}this.proof={...proof,...(proof.captureContext?{captureContext:{...proof.captureContext}}:{})};if(changed)this.publish();return;} (this.movementZones??=new MovementZones()).reset();this.proof = proof; this.previous = null; this.supportedAt = -Infinity; this.supportHead = null; this.controller.resetContext(); this.publish() }
  revoke(owner?: LiveGazeController) { if (owner && this.proof?.owner !== owner) return; if(this.proof){const state=this.proof.owner.snapshot(performance.now());runtimeMonitor.annotate({modelValidity:state.phase,modelReason:state.reason,coordinateContextValid:false});runtimeMonitor.capture('model-stopped-or-invalidated');runtimeMonitor.disable()} if(this.watchTimer){clearInterval(this.watchTimer);this.watchTimer=null} (this.movementZones??=new MovementZones()).reset();this.proof = null;this.controller.setDevelopmentTesting(false); this.cursor?.clear(); this.previous = null; this.supportHead = null; this.supportedAt = -Infinity; this.controller.resetContext(); this.publish() }
  begin(sessionId?: string, method = 'handsFreePractice', preserveBlink = false) { if (this.operation) this.end('interrupted'); const id = crypto.randomUUID(); this.operation = { id, session: sessionId ?? this.proof?.sessionId ?? `interaction-${id}`, method,developmentTesting:this.isDevelopmentTesting() }; this.controller.startSession(preserveBlink && this.hasInteractionModel(), this.hasInteractionModel()); this.controller.transitionPage(); this.save('incomplete'); this.publish() }
  end(status: 'completed' | 'cancelled' | 'interrupted') { this.save(status); this.operation = null; this.controller.suspend('interaction-suspended',this.hasInteractionModel()); this.publish() }
  save(status = 'incomplete') { const operation=this.operation;if(operation)this.controller.afterAction(()=>researchResults.record(operation.session, researchResults.snapshot().find(s => s.sessionId === operation.session)?.method ?? operation.method ?? 'handsFreePractice', 'interaction', operation.id, {...this.controller.report(status),developmentTesting:operation.developmentTesting,accuracyValidated:operation.developmentTesting?false:this.controller.report(status).accuracyValidated})) }
  ingest(features: UnifiedFeatures, tracking: boolean, lids: LidEvidence | null, now: number) {
    if(this.proof)this.startWatchdog()
    const proof = this.proof, owner = activeGazeEngine.snapshot(), live = owner?.snapshot(now), identity = features.metadata.identity
    const rawCaptureMatches=!!lids?.context&&!!proof?.captureContext&&sameContext(lids.context,proof.captureContext)
    const legacyLidMatch=!!lids&&!lids.context&&!!identity&&lids.frame===identity.frameId&&lids.timestamp===identity.timestampMs
    const synchronizedLids=lids&&(rawCaptureMatches||legacyLidMatch)?lids:null
    const rawBlinkEligible=!!synchronizedLids&&tracking&&!!proof&&owner===proof.owner&&live?.phase!=='invalidated'&&live?.phase!=='stopped'
      &&live?.viewportId===proof.viewportId&&live.viewportRevision===proof.revision
      &&Number.isSafeInteger(synchronizedLids.frame)&&synchronizedLids.frame>=0&&Number.isFinite(synchronizedLids.timestamp)&&now>=synchronizedLids.timestamp&&now-synchronizedLids.timestamp<=250
    const predicted = live?.prediction?.inputIdentity
    const modelCompatible = !!proof && owner === proof.owner && live?.viewportId === proof.viewportId && live.viewportRevision === proof.revision
      && features.metadata.reference.id === proof.referenceId
    const compatible = modelCompatible && features.metadata.reference.available
    const matched = !!identity && !!predicted && identity.frameId === predicted.frameId && identity.timestampMs === predicted.timestampMs && identity.sessionId === predicted.sessionId && identity.revision === predicted.revision
    const point = live?.raw && proof ? { x: live.raw.x * proof.width, y: live.raw.y * proof.height } : null
    const finite = !!point && [point.x, point.y].every(Number.isFinite)
    const inBounds = !!live?.raw && live.raw.x >= 0 && live.raw.x <= 1 && live.raw.y >= 0 && live.raw.y <= 1
    const at = identity?.timestampMs ?? now
    if (!this.previous) this.sourceVelocity = 0
    if (point && this.previous && at > this.previous.at) this.sourceVelocity = at - this.previous.at > 250 ? 0 : Math.hypot(point.x - this.previous.x, point.y - this.previous.y) / (at - this.previous.at)
    const velocity = this.sourceVelocity ?? 0
    if (point && (!this.previous || at > this.previous.at)) this.previous = { ...point, at }
    const head = features.groups.headPosition.valid && features.groups.headPose.valid
    const movement=this.movementGuidance(features,now)
    const supported = !!proof?.supportsHead(features, now)&&(!movement||movement.achieved||movement.recoveryCandidate===true)
    if (supported && head && features.groups.headPosition.values && features.groups.headPose.values) { this.supportedAt = at; this.supportHead = { position: features.groups.headPosition.values, pose: features.groups.headPose.values } }
    const near = (current: readonly number[] | null, previous: readonly number[], limit: number) => !!current && current.length === previous.length && current.every((v, i) => Number.isFinite(v) && Math.abs(v - previous[i]) <= limit)
    const bridgeSupported = supported || !!this.supportHead && now - this.supportedAt <= 750 && near(features.groups.headPosition.values, this.supportHead.position, .05) && near(features.groups.headPose.values, this.supportHead.pose, 3)
    const fresh = matched && now >= at && now - at <= 250 && live?.phase === 'available'
    this.cursor ??= new CursorDelivery()
    const cursorContext=proof?`${proof.sessionId}:${proof.viewportId}:${proof.revision}:${proof.referenceId}:${live?.modelId}`:'no-model'
    this.cursor.update(cursorContext,point,at,now,modelCompatible&&fresh&&finite&&inBounds)
    this.controller.ingest({ at, now, context: proof ? `${proof.sessionId}:${proof.viewportId}:${proof.revision}:${proof.referenceId}:${proof.blinkContextId??live?.modelId}` : 'no-authorized-model', identity: identity ? `${identity.sessionId}:${identity.revision}:${identity.frameId}:${at}` : `none:${now}`, point, presentationPoint:this.cursor.snapshot(now).point,
      input: { compatible,developmentTesting:this.isDevelopmentTesting(), validated: !!proof?.validated, quality: !!proof && validationQuality(proof.p90Fraction, proof.oobRate), tracking: tracking && !!identity && features.metadata.reason !== 'no-face',
        fresh: matched && now >= at && now - at <= 250 && live?.phase === 'available', eye: features.groups.eye.valid, open: features.metadata.openEyeGuard,
        head, supported, finite, inBounds, stable: velocity <= .5 }, lids: synchronizedLids,blinkObservationEligible:rawBlinkEligible,movementReady:movement?.achieved??true,
      blinkBridge: compatible && tracking && head && bridgeSupported && !!identity && now >= at && now - at <= 250 })
    const visibleTargets=[...this.controller.targets.values()].filter(t=>t.available())
    this.selectionEvidence={atMs:now,frameId:identity?.frameId??null,modelId:live?.modelId??null,profile:live?.profile??null,modelPhase:live?.phase??null,modelReason:live?.reason??null,
      blinkInput:{rawCaptureMatches,rawBlinkEligible,nativeAgeMs:lids?Math.max(0,now-lids.timestamp):null,lidFrameId:synchronizedLids?.frame??null,lidReason:lids?.reason??null,legacyHeadBridge:compatible&&tracking&&head&&bridgeSupported},developmentTesting:this.isDevelopmentTesting(),accuracyValidated:!this.isDevelopmentTesting()&&!!proof?.validated,gates:{compatible,developmentTesting:this.isDevelopmentTesting(),validated:!!proof?.validated,quality:!!proof&&validationQuality(proof.p90Fraction,proof.oobRate),tracking:tracking&&!!identity&&features.metadata.reason!=='no-face',fresh,eye:features.groups.eye.valid,open:features.metadata.openEyeGuard,head,supported,finite,inBounds,stable:velocity<=.5},
      movementState:movement?{zone:movement.zone,reason:movement.reason,recovering:movement.recovering,combined:movement.combined,combinedEvidence:movement.combinedEvidence}:null,movementPolicy:this.proof?.movementPolicySummary??null,headSupportReason:!supported||movement&&!movement.achieved?movement?.reason??proof?.headSupportReason?.(features,now)??'No compatible demonstrated head support':null,
      componentReasons:Object.fromEntries(Object.entries(features.groups).map(([key,g])=>[key,g.reason])),reliability:this.controller.reliability,phase:this.controller.phase,blocker:this.controller.diagnostics().reason,
      targets:visibleTargets.map(t=>({id:t.id,task:t.task,confirmation:t.confirmation??this.controller.preferences.confirmation,rawHit:!!point&&t.contains(point),cursorHit:!!this.cursor.snapshot(now).point&&t.contains(this.cursor.snapshot(now).point!)}))}
    if(visibleTargets.length&&!this.controller.reliability.eligible){
      if(this.blockedSince===null)this.firstSelectionBlock=this.selectionEvidence;this.blockedSince??=now;this.lastSelectionBlock=this.selectionEvidence
      if(fresh&&now-this.blockedSince>=2000&&this.capturedBlock!==this.controller.reliability.reason){runtimeMonitor.annotate({selectionBlock:this.lastSelectionBlock});runtimeMonitor.capture('selection-eligibility-blocked',now);this.capturedBlock=this.controller.reliability.reason}
    }else{this.blockedSince=null;this.capturedBlock=null}
    if(fresh&&finite)runtimeMonitor.beat('rawPrediction',at)
    if(this.cursor.snapshot(now).point)runtimeMonitor.beat('stabilizedPrediction',at)
    this.captureBlinkFailure(now)
    const lastSelectionAt=this.controller.snapshot().lastActivation?.atMs
    runtimeMonitor.configure(!!owner&&!!proof,proof?.sessionId??'',{featureFrameId:identity?.frameId??null,predictionFrameId:predicted?.frameId??null,modelId:live?.modelId??null,modelValidity:live?.phase??'no-engine',modelReason:live?.reason??null,predictionRateHz:live?.predictionRateHz??0,processingDurationMs:live?.processingDurationMs??null,coordinateContextValid:modelCompatible,actionContextEligible:compatible,reliability:this.controller.reliability,interactionPhase:this.controller.phase,lastSuccessfulSelectionAtMs:lastSelectionAt!==undefined&&Number.isFinite(lastSelectionAt)?lastSelectionAt:null,timeSinceSuccessfulSelectionMs:lastSelectionAt!==undefined&&Number.isFinite(lastSelectionAt)?Math.max(0,now-lastSelectionAt):null})
    runtimeMonitor.poll(now)
    this.trace = { identity: identity ? `${identity.sessionId}:${identity.revision}:${identity.frameId}:${at}` : null, at, raw: fresh && finite ? point : null, tracking, fresh, model: live?.modelId ?? null,
      reasons: [...(!compatible ? ['context-or-model-incompatible'] : []), ...(!fresh ? [live?.reason ?? 'observation-stale-or-mismatched'] : []), ...Object.entries(features.groups).filter(([, group]) => !group.valid).map(([name, group]) => `${name}:${group.reason}`), ...(!inBounds ? ['prediction-out-of-bounds'] : []), this.controller.reliability.reason] }
    if (this.operation && now - this.lastSaveAt >= 1000) { this.save(); this.lastSaveAt = now }
    this.publish()
  }
}
// Vite can address the same module by timestamped and unversioned URLs. Both
// React targets and researcher tools must share one authoritative owner.
const hubKey = Symbol.for('omnisign.interaction.hub.v1')
const documentHubs = globalThis as unknown as Record<symbol, InteractionHub | undefined>
const previousHub = typeof window !== 'undefined' ? documentHubs[hubKey] : undefined
// Keep live state across Vite updates while making newly added entry methods
// available to documents that already own this singleton.
if (previousHub) { Object.setPrototypeOf(previousHub, InteractionHub.prototype); Object.setPrototypeOf(previousHub.controller, InteractionController.prototype); Object.setPrototypeOf(previousHub.controller.blink, IntentionalBlink.prototype); Object.setPrototypeOf(previousHub.controller.filter,PointerStabilizer.prototype) }
export const interactionHub = previousHub ?? new InteractionHub()
if (typeof window !== 'undefined') documentHubs[hubKey] = interactionHub
if (!previousHub) activeGazeEngine.subscribe(() => { if (!activeGazeEngine.snapshot()) interactionHub.revoke() })

// Refresh the cached snapshot shape before updated React consumers subscribe.
if(previousHub)interactionHub.publish()
