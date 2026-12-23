import {ProgressiveRecovery} from '../calibration/progressiveRecovery'
import {CalibrationTiming} from '../research/calibrationTiming'
import {comparisonCameraKey} from '../research/calibrationComparison'
import {HeadTolerancePanel} from './HeadTolerancePanel'
import {operatingReadiness,headPolicySummary} from '../interaction/headOperatingPolicy'
import {VALIDATION_TARGETS} from '../calibration/motion'
import {createCalibrationStrategy,automaticCalibration,calibrationStrategyDetails} from '../calibration/strategyRegistry'
import {ModularCalibrationSession,type ModularStrategyId} from '../calibration/modularSession'
import {neutralInteractionReadiness} from '../interaction/headOperatingPolicy'
import {SAVED_CALIBRATION_SI as PERSIST_SI} from '../localisation/savedCalibrationSi'
import {makeSavedCalibration,savedCalibrations,calibrationSaveFailed,type SavedCalibration} from '../persistence/savedCalibration'
import { ContinuousCursorTest } from './ContinuousCursorTest'
import { sharedGazeRuntime } from '../live/sharedGazeRuntime'
import { PictureActivityJourney } from '../activities/picture-selection/PictureSelectionActivity'
import type { InteractionDestination } from '../interaction/hub'
import { validationQuality } from '../interaction/reliability'
import { GazePointer } from './GazePointer'
import { CompletedLearnerMenu } from './GazeNavigation'
import { interactionHub } from '../interaction/hub'
import { InteractionPractice } from './InteractionPractice'
import { FlowerLifecycle } from '../validation/flowerLifecycle'
import { JOURNEY_SI as J } from '../localisation/journeySi'
import { useReportCheckpoint } from '../research/useReportCheckpoint'
import { LiveGazeController } from '../live/liveGaze'
import { calibrationQuality, liveQuality } from '../live/calibrationQuality'
import { selectDevelopmentModel, type DevelopmentSelection } from '../regression/modelSelection'
import { HeadMovementResults } from './HeadMovementGazeValidation'
import { comparisonModels } from '../calibration/independentValidation'
import { SceneVisual, type VisualPreference } from './SceneVisual'
import { HeadAlignmentGuide } from './HeadAlignmentGuide'
import { AlignmentRecovery } from '../adventure/alignmentRecovery'
import { movementGuidance, correctionCue, type AlignmentReadiness } from '../adventure/headAlignment'
import { initialPosition } from '../adventure/initialPosition'
import type { RenderSummary, SceneKind } from '../adventure/sceneRenderer'
import type { HeadPathVersion } from '../calibration/efficiency'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CalibrationInput } from './CalibrationPanel'
import { CalibrationSession, CALIBRATION_DEFAULTS } from '../calibration/session'
import { FullscreenSession } from '../browser/fullscreenSession'
import { createViewportMonitor } from '../coordinates/viewportContext'
import type { ViewportContext } from '../coordinates/contracts'
import { sameContext } from '../contracts'
import { SI, childMovement, childReadiness } from '../localisation/si'
import { MovementReadiness } from '../adventure/readiness'
import { GardenBackdrop } from './AdventureArt'
import { TeacherInstructionVideo } from './TeacherInstructionVideo'
import { GazeActionButton } from './GazeActionButton'
import { ResearchResultsPanel } from './ResearchResultsPanel'
import { calibrationResult, researchResults } from '../research/results'
import { coverageReport } from '../diagnostics/coverageReport'
import { reconcileTrainingSamples } from '../validation/trainingSampleCounts'
import { fitCalibrationModels, modelReport } from '../regression/evaluation'
import { RIDGE_DEFAULT_LAMBDA, type ModelComparison } from '../regression/contracts'
import { TRAINING_STRATEGIES, type TrainingStrategy } from '../calibration/trainingStrategies'
import type { ValidationModels } from '../calibration/independentValidation'
import { type HeadGazeReport } from '../validation/gazeHeadValidation'
import { StrategyValidation } from '../validation/strategyValidation'
import './butterflyAdventure.css'
import './childCalibration.css'

/** Presentation orchestration only: the shared collector, models, camera and reference remain owners. */
export function ContinuousButterflyAdventure(input: CalibrationInput & { calibrationStrategy?:ModularStrategyId;onClose: () => void; initialMode?: 'child' | 'researcher' }) {
  const surface = useRef<HTMLDivElement>(null), owner = useRef<FullscreenSession | null>(null)
  const session = useRef<CalibrationSession | null>(null), view = useRef<ViewportContext | null>(null)
  const engine = useRef<LiveGazeController | null>(null), selection = useRef<DevelopmentSelection | null>(null), quality = useRef<ReturnType<typeof calibrationQuality> | null>(null)
  const validation = useRef<StrategyValidation | null>(null), models = useRef<ValidationModels | null>(null)
  const validationSaveAt = useRef(-Infinity)
  const validationSavedWindows = useRef(-1)
  const terminalValidationSaved = useRef(''), validationProcessingFailed = useRef(false)
  const flowerLifecycle = useRef<FlowerLifecycle | null>(null)
  const validationPass = useRef(0), strategySets = useRef<Partial<Record<TrainingStrategy, ValidationModels>>>({})
  const explicitPause=useRef(false)
  const flowerRecovery=useRef(new ProgressiveRecovery()),flowerRecoveryWindow=useRef(''),recoveryCheckpoint=useRef('')
  const recovery = useRef(new AlignmentRecovery()), alignmentStable = useRef(false), greenPaint = useRef<string | null>(null), acknowledgedGreen = useRef<string | null>(null), neutralGuidePose = useRef<readonly number[] | null>(null)
  const gate = useRef(new MovementReadiness()), validationReport = useRef<HeadGazeReport | null>(null)
  const positioningGate = useRef(new MovementReadiness()), autoCaptureFrame = useRef(-1)
  const visuals = useRef<Partial<Record<SceneKind, RenderSummary>>>({})
  const [visualPreference, setVisualPreference] = useState<VisualPreference>('auto')
  const alive = useRef(false), fitted = useRef(''), pendingReference = useRef(false)
  const [mode, setMode] = useState<'child' | 'researcher'>(input.initialMode ?? 'child'), [help, setHelp] = useState(false)
  const viewportRefresh = useRef<(() => void) | null>(null), starting = useRef(false), cancelChildStart = useRef<(() => void) | null>(null)
  const [childStartup, setChildStartup] = useState<'camera' | 'observations' | null>(null)
  const [adaptiveProtocol, setAdaptiveProtocol] = useState(false)
  const [pathVersion, setPathVersion] = useState<HeadPathVersion>('m01a-efficient')
  const [speed, setSpeed] = useState(input.calibrationStrategy?'240':'400'), [delay, setDelay] = useState(input.calibrationStrategy?'150':'')
  const [coverageGrid,setCoverageGrid]=useState('5')
  const [comparisonAdult,setComparisonAdult]=useState(false)
  const [verified, setVerified] = useState(false), [yaw, setYaw] = useState<1 | -1>(1), [pitch, setPitch] = useState<1 | -1>(-1)
  const [stage, setStage] = useState<'training' | 'fitting' | 'validation' | 'done' | 'failed'>('training')
  const [continuationBlocked, setContinuationBlocked] = useState(false)
  const [practiceOpen, setPracticeOpen] = useState(false)
  const [interactionDestination, setInteractionDestination] = useState<InteractionDestination>('practice')
  const [message, setMessage] = useState('')
  const runtimeTiming=useRef(new CalibrationTiming())
  const [toleranceOpen,setToleranceOpen]=useState(false),savedRecord=useRef<SavedCalibration|null>(null),liveReportAt=useRef(0)
  const [persistenceFailure,setPersistenceFailure]=useState<string|null>(null)
  const [preparationProblem, setPreparationProblem] = useState<keyof typeof SI.preparationErrors | null>(null)
  const [, render] = useState(0), refresh = () => render(n => n + 1)
  const latest = useRef({ input, mode, help, stage,comparisonAdult }); latest.current = { input, mode, help, stage,comparisonAdult }
  const saveValidation = (interruption?: 'interrupted' | 'cancelled') => {
    const current = session.current, check = validation.current
    if (!current || !check) return
    const key = `${current.id}:${validationPass.current}:${check.phase}`
    if (terminalValidationSaved.current === key) return
    let report
    try { report = check.summaryReport() } catch {
      const snapshot = check.snapshot()
      researchResults.checkpoint(current.id, current.method, 'head-validation', `m01-independent-${validationPass.current}`, { schema: 'omnisign.flower-report-error.v1', status: 'failed', reason: 'terminal-summary-generation-failed', completedWindows: snapshot.completedWindows, totalWindows: snapshot.total })
      terminalValidationSaved.current = key; return
    }
    const terminal = ['completed', 'failed', 'cancelled', 'invalidated'].includes(report.status)
    researchResults.checkpoint(current.id, current.method, 'head-validation', `m01-independent-${validationPass.current}`, {
      ...report, status: interruption && !terminal ? interruption : report.status,
      lifecycle: flowerLifecycle.current?.summary() ?? null, independentRepetition: validationPass.current,
      interpretationOfRepeat: validationPass.current ? 'Exploratory repeat with frozen models; prior summaries retained.' : 'Independent evaluation; no reselection or fitting.' })
    validationSavedWindows.current = report.completedWindows
    if (terminal) terminalValidationSaved.current = key
  }
  const persistModels = (quality:SavedCalibration['quality']) => {
    const current=session.current,p=latest.current.input
    if(!current||!models.current||!selection.current||!p.headReference||!p.cameraDetails)return
    const failed=(error:unknown)=>{calibrationSaveFailed(error);if(alive.current)setPersistenceFailure(error instanceof Error?error.message:String(error))}
    try{const record=makeSavedCalibration(current,models.current,selection.current,p.headReference,p.cameraDetails,quality);savedRecord.current=record;void savedCalibrations.put(record).then(()=>{if(alive.current)setPersistenceFailure(null)}).catch(failed)}catch(error){failed(error)}
  }
  const movementPolicy=()=>{const model=selection.current?.selectedProfile?models.current?.[selection.current.selectedProfile]:null;return model?headPolicySummary(model,!!latest.current.input.calibrationStrategy&&latest.current.comparisonAdult,[],researchResults.snapshot().flatMap(r=>r.reports.map(op=>op.data))):null}
  const interactionHeadReady=(current:CalibrationSession,features:typeof input.features,at:number)=>{const policy=movementPolicy();if(!policy||!latest.current.input.calibrationStrategy)return neutralInteractionReadiness(features,current.reuseNeutral,models.current?.full.context.referenceId??null,models.current?.full.context.capture??null,at,current.directions);if(policy.empiricalBlock)return {achieved:false,status:'unsupported',reason:'reported-head-evidence-blocks-pilot-policy',progress:0,correction:'neutral',reading:null,axis:null,limit:null};return operatingReadiness(features,current.reuseNeutral,models.current?.full.context.referenceId??null,models.current?.full.context.capture??null,at,policy.limits,current.directions)}
  const pause = () => { explicitPause.current=true;const now = performance.now(); if (session.current?.active) session.current.pause(now); validation.current?.pause(now); gate.current.reset(); refresh() }
  const compatible = () => {
    const { input: p } = latest.current, v = view.current, s = session.current
    if (!v || !s) return false
    const now = performance.now()
    s.checkContext(v, p.trackingContext, p.features.metadata.reference.id, p.running, now)
    validation.current?.checkContext(v, p.trackingContext, p.features.metadata.reference.id, p.running, now)
    if (validation.current?.phase === 'invalidated') saveValidation()
    if (s.phase === 'invalidated') { engine.current?.invalidate(s.reason ?? 'Context changed.'); models.current = null; pendingReference.current = false; researchResults.validity(s.id, 'invalidated', s.reason ?? 'Context changed.') }
    return s.phase !== 'invalidated'
  }
  useEffect(() => {
    alive.current = true
    const node = surface.current!, previousFocus = document.activeElement, overflow = document.body.style.overflow
    const peers = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== node).map(el => ({ el, inert: el.inert }))
    peers.forEach(({ el }) => { el.inert = true })
    document.body.style.overflow = 'hidden'
    const monitor = createViewportMonitor(node), fullscreen = new FullscreenSession(node)
    owner.current = fullscreen
    viewportRefresh.current = () => { monitor.refresh('child-start'); view.current = monitor.getSnapshot() }
    const update = () => { view.current = monitor.getSnapshot(); compatible(); refresh() }
    update(); const unsubscribe = monitor.subscribe(update)
    const visibility = () => { if (document.hidden) pause() }
    const keyboard = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === 'r') { event.preventDefault(); if (['presentation', 'target-presentation', 'settling', 'collecting', 'head-recovery'].includes(validation.current?.phase ?? session.current?.phase ?? '')) pause(); setMode('researcher'); return }
      if (event.key === 'Escape' && !session.current) { input.onClose(); return }
      if (event.key !== 'Tab') return
      const controls = [...node.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary')].filter(el => el.getClientRects().length)
      if (!controls.length) { event.preventDefault(); node.focus(); return }
      const first = controls[0], last = controls[controls.length - 1], active = document.activeElement
      if (event.shiftKey && (active === first || active === node || !node.contains(active))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('visibilitychange', visibility)
    document.addEventListener('keydown', keyboard)
    const pageLeaving = () => saveValidation('interrupted')
    window.addEventListener('pagehide', pageLeaving)
    let raf = 0
    const animate = () => {
      if (latest.current.mode === 'child' && !latest.current.help && !recovery.current.active && session.current?.phase === 'collecting') { session.current.presentMotion(performance.now()); refresh() }
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)
    const timer = window.setInterval(() => {
      compatible()
      const now = performance.now(), s = session.current, val = validation.current
      s?.tick(now)
      if(s instanceof ModularCalibrationSession&&s.progressive&&s.assistanceNeeded){const report=s.recoveryPolicy.summary(now),key=`${s.id}:${s.target.id}:${report.retries}:${report.lastBlockedReason}`;if(key!==recoveryCheckpoint.current){recoveryCheckpoint.current=key;researchResults.record(s.id,s.method,'quality-check','strategy-c-assistance',{...report,currentTask:s.target.id,completedTargets:s.summary().completedTargets,pendingSamples:s.pendingCount})}}
      if(s instanceof ModularCalibrationSession&&['invalidated','cancelled','insufficient-quality'].includes(s.phase)&&latest.current.stage==='training'){
        if(s.strategyMetadata)researchResults.record(s.id,s.method,'strategy-comparison','calibration-method-protocol',{...s.strategySummary(),terminalReason:s.reason})
        setMessage(s.reason??'compatible-calibration-observations-unavailable');setStage('failed')
      }
      if (s&&automaticCalibration(s) && s.phase === 'target-retry-required') s.retry(now)
      if (!validation.current && s && ['time-limit-rest', 'invalidated', 'cancelled', 'insufficient-quality'].includes(s.phase)) recovery.current.clear()
      if (s?.phase === 'head-recovery' && latest.current.mode === 'child' && !latest.current.help) { recovery.current.enter(); alignmentStable.current = false }
      const p = latest.current.input, viewport = view.current
      if (engine.current && viewport && s) engine.current.refresh(p.features, { viewport, calibrationSessionId: s.id, calibrationStatus: s.phase, trackingContext: p.trackingContext, running: p.running }, now)
      if (val && s && !validationProcessingFailed.current) {
        try {
          const active = latest.current.mode === 'child' && !latest.current.help && !(s instanceof ModularCalibrationSession&&s.progressive&&explicitPause.current)
          if(s instanceof ModularCalibrationSession&&s.progressive&&active){const ready=s.headReadiness(p.features,now,val.step.condition==='return-neutral'?'neutral':val.step.condition);if(!ready.achieved)flowerRecovery.current.observe({valid:false,kind:'tracking',reason:ready.reason,key:`${s.id}:${val.snapshot().number}`,frame:-1,timestamp:NaN,now});flowerRecovery.current.tick(now);if(flowerRecovery.current.needsAlignment&&['presentation','settling','collecting'].includes(val.phase)){val.pause(now);recovery.current.enter()}}
          if (active) val.tick(now)
          if (automaticCalibration(s) && flowerLifecycle.current) {
            const identity = p.features.metadata.identity, age = identity ? now - identity.timestampMs : null
            const readiness = s.headReadiness(p.features, now, val.step.condition === 'return-neutral' ? 'neutral' : val.step.condition)
            flowerLifecycle.current.tick(val, now, { ageMs: age, fresh: age !== null && age >= 0 && age <= CALIBRATION_DEFAULTS.maxAgeMs, reason: readiness.reason, allowAdvance: active, processingFps: p.trackingFps })
          } else if (active && val.phase === 'review') val.next(now)
          if (['failed', 'cancelled', 'invalidated'].includes(val.phase)) {
            recovery.current.clear(); engine.current?.stop(); saveValidation()
            setMessage(`Independent validation stopped: ${val.reason}. Eligible measurements were not obtained within 60 seconds / bounded window recovery. Completed window summaries remain available.`)
            if (latest.current.stage !== 'failed') setStage('failed')
          } else if (val.phase === 'completed' && !validationReport.current) {
            // Generate and persist the final report once, including the sixth window.
            const report = val.summaryReport()
            const baseDecision = calibrationQuality(selection.current, report, s.adaptiveNatural ? s.summary().adaptive?.coverage : undefined),chosenMetrics=report.profiles.find(row=>row.profile===selection.current?.selectedProfile)?.commonFrameMetrics,numericAllowed=validationQuality(chosenMetrics?chosenMetrics.p90ErrorCssPx/Math.hypot(viewport!.width,viewport!.height):null,chosenMetrics?.outOfBoundsRate??null),decision={...baseDecision,activationAllowed:baseDecision.activationAllowed&&numericAllowed,...(!numericAllowed?{status:'validation-required' as const,reasons:[...baseDecision.reasons,'existing-p90-or-out-of-bounds-quality-limit-not-met']}:{} )}
            saveValidation(); validationReport.current = report; quality.current = decision
            const savedMetrics=report.profiles.find(row=>row.profile===selection.current?.selectedProfile)?.commonFrameMetrics
            persistModels({status:'completed',p90Fraction:savedMetrics?savedMetrics.p90ErrorCssPx/Math.hypot(viewport!.width,viewport!.height):null,oobRate:savedMetrics?.outOfBoundsRate??null})
            researchResults.record(s.id, s.method, 'quality-check', `smart-readiness-${validationPass.current}`, decision)
            if (decision.activationAllowed && selection.current?.selectedProfile && engine.current && view.current) {
              engine.current.start(selection.current.selectedProfile)
              const viewport = view.current, metrics = report.profiles.find(row => row.profile === selection.current?.selectedProfile)?.commonFrameMetrics
              interactionHub.authorize({ captureContext:models.current?.full.context.capture, owner: engine.current, sessionId: s.id, viewportId: viewport.id, revision: viewport.revision, width: viewport.width, height: viewport.height,
                referenceId: latest.current.input.features.metadata.reference.id, validated: true,...(input.calibrationStrategy?{movementPolicySummary:movementPolicy(),movementPolicyId:`${selection.current?.selectedProfile}:${latest.current.comparisonAdult?'adult-pilot':'neutral'}`}:{}),
                p90Fraction: metrics ? metrics.p90ErrorCssPx / Math.hypot(viewport.width, viewport.height) : null, oobRate: metrics?.outOfBoundsRate ?? null,
                movementGuide:s.reuseNeutral?{neutral:s.reuseNeutral,directions:s.directions}:undefined,movementReadiness:(features,at)=>interactionHeadReady(s,features,at), headSupportReason:(features,at)=>interactionHeadReady(s,features,at).reason, supportsHead: (features, at) => interactionHeadReady(s,features,at).achieved })
            }
            setStage('done')
          } else if (val.snapshot().completedWindows !== validationSavedWindows.current || now - validationSaveAt.current >= 1000) { saveValidation(); validationSaveAt.current = now }
        } catch (error) {
          validationProcessingFailed.current = true
          engine.current?.stop(); recovery.current.clear()
          const snapshot = val.snapshot()
          researchResults.record(s.id, s.method, 'head-validation', `m01-independent-${validationPass.current}`, {
            schema: 'omnisign.flower-report-error.v1', status: 'failed', reason: 'validation-processing-or-report-error',
            error: error instanceof Error ? error.message : 'unknown-validation-error',
            completedWindows: snapshot.completedWindows, totalWindows: snapshot.total, lifecycle: flowerLifecycle.current?.summary() ?? null })
          val.fail(now, 'validation-processing-or-report-error'); setStage('failed'); setMessage('Validation processing/report failed. Teacher assistance required; no completed accuracy claim.')
        }
      }
      if(s?.strategyMetadata&&engine.current&&latest.current.stage==='done')runtimeTiming.current.observe(engine.current.snapshot(now))
      if(s?.strategyMetadata&&engine.current&&latest.current.stage==='done'&&now-liveReportAt.current>=5000){liveReportAt.current=now;researchResults.record(s.id,s.method,'cursor-runtime','modular-live-timing',{...JSON.parse(engine.current.report(now,p.trackingFps??0)),timingSummary:runtimeTiming.current.summary(),latencyMeaning:'Observation age and CPU processing are measured proxies, not physical eye-to-photon response latency.'})}
      refresh()
    }, 50)
    node.focus()
    return () => {
      alive.current = false; cancelChildStart.current?.(); cancelChildStart.current = null; viewportRefresh.current = null; clearInterval(timer); cancelAnimationFrame(raf); unsubscribe(); monitor.dispose(); fullscreen.dispose()
      document.removeEventListener('visibilitychange', visibility); document.body.style.overflow = overflow
      document.removeEventListener('keydown', keyboard); peers.forEach(({ el, inert }) => { el.inert = inert })
      window.removeEventListener('pagehide', pageLeaving)
      const s = session.current
      if (s && s.phase !== 'invalidated') researchResults.validity(s.id, 'closed', 'Surface closed. Historical summaries remain; models released.')
      if (engine.current) sharedGazeRuntime.release(engine.current)
      engine.current?.dispose(); engine.current = null
      if (s && validation.current) saveValidation('interrupted')
      if (s && !(s.adaptiveNatural && ['insufficient-quality', 'invalidated', 'cancelled'].includes(s.phase))) s.cancel(performance.now()); validation.current?.cancel(performance.now()); models.current = null; pendingReference.current = false
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])
  useEffect(() => interactionHub.registerPracticeEntry((destination) => {
    // Reuse the existing surface, reference, selected model and independent results.
    // Refresh geometry synchronously so a pending resize/fullscreen event cannot bypass compatibility.
    viewportRefresh.current?.()
    const current = session.current, viewport = view.current, live = engine.current, selected = selection.current?.selectedProfile
    if (!compatible() || latest.current.stage !== 'done' || current?.phase !== 'completed' || !viewport || !live || !selected
      || !quality.current?.activationAllowed || validationReport.current?.status !== 'completed' || live.snapshot(performance.now()).phase === 'invalidated') return false
    const metrics = validationReport.current.profiles.find(row => row.profile === selected)?.commonFrameMetrics
    const p90Fraction = metrics ? metrics.p90ErrorCssPx / Math.hypot(viewport.width, viewport.height) : null
    if (destination !== 'picture-debug' && destination !== 'cursor-test' && !validationQuality(p90Fraction, metrics?.outOfBoundsRate ?? null)) return false
    if (live.snapshot(performance.now()).phase === 'stopped' && !live.start(selected)) return false
    interactionHub.authorize({ captureContext:models.current?.full.context.capture, owner: live, sessionId: current.id, viewportId: viewport.id, revision: viewport.revision, width: viewport.width, height: viewport.height,
      referenceId: latest.current.input.features.metadata.reference.id, validated: true,...(input.calibrationStrategy?{movementPolicySummary:movementPolicy(),movementPolicyId:`${selection.current?.selectedProfile}:${latest.current.comparisonAdult?'adult-pilot':'neutral'}`}:{}), p90Fraction, oobRate: metrics?.outOfBoundsRate ?? null,
      movementGuide:current.reuseNeutral?{neutral:current.reuseNeutral,directions:current.directions}:undefined,movementReadiness:(features,at)=>interactionHeadReady(current,features,at), headSupportReason:(features,at)=>interactionHeadReady(current,features,at).reason, supportsHead: (features, at) => interactionHeadReady(current,features,at).achieved })
    setMode('child'); setHelp(false); setInteractionDestination(destination); setPracticeOpen(true)
    return true
  }), [])
  useEffect(() => { surface.current?.focus({ preventScroll: true }) }, [mode, help])
  const s = session.current, v = view.current, val = validation.current
  const phase = s?.phase ?? 'idle', vp = val?.phase
  useEffect(() => { if (phase === 'invalidated' || stage === 'failed') setPracticeOpen(false) }, [phase, stage])
  useReportCheckpoint(s)
  const preparationLock = () => {
    const current = session.current, check = validation.current
    if (latest.current.stage === 'fitting') return 'Models are being fitted. Wait for independent validation, or cancel this operation before preparing again.'
    if (check && !['completed', 'cancelled', 'invalidated'].includes(check.phase)) return `Independent validation is ${check.phase}. Continue Adventure, or Cancel Current Adventure before preparing again.`
    if (current?.phase === 'time-limit-rest') return 'Calibration is resting with compatible samples retained. Continue Missing Conditions, or Cancel Current Adventure to clear them and start again.'
    if (current?.active) return `Current calibration is ${current.phase}. Continue Adventure to resume guidance, or Cancel Current Adventure before preparing again. No second session will be created.`
    return null
  }
  const prepareBlocked = preparationLock()
  const validReference = !!input.headReference && !!input.trackingContext && sameContext(input.headReference.context, input.trackingContext)
    && input.features.metadata.reference.available && !!input.features.metadata.reference.id
  const positioning = initialPosition(input.headMeasurement, input.features, input.trackingContext, performance.now())
  useEffect(() => {
    compatible()
    const now = performance.now(), current = session.current, viewport = view.current, p = latest.current.input
    if (!current || !viewport) return
    if (stage === 'done') {
      const live = engine.current
      if (live) {
        if (quality.current?.activationAllowed && selection.current?.selectedProfile) {
          if (live.snapshot(now).phase === 'stopped') live.start(selection.current.selectedProfile)
          sharedGazeRuntime.bind(live, () => ({ viewport: view.current!, calibrationSessionId: current.id, calibrationStatus: current.phase, trackingContext: latest.current.input.trackingContext, running: latest.current.input.running }))
          if (validationReport.current?.status === 'completed' && live.snapshot(now).phase !== 'invalidated') {
            const metrics = validationReport.current.profiles.find(row => row.profile === selection.current?.selectedProfile)?.commonFrameMetrics
            interactionHub.authorize({ captureContext:models.current?.full.context.capture, owner: live, sessionId: current.id, viewportId: viewport.id, revision: viewport.revision, width: viewport.width, height: viewport.height,
              referenceId: p.features.metadata.reference.id, validated: true,...(input.calibrationStrategy?{movementPolicySummary:movementPolicy(),movementPolicyId:`${selection.current?.selectedProfile}:${latest.current.comparisonAdult?'adult-pilot':'neutral'}`}:{}), p90Fraction: metrics ? metrics.p90ErrorCssPx / Math.hypot(viewport.width, viewport.height) : null,
              oobRate: metrics?.outOfBoundsRate ?? null, movementGuide:current.reuseNeutral?{neutral:current.reuseNeutral,directions:current.directions}:undefined,movementReadiness:(features,at)=>interactionHeadReady(current,features,at), headSupportReason:(features,at)=>interactionHeadReady(current,features,at).reason, supportsHead: (features, at) => interactionHeadReady(current,features,at).achieved })
          }
        } else live.stop()
      }
      refresh(); return
    }
    const check = validation.current, requiredCondition = check?.step.condition ?? current.guidanceCondition
    const readinessNow = current.headReadiness(p.features, now, requiredCondition === 'return-neutral' ? 'neutral' : requiredCondition)
    if(check&&current instanceof ModularCalibrationSession&&current.progressive){
      if(mode!=='child'||help||explicitPause.current){refresh();return}
      const key=`${current.id}:${check.snapshot().number}:${p.features.metadata.reference.id}`
      if(flowerRecoveryWindow.current!==key){flowerRecoveryWindow.current=key;flowerRecovery.current.reset();gate.current.reset()}
      const identity=p.features.metadata.identity,policy=flowerRecovery.current
      policy.observe({valid:readinessNow.achieved,kind:'tracking',reason:readinessNow.reason,key,frame:identity?.frameId??-1,timestamp:identity?.timestampMs??NaN,now})
      if(policy.needsAlignment){if(['presentation','settling','collecting'].includes(check.phase))check.pause(now);recovery.current.enter()}
      if(!policy.active&&recovery.current.active){
        if(check.phase==='paused'){if(check.snapshot().attempt>=3){check.fail(now,'flower-recovery-attempt-limit');setStage('failed')}else check.resume(now)}
        recovery.current.clear()
      }
      const stable=gate.current.observe(key,identity?.frameId??-1,identity?.timestampMs??NaN,now,readinessNow.achieved)
      alignmentStable.current=stable
      if(!policy.active&&stable&&check.phase==='instructions'&&check.confirmObservedAction(p.features,now))greenPaint.current=`${check.snapshot().number}:${check.snapshot().attempt}`
      check.observe(p.features,p.chinStatus??null,now,current.movementReadiness(p.features,now,requiredCondition==='return-neutral'?'neutral':requiredCondition).achieved)
      refresh();return
    }
    if (recovery.current.active) {
      if (mode !== 'child' || help || current.phase === 'invalidated') { recovery.current.resetProof(); alignmentStable.current = false; refresh(); return }
      if (!check && current.phase === 'paused') {if(current instanceof ModularCalibrationSession&&current.progressive){recovery.current.resetProof();refresh();return}current.resume(now)}
      if (!check && current.phase === 'target-presentation') current.holdHeadRecovery(now)
      if (!check) current.observe(p.features, viewport, now, true)
      const identity = p.features.metadata.identity
      const stable = recovery.current.observe(`${current.id}:${check ? `validation-${check.snapshot().number}` : current.target.id}:${p.features.metadata.reference.id}`, identity?.frameId ?? -1, identity?.timestampMs ?? NaN, now, readinessNow.achieved)
      alignmentStable.current = !!stable
      if (stable) {
        const automatic = current.autoCondition(requiredCondition === 'return-neutral' ? 'neutral' : requiredCondition)
        if (check) {
          recovery.current.clear()
          if (check.snapshot().attempt >= 3) { if (current.adaptiveNatural) check.fail(now, 'flower-recovery-attempt-limit'); else check.cancel(now); setStage('failed'); setMessage('Independent window retry limit reached.'); refresh(); return }
          check.resume(now)
          if (automatic && check.confirmObservedAction(p.features, now)) greenPaint.current = `${check.snapshot().number}:${check.snapshot().attempt}`
        } else if (current.phase === 'head-instruction') {
          recovery.current.clear()
          if (automatic && current.confirmHeadCondition(p.features, now, false)) greenPaint.current = current.presentationId
        } else if (automatic && current.resumeHeadRecovery(now)) { recovery.current.clear(); greenPaint.current = current.presentationId }
      }
      refresh(); return
    }
    current.observe(p.features, viewport, now)
    if (mode === 'child' && !help && current.phase === 'head-recovery') { current.holdHeadRecovery(now); recovery.current.enter(); alignmentStable.current = false; refresh(); return }
    if (mode === 'child' && !help && current.phase === 'target-presentation' && greenPaint.current === current.presentationId && !readinessNow.achieved) { current.holdHeadRecovery(now); recovery.current.enter(); alignmentStable.current = false; refresh(); return }
    if (pendingReference.current && current.phase === 'reference-preparation') {
      if (validReference) pendingReference.current = false
      else if (p.referenceReady) {
        try { const result = p.captureReference(); if (result === true || result && typeof result === 'object' && ['captured', 'already-set'].includes(result.status)) pendingReference.current = false }
        catch (error) { pendingReference.current = false; setMessage(error instanceof Error ? error.message : 'reference-capture-failed') }
      }
    }
    if (mode === 'child' && !help && current.phase === 'reference-preparation') {
      const aligned = initialPosition(p.headMeasurement, p.features, p.trackingContext, now), frame = p.features.metadata.identity
      const stable = positioningGate.current.observe(`${current.id}:initial:${p.features.metadata.reference.id ?? 'pending'}`, frame?.frameId ?? -1, frame?.timestampMs ?? NaN, now, aligned.ready)
      alignmentStable.current = stable
      if (stable && validReference) {
        if (current.begin(p.features.metadata.reference.id, now)) { gate.current.reset(); pendingReference.current = false }
      } else if (stable && p.referenceReady && frame && frame.frameId !== autoCaptureFrame.current) {
        autoCaptureFrame.current = frame.frameId
        try { p.captureReference() } catch (error) { setMessage(error instanceof Error ? error.message : 'automatic-reference-request-failed') }
      }
    }
    if (mode === 'child' && !help) {
      const check = validation.current, condition = check?.step.condition ?? current.guidanceCondition
      const ready = current.headReadiness(p.features, now, !check && current.adaptiveNatural ? 'natural' : condition === 'return-neutral' ? 'neutral' : condition), identity = p.features.metadata.identity
      const stable = gate.current.observe(`${current.id}:${check ? `validation-${check.snapshot().number}` : current.presentationId}:${p.features.metadata.reference.id}`, identity?.frameId ?? -1, identity?.timestampMs ?? NaN, now, ready.achieved)
      alignmentStable.current = stable
      if (stable && phase === 'head-instruction' && current.autoCondition()) { if (condition === 'neutral' && !neutralGuidePose.current) neutralGuidePose.current = p.features.groups.headPose.values; const movementObserved = !current.adaptiveNatural || current.headReadiness(p.features, now, current.guidanceCondition).achieved; if (current.confirmHeadCondition(p.features, now, false) && movementObserved) greenPaint.current = current.presentationId }
      if (check) {
        if (stable && check.phase === 'instructions' && check.confirmObservedAction(p.features, now)) greenPaint.current = `${check.snapshot().number}:${check.snapshot().attempt}`
        // No invalid condition is credited to the requested movement. Earlier windows survive.
        if (['presentation', 'settling', 'collecting'].includes(check.phase) && !ready.achieved) { check.pause(now); recovery.current.enter(); alignmentStable.current = false; setMessage('Movement/tracking interrupted. Stable compatible positioning resumes this window; completed windows remain.') }
        check.observe(p.features, p.chinStatus ?? null, now)
      }
    }
    refresh()
  }, [input.features, input.trackingContext, input.running, input.referenceReady, validReference, mode, help, stage])
  const presentation = val ? `${val.snapshot().number}:${val.snapshot().attempt}` : s?.presentationId
  const needsPaint = val ? vp === 'presentation' : phase === 'target-presentation'
  const recoveryGuidance = recovery.current.active
  const greenHandoff = needsPaint && greenPaint.current === presentation && acknowledgedGreen.current !== presentation
  useLayoutEffect(() => {
    if (!greenHandoff || mode !== 'child' || help) return
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { acknowledgedGreen.current = presentation ?? null; refresh() }) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [greenHandoff, presentation, mode, help])
  useLayoutEffect(() => {
    if (!needsPaint || greenHandoff || recoveryGuidance || mode !== 'child' || help) return
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { const now = performance.now(); if (val) val.painted(now, presentation); else if (presentation) s?.presented(presentation, now); refresh() }) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [needsPaint, presentation, mode, help, greenHandoff, recoveryGuidance])
  useEffect(() => {
    if (!s || phase !== 'completed' || fitted.current === s.id || !v || stage !== 'training') return
    fitted.current = s.id; setStage('fitting')
    if(s.strategyMetadata)researchResults.record(s.id,s.method,'strategy-comparison','calibration-method-protocol',{...calibrationStrategyDetails(s),conditions:{cameraToken:comparisonCameraKey(input.cameraDetails?.deviceId??'unknown'),cameraWidth:input.cameraDetails?.width??null,cameraHeight:input.cameraDetails?.height??null,cameraFps:input.cameraDetails?.frameRate??null,viewportWidth:v.width,viewportHeight:v.height,devicePixelRatio:v.devicePixelRatio,landmarkModel:input.trackingContext?.landmarkModel??null,nominalSpeedCssPx:s.motionSpeed,pursuitDelayMs:s.pursuitDelayMs},methodOrderIndex:researchResults.snapshot().filter(row=>row.reports.some(op=>(op.data as any)?.schema==='omnisign.modular-calibration.summary.v1')).length+1,practiceAndFatigue:'Not automatically measured; counterbalance order and record rest/fatigue before interpreting method differences.'})
    researchResults.record(s.id, s.method, 'calibration', 'm01-completion', { ...calibrationResult(s), adaptive: s.summary().adaptive, presentation: 'sinhala-continuous-butterfly-v1',
      visualRendering: Object.entries(visuals.current).map(([kind, value]) => ({ kind, renderer: value.renderer, renderedFrameCount: value.frames, meanSubmitMs: value.meanSubmitMs, p90SubmitMs: value.p90SubmitMs, drawCalls: value.drawCalls, triangles: value.triangles, pixelRatio: value.pixelRatio, reason: value.reason })), timingAudit: s.summary().timingAudit, continuousHead: { pathVersion: s.pathVersion, continuation: s.summary().continuousHead?.continuation, activeDurationMs: s.summary().continuousHead?.activeDurationMs, directions: s.directions, observedConditions: s.summary().continuousHead?.completedConditions,
        trackingAvailability: s.summary().continuousHead?.availability, plannedDurationGoalMinutes: '2-3; unverified', thresholdsValidated: false } })
    const job = setTimeout(() => {
      if (!alive.current || !compatible() || s.phase !== 'completed') return
      try {
        researchResults.record(s.id, s.method, 'training-coverage', 'm01', coverageReport(s, v))
        const results = Object.fromEntries(TRAINING_STRATEGIES.map(strategy => [strategy, fitCalibrationModels(s, v, performance.now(), RIDGE_DEFAULT_LAMBDA, strategy)])) as Record<TrainingStrategy, ModelComparison>
        for (const strategy of TRAINING_STRATEGIES) {
          researchResults.record(s.id, s.method, 'model-fitting', `m01:${strategy}`, { strategy, ...JSON.parse(modelReport(results[strategy])) })
          researchResults.record(s.id, s.method, 'training-counts', `m01:${strategy}`, reconcileTrainingSamples(s, v, results[strategy], strategy))
        }
        researchResults.record(s.id, s.method, 'strategy-comparison', 'm01', { selectedBeforeValidation: 'all-eligible', selectionIsNotAccuracyClaim: true,
          strategyResults: TRAINING_STRATEGIES.map(strategy => ({ strategy, ...JSON.parse(modelReport(results[strategy])) })) })
        const result = results['all-eligible']
        if (result.status !== 'ready' || !result.profiles) throw new Error(result.reason ?? 'fit-unavailable')
        models.current = comparisonModels(result)
        selection.current = selectDevelopmentModel(result)
        researchResults.record(s.id, s.method, 'model-selection', 'grouped-development-only', selection.current)
        persistModels({status:'awaiting-validation',p90Fraction:null,oobRate:null})
        engine.current?.dispose(); engine.current = new LiveGazeController(models.current)
        const sets = Object.fromEntries(TRAINING_STRATEGIES.flatMap(strategy => { const row = results[strategy]; return row.status === 'ready' && row.profiles ? [[strategy, comparisonModels(row)]] : [] }))
        strategySets.current = sets
        validation.current = new StrategyValidation(s, models.current, v, automaticCalibration(s) ? 'adaptive-basic' : 'm01', performance.now(), 'all-eligible', sets)
        researchResults.validity(s.id, 'compatible-active', 'All-eligible models; automatic grouped-development selection frozen before independent evaluation. No physical accuracy claim.')
        validationSavedWindows.current = -1; validationProcessingFailed.current = false; terminalValidationSaved.current = ''; flowerLifecycle.current = new FlowerLifecycle(performance.now()); gate.current.reset(); setStage('validation'); setMode('child')
      } catch (error) { models.current = null; researchResults.validity(s.id, 'cleared', 'Fitting/validation setup failed.'); setMessage(error instanceof Error ? error.message : 'fit-error'); setStage('failed') }
      refresh()
    }, 0)
    return () => clearTimeout(job)
  }, [phase, s, v])
  const prepare = (childDefaults = false) => {
    const chosenSpeed = childDefaults&&!input.calibrationStrategy ? '400' : speed, chosenDelay = childDefaults&&!input.calibrationStrategy ? '150' : delay, chosenPath = childDefaults ? 'm01a-efficient' as const : pathVersion
    const viewport = view.current, p = latest.current.input
    const blocked = (key: keyof typeof SI.preparationErrors, detail: string) => { setPreparationProblem(key); setMessage(detail) }
    const locked = preparationLock()
    if (locked) { blocked('session', locked); return }
    if (!p.running) { blocked('camera', 'Start the camera in the Gaze Tracking Lab, then return to preparation.'); return }
    if (!p.trackingContext) { blocked('observations', 'Waiting for camera tracking context. Check camera/model initialization and fresh observations in the Gaze Tracking Lab.'); return }
    if (!viewport?.valid) { blocked('viewport', `Viewport is not ready (${viewport?.reason ?? 'not initialized'}). Restore the full-size adventure surface and retry.`); return }
    if (!viewport.surfaceFullscreen) { blocked('fullscreen', 'Click Enter Adventure Fullscreen for this adventure surface, then retry Prepare.'); return }
    if (!chosenDelay.trim() || !Number.isFinite(Number(chosenDelay)) || Number(chosenDelay) < 0 || Number(chosenDelay) > 1000) { blocked('delay', 'Choose an explicit research pursuit delay from 0 to 1000 ms. Zero deliberately assumes no delay.'); return }
    if (!chosenSpeed.trim() || !Number.isFinite(Number(chosenSpeed)) || Number(chosenSpeed) < 40 || Number(chosenSpeed) > 600) { blocked('speed', 'Choose a movement speed from 40 to 600 CSS px/s before preparation.'); return }
    if(input.calibrationStrategy==='attention-hybrid-v1'&&!verified){blocked('configuration','For the directed head-coverage experiment, verify the existing yaw/pitch signs once in Researcher settings before preparation. No direction was automatically confirmed.');return}
    try {
      const next = input.calibrationStrategy?createCalibrationStrategy(input.calibrationStrategy,{speed:Number(chosenSpeed),delay:Number(chosenDelay),grid:Number(coverageGrid),directions:{verified,yawLeft:yaw,pitchUp:pitch}}):new CalibrationSession({ method: 'continuousHeadAware', adaptiveNatural: childDefaults || adaptiveProtocol, profile: 'full', speedPxPerSecond: Number(chosenSpeed), pursuitDelayMs: Number(chosenDelay), directions: { verified, yawLeft: yaw, pitchUp: pitch }, pathVersion: chosenPath })
      if (!next.start(viewport, p.trackingContext, performance.now())) { blocked('configuration', next.reason === 'trajectory-too-long-for-bounded-protocol' ? 'Selected trajectory exceeds the existing 16-second per-condition limit at this viewport and speed. Review the protocol, viewport and configured speed; no settings were changed automatically.' : `Preparation could not start (${next.reason ?? 'viewport or trajectory unsuitable'}). Check the viewport and protocol settings.`); return }
      if (childDefaults) { setAdaptiveProtocol(true); setSpeed(chosenSpeed); setDelay(chosenDelay); setPathVersion(chosenPath) }
      if (s) { researchResults.validity(s.id, 'cleared', 'New calibration; summaries remain.'); if (!(s.adaptiveNatural && ['insufficient-quality', 'invalidated', 'cancelled'].includes(s.phase))) s.cancel(performance.now()) }
      engine.current?.dispose(); engine.current = null; selection.current = null; quality.current = null; validationPass.current = 0; strategySets.current = {}
      validation.current?.cancel(performance.now()); validation.current = null; validationReport.current = null; models.current = null
      next.prepare(performance.now());explicitPause.current=false;flowerRecovery.current.reset();flowerRecoveryWindow.current=''; session.current = next; recovery.current.clear(); alignmentStable.current = false; greenPaint.current = null; acknowledgedGreen.current = null; neutralGuidePose.current = null; gate.current.reset(); positioningGate.current.reset(); autoCaptureFrame.current = -1; fitted.current = ''; pendingReference.current = false; setHelp(false); setStage('training'); setPreparationProblem(null); setMessage(''); setMode('child'); refresh()
    } catch (error) { blocked('configuration', `Preparation failed: ${error instanceof Error ? error.message : 'unknown error'}. Check the protocol settings and retry.`) }
  }
  const startChild = async () => {
    if (starting.current || childStartup) return
    if (preparationLock() || (!latest.current.input.running && !latest.current.input.requestCamera)) { prepare(true); return }
    starting.current = true
    // Fullscreen's promise can resolve before fullscreenchange. Prepare only
    // after the existing monitor consumes that event; otherwise its forced
    // revision would immediately invalidate the new calibration session.
    let fullscreenChanged = () => {}
    const ready = document.fullscreenElement === surface.current ? Promise.resolve() : new Promise<void>(resolve => {
      cancelChildStart.current = resolve
      fullscreenChanged = () => { if (document.fullscreenElement === surface.current) resolve() }
      document.addEventListener('fullscreenchange', fullscreenChanged)
    })
    try {
      const error = await owner.current?.enter()
      if (!alive.current) return
      if (error) { setPreparationProblem('fullscreen'); setMessage(error); return }
      await ready
      if (!alive.current) return
      viewportRefresh.current?.()
      if (!latest.current.input.running && latest.current.input.requestCamera) {
        setPreparationProblem(null); setChildStartup('camera')
        await latest.current.input.requestCamera()
        if (!alive.current) return
      }
      setChildStartup('observations')
    } finally { document.removeEventListener('fullscreenchange', fullscreenChanged); cancelChildStart.current = null; starting.current = false }
  }
  useEffect(() => {
    if (childStartup !== 'observations' || help) return
    if (input.cameraFailure) { setChildStartup(null); setPreparationProblem('camera'); return }
    const identity = input.features.metadata.identity, age = identity ? performance.now() - identity.timestampMs : Infinity
    if (input.running && input.trackingContext && identity && sameContext(identity.context, input.trackingContext) && age >= 0 && age <= CALIBRATION_DEFAULTS.maxAgeMs) { setChildStartup(null); prepare(true) }
  }, [childStartup, help, input.cameraFailure, input.running, input.trackingContext, input.features])
  const requestHelp = () => { if(s instanceof ModularCalibrationSession)researchResults.record(s.id,s.method,'quality-check','strategy-c-explicit-assistance',{reason:'assistance-control-callback',phase:s.phase,completedTargets:s.summary().completedTargets,recovery:s.recoveryPolicy.summary(performance.now())});pause(); setHelp(true) }
  const confirmObservedDirection = () => {
    if (!ready?.achieved || !compatible()) return
    if (val) { if (val.phase === 'paused') val.resume(performance.now()); val.confirmAction(performance.now(), true); if (val.phase !== 'presentation') return }
    else { if (s?.phase === 'paused') s.resume(performance.now()); if (!s?.confirmHeadCondition(input.features, performance.now(), true)) return }
    recovery.current.clear(); gate.current.reset(); setHelp(false); refresh()
  }
  const cancelOperation = () => {
    const now = performance.now(), current = session.current
    recovery.current.clear(); alignmentStable.current = false
    engine.current?.dispose(); engine.current = null; selection.current = null; quality.current = null; validationPass.current = 0; strategySets.current = {}
    if (current && validation.current) saveValidation('cancelled')
    current?.cancel(now); validation.current?.cancel(now); validation.current = null
    models.current = null; validationReport.current = null; pendingReference.current = false; fitted.current = ''
    gate.current.reset(); positioningGate.current.reset(); autoCaptureFrame.current = -1
    if (current) researchResults.validity(current.id, 'cleared', 'Explicit cancellation cleared samples and models; historical summaries remain.')
    setStage('training'); setHelp(false); setPreparationProblem(null); setMessage('Adventure cancelled. Samples/models cleared; compatible head reference and setup settings preserved. Prepare again when ready.'); refresh()
  }
  const refineFailedRegions=()=>{const old=session.current,viewport=view.current,report=validationReport.current;if(!(old instanceof ModularCalibrationSession)||!viewport||!report||!compatible())return
   try{const profile=selection.current?.selectedProfile,targets=[...report.perTarget].sort((a,b)=>(b.profiles.find(p=>p.profile===profile)?.commonFrameMetrics?.p90ErrorCssPx??0)-(a.profiles.find(p=>p.profile===profile)?.commonFrameMetrics?.p90ErrorCssPx??0)),cells=targets.slice(0,3).map(row=>{const target=VALIDATION_TARGETS.find(t=>t.id===row.targetId)!.point;return old.coverageCellFor(target)}),next=ModularCalibrationSession.refinementOf(old,cells,performance.now())
    researchResults.record(old.id,old.method,'quality-check','independent-result-consumed-for-refinement',{status:'failed',reason:'Previous independent summary used only to choose fresh TRAINING regions; it is not reused as independent evidence for the revised model.',newTrainingSessionId:next.id})
    if(engine.current){sharedGazeRuntime.release(engine.current);engine.current.dispose()}engine.current=null;models.current=null;selection.current=null;quality.current=null;validation.current=null;validationReport.current=null;session.current=next;explicitPause.current=false;fitted.current='';validationPass.current++;recovery.current.clear();gate.current.reset();setPracticeOpen(false);setStage('training');setMode('child');refresh()
   }catch(error){setMessage(error instanceof Error?error.message:'targeted-refinement-unavailable')}
  }
  const repeatValidation = () => {
    const current = session.current, viewport = view.current
    if (!current || !viewport || !models.current || !compatible() || current.phase !== 'completed') { setMessage('Compatible frozen calibration/models required. Recalibrate after a context change.'); return }
    explicitPause.current=false;engine.current?.stop(); validationPass.current++; validationReport.current = null; quality.current = null
    validation.current = new StrategyValidation(current, models.current, viewport, automaticCalibration(current) ? 'adaptive-basic' : 'm01', performance.now(), 'all-eligible', strategySets.current)
    validationSavedWindows.current = -1; validationProcessingFailed.current = false; terminalValidationSaved.current = ''; flowerLifecycle.current = new FlowerLifecycle(performance.now()); gate.current.reset(); setHelp(false); setStage('validation'); setMode('child'); refresh()
  }
  const begin = () => { if (s && validReference && input.features.groups.headPosition.valid && s.begin(input.features.metadata.reference.id, performance.now())) { setMode('child'); gate.current.reset(); refresh() } }
  const resume = () => { explicitPause.current=false;if(s instanceof ModularCalibrationSession&&s.progressive&&s.phase==='paused'){s.resume(performance.now());recovery.current.clear();gate.current.reset();setHelp(false);refresh();return} if (recovery.current.active) { recovery.current.resetProof(); setHelp(false); refresh(); return } const now = performance.now(); if (s?.phase === 'time-limit-rest') { if (v && s.continueMissing(v, input.trackingContext, input.features, input.running, now)) { gate.current.reset(); setHelp(false); setContinuationBlocked(false) } else { setContinuationBlocked(true); setMessage(s.reason ?? 'Continuation unavailable.') } refresh(); return } if (val?.phase === 'paused') { if (val.snapshot().attempt >= 3) { if (s?.adaptiveNatural) val.fail(now, 'flower-recovery-attempt-limit'); else val.cancel(now); setStage('failed'); setMessage('Independent window retry limit reached.'); return } val.resume(now) } else s?.resume(now); gate.current.reset(); setHelp(false); refresh() }
  const retry = () => { if (recovery.current.active) { recovery.current.resetProof(); alignmentStable.current = false } if (val) { if (val.snapshot().attempt >= 3) { if (s?.adaptiveNatural) val.fail(performance.now(), 'flower-recovery-attempt-limit'); else val.cancel(performance.now()); setStage('failed') } else { if (val.phase === 'instructions') val.pause(performance.now()); val.retry(performance.now()) } } else if (phase === 'target-retry-required') s?.retry(performance.now()); else s?.restartHeadCondition(performance.now()); gate.current.reset(); refresh() }
  const condition = val?.step.condition ?? s?.guidanceCondition ?? 'neutral'
  const ready = s?.headReadiness(input.features, performance.now(), condition === 'return-neutral' ? 'neutral' : condition)
  const progressive=s instanceof ModularCalibrationSession&&s.progressive
  const automaticAssistance=!!progressive&&(val?flowerRecovery.current.needsAssistance:s.assistanceNeeded)&&stage!=='done'&&stage!=='failed'
  const collecting = !automaticAssistance && (val ? ['presentation', 'settling', 'collecting'].includes(val.phase) : ['target-presentation', 'settling', 'collecting', 'target-accepted'].includes(phase))
  const timeRest = phase === 'time-limit-rest'
  const paused = (val ? val.phase === 'paused' : phase === 'paused') && (!recovery.current.active||progressive&&explicitPause.current)
  const preparing = val ? val.phase === 'instructions' : ['head-instruction', 'head-recovery', 'target-retry-required'].includes(phase)
  const failed = ['invalidated', 'insufficient-quality', 'cancelled'].includes(phase) || stage === 'failed' || ['invalidated', 'failed', 'cancelled'].includes(val?.phase ?? '')
  const childSetup = stage === 'training' && !help && !childStartup && !preparationProblem && ['idle','cancelled',...(s?.adaptiveNatural||progressive?[]:['invalidated','insufficient-quality'])].includes(phase)
  const modularRest=s instanceof ModularCalibrationSession&&s.resting
  const persistentAlignment=progressive?(val?flowerRecovery.current.needsAlignment:s.alignmentNeeded):preparing||recovery.current.active||greenHandoff
  const showHeadDemo=progressive&&!val&&phase==='head-instruction'&&!modularRest&&!s.alignmentNeeded
  const showAlignment = !modularRest&&mode === 'child' && !help && !failed && !timeRest && (phase === 'reference-preparation' || persistentAlignment)
  const guideCondition = phase === 'reference-preparation' ? positioning.condition : condition
  const guideReady: AlignmentReadiness = phase === 'reference-preparation' ? { achieved: positioning.ready, status: positioning.ready ? 'ready' : !input.headMeasurement?.valid || /fresh|valid-open-eye|orientation-required|incompatible/.test(positioning.reason) ? positioning.reason.includes('out-of-frame') ? 'face-outside' : 'tracking-unavailable' : 'more', progress: positioning.ready ? 1 : 0, reason: positioning.reason } : ready ?? { achieved: false, status: 'tracking-unavailable', progress: 0, reason: 'missing-readiness' }
  const guideDirections = s?.directions ?? { verified: false, yawLeft: 1 as const, pitchUp: -1 as const }
  const rotationReady = phase === 'reference-preparation' ? null : s?.headRotationReadiness(input.features, performance.now(), guideCondition)
  const fallbackCue = correctionCue(guideCondition, guideReady, input.headMeasurement, input.headReference, input.features.groups.headPose.values, guideDirections, s?.neutralOrientation ?? neutralGuidePose.current)
  const guideFeedback = movementGuidance(guideCondition, guideReady, rotationReady, phase === 'reference-preparation' || !!s?.autoCondition(condition === 'return-neutral' ? 'neutral' : condition), alignmentStable.current || greenHandoff, fallbackCue)
  const guideCue = guideFeedback.correction
  const recoveryReason=progressive?(val?flowerRecovery.current.reason:s.recoveryPolicy.reason):null
  const recoveryInstruction=recoveryReason?.includes('out-of-frame')?SI.faceOutside:/eye|attention/.test(recoveryReason??'')?SI.look:/reference|context|schema/.test(recoveryReason??'')?SI.changed:ready?.achieved?SI.holdPosition:childMovement(guideCue)
  const liveSnapshot = engine.current?.snapshot(performance.now()) ?? null
  const liveStatus = liveQuality(liveSnapshot)
  const doneInstruction = quality.current?.status === 'validation-required' ? SI.retryFlowers : !quality.current?.activationAllowed || liveStatus === 'recalibration-required' ? SI.recalibrate
    : liveStatus === 'restore-tracking' || liveStatus === 'waiting' ? SI.restoreTracking
    : liveStatus === 'review-recommended' || quality.current?.status === 'review-recommended' ? SI.reviewGaze : SI.engineReady
  const recordVisual = (kind: SceneKind) => (value: RenderSummary) => {
    const previous = visuals.current[kind]
    visuals.current[kind] = value.renderer === 'svg' && value.frames === 0 && previous && previous.frames > 0 ? { ...previous, renderer: 'svg', reason: value.reason === 'researcher-selected-lightweight' ? previous.reason ?? value.reason : value.reason } : value
    if (value.renderer === 'svg' && value.reason && !['researcher-selected-lightweight', 'reduced-motion'].includes(value.reason)) setVisualPreference('svg')
  }
  const avatar = (condition: string, hold = false) => <SceneVisual kind="avatar" condition={condition} hold={hold} mirrored={true} preference={visualPreference} onReport={recordVisual('avatar')}/>
  // No unfinished/previous gaze authority may activate calibration assistance.
  // Ordinary progression is automatic; these remain facilitator fallbacks.
  const button = (label: string, onClick: () => void, disabled = false) => progressive&&stage!=='done'
    ? <button type="button" onClick={onClick} disabled={disabled}>{label}</button>
    : <GazeActionButton label={label} onClick={onClick} disabled={disabled}/>
  const summary = s?.summary(), snapshot = val?.snapshot()
  const target = val?.step.target.point ?? s?.target.point
  useLayoutEffect(()=>{if(!s?.strategyMetadata||val||!v||!target)return;const anchor=surface.current?.querySelector<HTMLElement>('.calibration-target');if(!anchor)return;const box=anchor.getBoundingClientRect(),root=surface.current!.getBoundingClientRect();const point={x:(box.left+box.width/2-root.left)/v.width,y:(box.top+box.height/2-root.top)/v.height};if(s instanceof ModularCalibrationSession)s.recordPaint(performance.now(),point);else s.recordRenderedTarget(performance.now(),point)},[s,val,v,target?.x,target?.y,phase])
  return createPortal(<div ref={surface} tabIndex={-1} role="dialog" aria-modal="true" aria-label={mode === 'child' ? SI.title : 'M01 Researcher Mode'}
    lang={mode === 'child' ? 'si' : 'en'} data-hybrid-surface={String(s instanceof ModularCalibrationSession&&s.strategyMetadata.id==='attention-hybrid-v1')} data-control-edge={val&&val.step.target.point.y>.5?'top':'bottom'} data-calibration-blocker={s?.reason??''} data-calibration-strategy={input.calibrationStrategy??'moving-butterfly-v2'} data-validation-window={val?.snapshot().number ?? 0} data-validation-attempt={val?.snapshot().attempt ?? 0} data-ui-mode={mode} data-smart-stage={stage} data-smart-phase={val ? `validation-${val.phase}` : phase}
    data-recovery-state={progressive?(val?flowerRecovery.current.state:s.recoveryPolicy.state):'legacy'} data-automatic-assistance={String(automaticAssistance)} data-assistance-control={String(help)} data-pending-calibration-samples={s?.pendingCount ?? 0} data-completed-calibration-targets={summary?.completedTargets ?? 0} data-alignment-recovery={String(recovery.current.active)} data-gaze-engine-phase={liveSnapshot?.phase ?? 'not-started'} data-selected-profile={selection.current?.selectedProfile ?? 'none'} data-head-condition={condition} className={`calibration-surface adventure ${mode === 'child' ? 'smart-child' : ''}`}>
    {!input.calibrationStrategy&&<GardenBackdrop/>}
    {toleranceOpen&&s&&savedRecord.current&&models.current&&v&&<div className="hybrid-tolerance-surface"><HeadTolerancePanel {...input} saved={savedRecord.current} models={models.current} selected={selection.current?.selectedProfile??undefined} viewport={v} researchSessionId={s.id} onClose={()=>setToleranceOpen(false)}/></div>}
    {persistenceFailure&&!collecting&&<p role="alert" className="saved-calibration-warning">{PERSIST_SI.storage}{mode==='researcher'&&` ${persistenceFailure}`}</p>}
    {mode === 'researcher' ? <section className="smart-researcher">
      <h1>{input.calibrationStrategy??'M01 Researcher Mode'}</h1>
      {input.calibrationStrategy&&<label><input aria-label="Adult comparison head movement consent" type="checkbox" disabled={!!s?.active} checked={comparisonAdult} onChange={e=>setComparisonAdult(e.target.checked)}/>Adult researcher pilot head policy after passing the unchanged accuracy gates. No child deployment or head-robustness claim.</label>}
      {input.calibrationStrategy==='attention-hybrid-v1'&&<label>Experimental spatial grid (predeclare before collection)<input aria-label="Adaptive spatial grid" type="number" min="3" max="9" disabled={!!s?.active} value={coverageGrid} onChange={e=>setCoverageGrid(e.target.value)}/></label>}
      <div className="adventure-workflow">
      <button onClick={async () => { const error = await owner.current?.enter(); if (error) setMessage(error) }}>Enter Adventure Fullscreen</button>
      <button onClick={() => void owner.current?.exit()}>Exit Fullscreen</button>
      <p role="status" aria-live="polite">{message}</p>
      <p id="adventure-prepare-state" aria-live="polite">{prepareBlocked ?? 'No operation is active. Prepare checks camera, adventure fullscreen, explicit delay and protocol settings.'}</p>
      <button disabled={!!prepareBlocked} aria-describedby="adventure-prepare-state" onClick={() => prepare()}>Prepare Continuous Head-Aware Adventure</button>
      {prepareBlocked && <>
        {!timeRest && stage !== 'fitting' && <button onClick={() => { explicitPause.current=false;if (paused) resume(); setMode('child'); setHelp(false) }}>Continue Adventure</button>}
        <button onClick={cancelOperation}>Cancel Current Adventure</button>
      </>}
      <p>Successful preparation opens guided positioning automatically. Use the teacher control to return here for manual reference capture. {verified ? 'Pose signs attested for this setup.' : 'Pose signs are not attested: rotation stages will require facilitator direction confirmation; this does not block initial positioning.'}</p>
      </div>
      <label>Visual renderer<select aria-label="Visual renderer" value={visualPreference} onChange={e => setVisualPreference(e.target.value as VisualPreference)}><option value="auto">Adaptive 3D (low power)</option><option value="svg">Lightweight SVG</option></select></label>
      <details><summary>Visual rendering diagnostics (no camera data)</summary><pre>{JSON.stringify(visuals.current, null, 2)}</pre><p>CPU render submission time, not GPU completion or gaze accuracy. At most 24 visual frames/s and pixel ratio 1.25. Static flowers render only on creation/resize. The avatar is removed during collection.</p></details><p>Adult supervised prototype. No independent child usability, signing comprehension, gaze accuracy or head compensation claim. Setup and unreliable gaze controls need facilitator assistance.</p>
      <button onClick={() => setMode('child')}>{SI.child}</button><button onClick={input.onClose}>Close Adventure</button>
      <fieldset disabled={!!prepareBlocked}><legend>Choose before collection; no tuning with validation data</legend>
        {!input.calibrationStrategy&&<label>Workflow<select aria-label="Calibration workflow" value={adaptiveProtocol ? "adaptive" : "controlled"} onChange={e => setAdaptiveProtocol(e.target.value === "adaptive")}><option value="adaptive">Adaptive natural movement (learner protocol)</option><option value="controlled">Controlled eleven-condition research comparison</option></select></label>}
        {!input.calibrationStrategy&&<label>Head-aware protocol<select aria-label="M01 head-aware protocol" value={pathVersion} onChange={e => setPathVersion(e.target.value as HeadPathVersion)}><option value="m01a-efficient">M01-A shorter centre/perimeter path (experimental)</option><option value="m01-original">M01 original three-row path (research comparison)</option></select></label>}
        {input.calibrationStrategy&&<p>One shared camera/reference/model pipeline. C: nine landings, horizontal/vertical/diagonal motion, repeated non-collinear targets under six-axis head conditions, accepted-sample grid refinement; 360-second working budget and 480-second finite elapsed limit, with progressive recovery independent of sample validity. B: the existing 16-point baseline. A: unchanged efficient moving geometry. Settings and delays are provisional, not universal child optima.</p>}
        <label>Movement speed (CSS px/s)<input aria-label="M01 movement speed" type="number" min="40" max="600" value={speed} onChange={e => setSpeed(e.target.value)}/></label>
        <label>Research pursuit delay (ms)<input aria-label="M01 research delay" type="number" min="0" max="1000" value={delay} onChange={e => setDelay(e.target.value)}/></label>
        {!input.calibrationStrategy&&!(s?.adaptiveNatural ?? adaptiveProtocol) && <p>Explicit provisional delay required; zero deliberately assumes no delay. Eleven complete repeated paths, 8–16 seconds each, unchanged Full eligibility, minimum 10 spatial bins and every time quartile. Initial active budget is 180 seconds, including guidance/recovery. The experimental path retains completed samples at expiry: one explicit continuation of at most 90 additional active seconds, five-minute rest retention, no automatic extension. All quality gates and eleven conditions remain. Both path variants use the same bounded retention and continuation policy. Two targeted retries. The 2–3 minute total is a research goal, not established.</p>}
        {!input.calibrationStrategy&&(s?.adaptiveNatural ?? adaptiveProtocol) && <p>Adaptive learner protocol: seven comparable full-screen sweeps, unchanged sample and coverage gates. Optional missing-coverage guidance in the last two sweeps ends after five seconds or observed readiness. Unmet movements remain missing; initial fitting does not require all eleven conditions. Seven groups preserve the existing held-out sweep, neighbour purge and four-training-group minimum. Independent basic flowers check gaze readiness, not head robustness. Severe Full-profile tracking loss still blocks the common-cohort comparison.</p>}
        <label><input aria-label="M01 verified pose directions" type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)}/>I checked the following anatomical pose signs against actual observed movements in this setup. This is facilitator attestation, not scientific validation.</label>
        <label>Anatomical left yaw sign<select value={yaw} onChange={e => setYaw(Number(e.target.value) as 1 | -1)}><option value={1}>Positive</option><option value={-1}>Negative</option></select></label>
        <label>Upward pitch sign<select aria-label="M01 upward pitch sign" value={pitch} onChange={e => setPitch(Number(e.target.value) as 1 | -1)}><option value={-1}>Negative</option><option value={1}>Positive</option></select></label>
      </fieldset>
      {phase === 'reference-preparation' && <><p>Use the Child screen for automatic positioning and stable reference capture. Original facilitator capture remains available; all original tracker requirements still apply. Apparent face size is not physical distance.</p><button onClick={() => setMode('child')}>Start Guided Positioning</button><p>Automatic positioning: {positioning.reason}</p><p>Reference: {validReference ? 'captured and compatible' : pendingReference.current ? `Collecting stable frames: ${input.referenceAcquisition?.reason ?? input.referenceReason}` : 'Click once to request stable reference capture.'}</p>
        <button disabled={validReference || pendingReference.current || !input.running} onClick={() => { pendingReference.current = true; refresh() }}>Set Adventure Head Reference</button>
        <button disabled={!validReference || !input.features.groups.headPosition.valid} onClick={begin}>Begin Continuous Butterfly Adventure</button></>}
      {(preparing || val?.phase === 'instructions') && <><p>{condition}: {ready?.reason}. {s?.autoCondition(condition) ? 'Automatic progression requires five distinct supporting frames spanning 500 ms.' : 'Check illustrated anatomical direction throughout this block; magnitude alone cannot verify the direction.'}</p>
        <button disabled={!ready?.achieved} onClick={() => { if (val) { if (val.phase === 'paused') val.resume(performance.now()); val.confirmAction(performance.now(), true); if (val.phase === 'presentation') recovery.current.clear() } else if (s?.confirmHeadCondition(input.features, performance.now(), true)) recovery.current.clear(); setMode('child'); gate.current.reset(); refresh() }}>Facilitator: Confirm Direction and Collect</button></>}
      {timeRest && <><p>Not complete. Compatible completed samples are retained in page memory only. Missing: {summary?.continuousHead?.continuation.missingConditions.join(', ')}. Restore fresh Full tracking before continuing; parameters/reference must remain unchanged.</p>
        <button disabled={!summary?.continuousHead?.continuation.canContinue || !ready?.achieved && !input.features.profiles.full.available} onClick={() => { resume(); setMode('child') }}>Continue Missing Conditions</button>
        <button onClick={() => { s?.cancel(performance.now()); refresh() }}>Cancel and Clear Retained Samples</button>
        <p>{s?.reason}. Continuations used: {summary?.continuousHead?.continuation.extensionsUsed}/1. Rest expires after five minutes; a changed camera, viewport, reference or feature schema clears retained data.</p></>}
      {summary?.timingAudit && <p>Nominal movement per condition: {((summary.timingAudit.plannedMovementMsPerCondition ?? 0) / 1000).toFixed(2)} s. Planned sweeps plus minimum readiness/settling: {((summary.timingAudit.nominalMinimumTrainingMs ?? 0) / 1000).toFixed(1)} s, excluding movement guidance, interruptions, presentation overhead, fitting and validation. This is a planning estimate, not measured child performance.</p>}
      {summary?.timingAudit && <details><summary>Timing and missing coverage (summary only)</summary><pre>{JSON.stringify({ timing: summary.timingAudit, coverage: summary.continuousHead?.continuation }, null, 2)}</pre><button onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify({ sessionId: s?.id, pathVersion: s?.pathVersion, status: phase, timing: summary.timingAudit, coverage: summary.continuousHead?.continuation, retained: summary.retainedTrainingSamples, historicalEligible: summary.historicalCollection.eligibleObservations }, null, 2)); setMessage('Summary-only timing report copied.') } catch { setMessage('Clipboard unavailable.') } }}>Copy Timing and Recovery Report</button></details>}
      {paused && <button onClick={() => { resume(); setMode('child') }}>Resume Adventure</button>}
      <p>Collection state: {phase}; stage: {stage}; independent: {vp ?? 'not started'}. Model strategy predeclared: all-eligible; A/B/C/D compared; provisional model selected only from identical grouped development folds, never from independent validation.</p>
      {stage==='done'&&<><button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(interactionHub.selectionReport(),null,2));setMessage('Card selection diagnosis copied; no coordinates or biometric vectors.')}catch{setMessage('Clipboard unavailable. Review the diagnostics below.')}}}>Copy Card Selection Diagnosis</button><details><summary>Card selection eligibility and hit diagnosis</summary><pre>{JSON.stringify(interactionHub.selectionReport(),null,2)}</pre></details></>}
      {stage === 'done' && models.current && <button onClick={() => { if (!interactionHub.openCompatiblePractice('cursor-test')) setMessage('A compatible completed calibration and independent validation are required. Restore the existing tracking context or recalibrate.') }}>Open Continuous Cursor Test</button>}
      {stage === 'done' && models.current && <button onClick={() => { if (!interactionHub.openCompatiblePractice('picture-debug')) setMessage('Compatible completed calibration and sufficient independent validation are required. Restore tracking or recalibrate; no gaze authority was granted.') }}>Open Picture Look-and-Blink Diagnostics</button>}
      {stage === 'done' && models.current && phase === 'completed' && <button onClick={repeatValidation}>Repeat Independent Validation (frozen models; exploratory repeat)</button>}
      {input.calibrationStrategy&&stage==='done'&&quality.current?.activationAllowed&&savedRecord.current&&models.current&&v&&<button onClick={()=>setToleranceOpen(true)}>Open Existing Frozen Head Movement Validation</button>}
      {s instanceof ModularCalibrationSession&&stage==='done'&&!quality.current?.activationAllowed&&<button disabled={!s.canRefine} onClick={refineFailedRegions}>Collect Targeted Training Regions, Then Fresh Independent Validation</button>}
      {s instanceof ModularCalibrationSession&&<details><summary>Adaptive hybrid coverage and attention summary</summary><pre>{JSON.stringify(s.strategySummary(),null,2)}</pre></details>}
      {validationReport.current && <section><h3>Independent Magic Flowers</h3><HeadMovementResults report={validationReport.current}/></section>}
      {s?.adaptiveNatural && <section aria-label="Adaptive progression blockers"><h3>Adaptive progression</h3>{val && <pre>{JSON.stringify({ window: val.snapshot(), lifecycle: flowerLifecycle.current?.summary() }, null, 2)}</pre>}<p>State: {phase}; outcome: {s.reason ?? "none"}. Full-profile common eligibility remains required. Head coverage is reported separately and never prevents basic fitting.</p><pre>{JSON.stringify(summary?.adaptive?.progression, null, 2)}</pre></section>}
      <details><summary>Current summary diagnostics</summary><pre>{JSON.stringify({ calibration: summary, validation: snapshot }, null, 2)}</pre></details>
      {selection.current && <details><summary>Automatic model selection and quality</summary><pre>{JSON.stringify({ developmentSelection: selection.current, quality: quality.current, live: liveSnapshot ? { phase: liveSnapshot.phase, profile: liveSnapshot.profile, reason: liveSnapshot.reason } : null }, null, 2)}</pre><p>Independent results are never used to reselect the model. Missing or incompatible contexts require recovery/recalibration; no numerical quality threshold was changed.</p></details>}
      <ResearchResultsPanel/>
    </section> : stage === 'done' && !failed && !practiceOpen ? <CompletedLearnerMenu avatar={avatar('complete', true)} onPractice={() => { if (!interactionHub.openCompatiblePractice()) { setInteractionDestination('practice'); setPracticeOpen(true) } }} onPictures={() => { if (!interactionHub.openCompatiblePractice('pictures')) { setInteractionDestination('pictures'); setPracticeOpen(true) } }} onExit={input.onClose}/> : childSetup ? <section className="child-card child-welcome child-start" aria-label={SI.title}>
      <p className="child-instruction">{SI.look}</p>
      <SceneVisual kind="butterfly" preference={visualPreference} onReport={recordVisual('butterfly')}/>
      <div className="child-actions">{button(SI.prepare, () => void startChild())}{button(J.call, requestHelp)}</div>
    </section> : <>
      {collecting && !showAlignment && !help && !failed && target && <div className="calibration-target" role="img" aria-label={val ? SI.flowerTarget : SI.butterfly} style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%` }}><SceneVisual kind={val ? 'flower' : 'butterfly'} preference={visualPreference} hold={!!val} onReport={recordVisual(val ? 'flower' : 'butterfly')}/></div>}
      {collecting && !showAlignment && !help && !failed ? <>
        <footer className="child-quiet-actions child-actions">{s instanceof ModularCalibrationSession&&s.strategyMetadata.id==='attention-hybrid-v1'&&!val&&((s.attentionHolding&&s.recoveryPolicy.state!=='quiet'&&s.recoveryPolicy.state!=='recovering')||s.reason==='attention-eye-instability')&&<span className="hybrid-reengagement" role="status">{s.attentionHolding?SI.look:SI.holdPosition}</span>}{s?.adaptiveNatural && !val && <span className="learner-calibration-progress" role="status"><span>{(summary?.completedTargets ?? 0) >= 5 ? SI.almost : SI.calibrationInProgress}</span><progress aria-label={SI.progress} max={s.protocol.targets.length} value={summary?.completedTargets ?? 0}/></span>}{button(SI.pause, pause)}{button(J.call, requestHelp)}{button(SI.exit, input.onClose)}</footer>
      </> : <section hidden={practiceOpen} className="child-card child-welcome" aria-label={SI.title}>
        <h1>{SI.title}</h1>
        {preparationProblem && <p className="child-instruction" role="status" aria-live="polite">{SI.preparationErrors[preparationProblem]}</p>}
        {!showAlignment && <p className="child-instruction" role="status" aria-live="polite">{modularRest?SI.rest:failed ? phase === 'invalidated' || val?.phase === 'invalidated' ? s?.reason === 'continuation-retention-expired' ? SI.restExpired : SI.changed : SI.insufficient : stage === 'done' ? s?.adaptiveNatural ? quality.current?.activationAllowed ? SI.calibrationCompleted : SI.calibrationAssistance : doneInstruction : stage === 'fitting' ? s?.adaptiveNatural ? SI.checkingResults : SI.fitting : timeRest ? SI.rest : paused ? SI.paused : phase === 'reference-preparation' ? !input.headMeasurement?.valid ? positioning.reason.includes('out-of-frame') ? SI.faceOutside : SI.wait : positioning.ready ? SI.alignReady : childMovement(positioning.condition) : preparing ? childMovement(condition) : SI.welcome}</p>}
        {showHeadDemo&&!help&&avatar(condition,guideFeedback.holdAvatar)}
        {showAlignment && <div className="adaptive-alignment">
          {val && <p role="status" className="child-instruction">{val.snapshot().attempt > 1 ? SI.flowerRepeat : SI.flowerRecovery}</p>}
          {avatar(guideCue, guideFeedback.holdAvatar)}
          <HeadAlignmentGuide pose={input.features.groups.headPose.valid?input.features.groups.headPose.values:null} observation={input.observation} cameraVideoRef={input.cameraVideoRef} measurement={input.headMeasurement} reference={input.headReference}
            condition={guideCondition} correction={guideCue} initial={phase === 'reference-preparation'} readiness={guideReady} stable={alignmentStable.current || greenHandoff} verified={phase === 'reference-preparation' || !!s?.autoCondition(condition === 'return-neutral' ? 'neutral' : condition)}
            movementReadiness={rotationReady} directions={guideDirections} neutralPose={s?.neutralOrientation ?? neutralGuidePose.current}/>
        </div>}
        {failed && s?.adaptiveNatural && <p role="status" className="child-instruction">{SI.calibrationAssistance}</p>}
        {childStartup && <p className="child-instruction" role="status">{childStartup === 'camera' ? J.camera : J.waiting}</p>}
        {(help||automaticAssistance) && <section className="assistance-request" aria-label={J.call}>
          <h2>{automaticAssistance?SI.calibrationAssistance:J.requested}</h2><p>{automaticAssistance?recoveryInstruction:J.local}</p><p>{J.safe}</p>
          {automaticAssistance?<p role="status">{recoveryInstruction}</p>:preparationProblem === 'camera' ? <p>{J.camera}</p> : (preparing || val?.phase === 'instructions' || paused) && !s?.autoCondition(condition === 'return-neutral' ? 'neutral' : condition) ? <><p>{J.direction}</p><p role="status">{ready?.achieved ? SI.alignCorrect : J.notReady}</p>{button(J.confirm, confirmObservedDirection, !ready?.achieved)}</> : <p>{J.notReady}</p>}
          <TeacherInstructionVideo illustration={avatar(condition)} instruction={condition} allowPlayback={true} onPlaying={() => {}}/>
        </section>}
        <div className="child-actions">
          {timeRest && <>{continuationBlocked && <p className="child-instruction" role="status">{SI.wait}</p>}<progress aria-label={SI.progress} max={s?.protocol.targets.length ?? 11} value={summary?.completedTargets ?? 0}/><p className="child-instruction">{SI.excellent} {(summary?.completedTargets ?? 0) >= 9 ? SI.almost : ''}</p>{summary?.continuousHead?.continuation.canContinue && button(SI.continueMissing, resume)}{button(J.call, requestHelp)}</>}
          {(paused || help) && !timeRest && button(SI.resume, resume)}
          {(preparing||automaticAssistance) && button(SI.retry, retry)}
          {(stage === 'done' && quality.current?.status === 'validation-required' || stage === 'failed' && s?.phase === 'completed' && !!models.current && val?.phase === 'failed') && button(SI.retryFlowers, repeatValidation)}
          {!help && stage !== 'fitting' && button(J.call, requestHelp)}
          {['idle', 'cancelled', 'invalidated', 'insufficient-quality'].includes(phase) && button(SI.prepare, () => void startChild(), !!childStartup)}
          {prepareBlocked && button(SI.cancelAdventure, cancelOperation)}
          {button(SI.exit, input.onClose)}
        </div>
      </section>}
    </>}
    {mode === 'child' && stage === 'done' && !help && quality.current?.activationAllowed && !practiceOpen && engine.current && liveSnapshot && <GazePointer controller={engine.current} snapshot={liveSnapshot} stabilized={interactionHub.snapshot().point} child/>}
    {mode === 'child' && stage === 'done' && phase === 'completed' && practiceOpen && <div className="interaction-fullscreen">{interactionDestination === 'cursor-test' ? <ContinuousCursorTest onClose={() => setPracticeOpen(false)}/> : interactionDestination !== 'practice' ? <PictureActivityJourney researcher={interactionDestination === 'picture-debug'} onClose={() => setPracticeOpen(false)} onCalibrate={() => { setPracticeOpen(false); void startChild() }}/> : <InteractionPractice calibratedSurface onClose={() => setPracticeOpen(false)}/>}</div>}
  </div>, document.body)
}

function MovementArrow({ condition }: { condition: string }) {
  if (['neutral', 'return-neutral'].includes(condition)) return <svg className="child-arrow" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="28" fill="none" stroke="#426b45" strokeWidth="6"/><circle cx="50" cy="50" r="6" fill="#426b45"/></svg>
  const horizontal = /left|right/.test(condition), reverse = /left|up|farther/.test(condition)
  return <svg className="child-arrow" viewBox="0 0 100 100" aria-hidden="true"><g transform={`rotate(${horizontal ? reverse ? 180 : 0 : reverse ? 270 : 90} 50 50)`} fill="none" stroke="#426b45" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"><path d={/^(yaw|pitch)/.test(condition) ? 'M18 65 Q20 25 78 50 M60 30 L80 50 L60 70' : 'M20 50 H80 M60 30 L80 50 L60 70'}/></g></svg>
}
