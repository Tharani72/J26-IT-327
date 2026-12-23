import {CalibrationMethodComparison} from './CalibrationMethodComparison'
import {CALIBRATION_STRATEGIES} from '../calibration/strategyRegistry'
import type {ModularStrategyId} from '../calibration/modularSession'
import { SavedCalibrationPanel } from './SavedCalibrationPanel'
import { useReportCheckpoint } from '../research/useReportCheckpoint'
import type { RefObject } from 'react'
import type { HeadMeasurement } from '../geometry/faceGeometry'
import { ContinuousButterflyAdventure } from './ContinuousButterflyAdventure'
import { SI } from '../localisation/si'
import { adventureCanConfirm } from '../adventure/presentation'
import { AdventureActive, AdventureSetup } from './ButterflyAdventure'
import { AdventureTarget, GardenBackdrop } from './AdventureArt'
import { ResearchResultsPanel } from './ResearchResultsPanel'
import { calibrationResult, researchResults } from '../research/results'
import { HeadMovementGuide } from './HeadMovementGuide'
import type { HeadCalibrationCondition } from '../calibration/headAware'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { sameContext, type CaptureContext } from '../contracts'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { FeatureProfile } from '../features/featureSchema'
import { FullscreenSession } from '../browser/fullscreenSession'
import { createViewportMonitor } from '../coordinates/viewportContext'
import type { ViewportContext } from '../coordinates/contracts'
import { CalibrationSession } from '../calibration/session'
import type { CalibrationMethod } from '../calibration/motion'
import type { Layout } from '../calibration/protocol'
import './calibration.css'
import type { ChinStatus } from '../validation/gazeHeadProtocol'
import type { CalibrationMethodReport } from '../calibration/researchReport'
import { ModelDiagnostics } from './ModelDiagnostics'
import type { HeadReference } from '../geometry/relativeHead'
import { HEAD_REFERENCE_WINDOW, type ReferenceAcquisition, type ReferenceCaptureResult } from '../geometry/headReference'
import { CalibrationQualityPanel } from './CalibrationQualityPanel'

export interface CalibrationInput {
  observation?: import('../contracts').FaceObservation|null
  requestSavedCamera?: (id:string)=>Promise<void>
  cameraDetails?: import('../contracts').CameraDetails | null
  restoreReference?: (reference:HeadReference)=>boolean
  restoreReferenceWithStatus?: (reference:HeadReference)=>import('../geometry/headReference').SavedReferenceRestoration
  resetReference?: ()=>void
  requestCamera?: () => Promise<void>
  cameraFailure?: boolean
  cameraVideoRef?: RefObject<HTMLVideoElement | null>
  headMeasurement?: HeadMeasurement; previewMirrored?: boolean
  features: UnifiedFeatures; trackingContext: CaptureContext | null; running: boolean
  referenceReady: boolean; captureReference: () => boolean | void | ReferenceCaptureResult
  referenceReason?: string | null; referenceSampleCount?: number; trackingFps?: number
  headReference?: HeadReference | null
  referenceAcquisition?: ReferenceAcquisition; chinStatus?: ChinStatus
}
export function CalibrationPanel({ onSurfaceChange, launchRequest = 0, researcher = true, ...input }: CalibrationInput & { onSurfaceChange?: (open: boolean) => void; launchRequest?: number; researcher?: boolean }) {
  const [savedRequest,setSavedRequest]=useState(0)
 const [strategy,setStrategy]=useState<ModularStrategyId>('attention-hybrid-v1')
  const [open, setOpen] = useState<'developer' | 'adventure' | 'smart' | 'smart-researcher' | 'targeted' | 'modular' | null>(null)
  useEffect(() => { onSurfaceChange?.(!!open) }, [open, onSurfaceChange])
  useEffect(() => { if (launchRequest > 0) setSavedRequest(n=>n+1) }, [launchRequest])
  return <><SavedCalibrationPanel {...input} launchRequest={savedRequest} onNoSaved={()=>setOpen('smart')} onTargeted={()=>setOpen('targeted')} researcher={researcher} onSurfaceChange={onSurfaceChange}/><section aria-label="Primary 3D Smart Calibration"><button lang="si" onClick={() => setSavedRequest(n=>n+1)}>{SI.launch}</button></section>
    <section hidden={!researcher} aria-label="Researcher Mode experimental calibration workflows"><button onClick={() => setOpen('smart-researcher')}>Open Smart Calibration Researcher Mode</button><p>Researcher Mode only: alternative calibration protocols and manual model experiments.</p><label>Calibration comparison strategy<select aria-label="Calibration comparison strategy" value={strategy} onChange={e=>setStrategy(e.target.value as ModularStrategyId)}>{CALIBRATION_STRATEGIES.filter(s=>s.enabled).map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label><button onClick={()=>setOpen('modular')}>Open Selected Calibration Strategy</button><button onClick={() => setOpen('developer')}>Open Developer Calibration</button><button onClick={() => setOpen('adventure')}>Open Butterfly Adventure prototype</button></section>
    {!open && researcher && <><CalibrationMethodComparison/><ResearchResultsPanel /></>}
    {open==='modular'&&<ContinuousButterflyAdventure {...input} calibrationStrategy={strategy} initialMode="researcher" onClose={()=>setOpen(null)}/>}
    {(open === 'smart' || open === 'smart-researcher') && <ContinuousButterflyAdventure {...input} initialMode={open === 'smart-researcher' ? 'researcher' : 'child'} onClose={() => setOpen(null)} />}
    {open && open !== 'smart' && open !== 'smart-researcher' && open !== 'modular' && <CalibrationSurface {...input} initialLayout={open==='targeted'?'cross5':'grid9'} initialProfile="full" adventure={open === 'adventure'} onClose={() => setOpen(null)} />}</>
}
export function CalibrationSurface({ features, trackingContext, running, referenceReady, captureReference, referenceReason = null, referenceSampleCount = 0, trackingFps = 0, headReference = null, referenceAcquisition, chinStatus = null, onClose, adventure = false,initialLayout='grid9',initialProfile='full' }: CalibrationInput & { onClose: () => void; adventure?: boolean;initialLayout?:Layout;initialProfile?:FeatureProfile }) {
  const surfaceRef = useRef<HTMLDivElement>(null)
  const owner = useRef<FullscreenSession | null>(null)
  const session = useRef<CalibrationSession | null>(null)
  const calibrationReference = useRef<HeadReference | null>(null)
  const referenceRequest = useRef<{ sessionId: string; context: CaptureContext; lastAttemptFrame: number | null; publishing: boolean } | null>(null)
  const [referenceFeedback, setReferenceFeedback] = useState({ phase: 'idle', reason: '' })
  const inputRef = useRef({ features, trackingContext, running })
  inputRef.current = { features, trackingContext, running }
  const viewportRef = useRef<ViewportContext | null>(null)
  const opener = useRef(document.activeElement)
  const [viewport, setViewport] = useState<ViewportContext | null>(null)
  const [, render] = useState(0)
  const [layout, setLayout] = useState<Layout>(initialLayout), [profile, setProfile] = useState<FeatureProfile>(initialProfile)
  const [method, setMethod] = useState<CalibrationMethod>(adventure ? 'headAware' : 'static')
  const [speed, setSpeed] = useState('140'), [delay, setDelay] = useState('')
  const [message, setMessage] = useState('')
  const [summaryExpanded, setSummaryExpanded] = useState(false)
  const [methodReports, setMethodReports] = useState<{ report: CalibrationMethodReport; viewportId: string; revision: number; capture: CaptureContext | null; referenceId: string | null }[]>([])
  const [liveView, setLiveView] = useState(false)
  const alive = useRef(false)
  const refresh = () => render(value => value + 1)
  const validateContext = () => {
    const current = inputRef.current, view = viewportRef.current
    if (view) session.current?.checkContext(view, current.trackingContext, current.features.metadata.reference.id, current.running, performance.now())
    if (session.current?.phase === 'invalidated') researchResults.validity(session.current.id, 'invalidated', session.current.reason ?? 'Calibration context changed.')
  }
  useEffect(() => {
    alive.current = true
    const surface = surfaceRef.current!, oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const monitor = createViewportMonitor(surface), fullscreen = new FullscreenSession(surface)
    owner.current = fullscreen
    const update = (view: ViewportContext) => { viewportRef.current = view; setViewport(view); validateContext(); refresh() }
    update(monitor.getSnapshot())
    const unsubscribe = monitor.subscribe(update)
    const fullscreenError = () => setMessage('Fullscreen unavailable. Non-fullscreen development fallback remains available.')
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && document.fullscreenElement === surface) void fullscreen.exit() }
    const visibility = () => { if (document.hidden) { session.current?.pause(performance.now()); refresh() } }
    document.addEventListener('fullscreenerror', fullscreenError)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('visibilitychange', visibility)
    let animation = 0
    const animate = () => {
      if (session.current?.moving && session.current.phase === 'collecting') { session.current.presentMotion(performance.now()); refresh() }
      animation = requestAnimationFrame(animate)
    }
    animation = requestAnimationFrame(animate)
    const timer = window.setInterval(() => { validateContext(); session.current?.tick(performance.now()); refresh() }, 50)
    surface.focus()
    return () => {
      alive.current = false; cancelAnimationFrame(animation); window.clearInterval(timer); unsubscribe(); monitor.dispose(); fullscreen.dispose(); owner.current = null
      if (session.current && session.current.phase !== 'invalidated') researchResults.validity(session.current.id, 'closed', 'Calibration surface closed; fitted model state released. Historical reports remain.')
      session.current?.cancel(performance.now()); session.current = null; viewportRef.current = null
      calibrationReference.current = null
      referenceRequest.current = null
      document.removeEventListener('fullscreenerror', fullscreenError); document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('visibilitychange', visibility)
      document.body.style.overflow = oldOverflow
      if (opener.current instanceof HTMLElement) opener.current.focus()
    }
  }, [])
  useEffect(() => {
    validateContext()
    if (viewportRef.current) session.current?.observe(features, viewportRef.current, performance.now())
    refresh()
  }, [features, trackingContext, running])
  const current = session.current, phase = current?.phase ?? 'idle'
  useReportCheckpoint(current)
  useLayoutEffect(() => {
    if (phase === 'completed' && current) researchResults.record(current.id, current.method, 'calibration', 'completion', { ...calibrationResult(current), ...(adventure ? { presentation: 'butterfly-adventure-v1' } : {}) })
    if (phase === 'cancelled' && current) researchResults.validity(current.id, 'cleared', 'Calibration cancelled; active samples/models cleared.')
  }, [phase, current])
  const referenceValid = !!headReference && features.metadata.reference.available && !!features.metadata.reference.id
    && !!trackingContext && sameContext(headReference.context, trackingContext)
  const freshHead = !!features.metadata.identity && features.groups.headPosition.valid
    && performance.now() - features.metadata.identity.timestampMs <= HEAD_REFERENCE_WINDOW.maxGapMs
  const beginReady = profile !== 'full' || (referenceValid && freshHead)
  const attemptReference = () => {
    const request = referenceRequest.current
    if (!request) return
    request.lastAttemptFrame = referenceAcquisition?.frameId ?? features.metadata.identity?.frameId ?? null
    let result: ReturnType<typeof captureReference>
    try { result = captureReference() }
    catch (error) {
      referenceRequest.current = null
      setReferenceFeedback({ phase: 'failed', reason: error instanceof Error ? error.message : 'reference-capture-error' }); return
    }
    if (result === true || (result && typeof result === 'object' && ['captured', 'already-set'].includes(result.status))) {
      request.publishing = true
      setReferenceFeedback({ phase: 'publishing', reason: 'waiting-for-compatible-reference-publication' })
    } else {
      const reason = result && typeof result === 'object' ? result.reason : referenceAcquisition?.reason ?? 'capture-not-accepted'
      // A failed one-shot freshness/window check keeps the explicit request pending.
      setReferenceFeedback({ phase: 'pending', reason })
    }
  }
  const requestReference = () => {
    if (!current || phase !== 'reference-preparation' || !running || !trackingContext) {
      setReferenceFeedback({ phase: 'failed', reason: 'camera-or-calibration-context-unavailable' }); return
    }
    referenceRequest.current = { sessionId: current.id, context: { ...trackingContext }, lastAttemptFrame: null, publishing: false }
    setReferenceFeedback({ phase: 'pending', reason: 'collecting-stable-frames' })
    attemptReference()
  }
  useEffect(() => {
    const request = referenceRequest.current
    if (!request) return
    if (phase !== 'reference-preparation' || !current || current.id !== request.sessionId || !running || !trackingContext || !sameContext(request.context, trackingContext)) {
      const reason = phase === 'cancelled' ? 'capture-request-cancelled' : phase === 'invalidated' ? current?.reason ?? 'calibration-invalidated'
        : !running ? 'camera-tracking-ended' : !trackingContext ? 'tracking-context-unavailable' : 'capture-context-ended-or-changed'
      referenceRequest.current = null; setReferenceFeedback({ phase: 'failed', reason }); return
    }
    if (referenceValid) {
      referenceRequest.current = null; setReferenceFeedback({ phase: 'captured', reason: 'reference-successfully-captured' }); return
    }
    const frame = referenceAcquisition?.frameId ?? features.metadata.identity?.frameId ?? null
    if (!request.publishing && referenceReady && frame !== null && frame !== request.lastAttemptFrame) attemptReference()
  }, [phase, current, running, trackingContext, referenceValid, referenceReady, referenceAcquisition, features, captureReference])
  useLayoutEffect(() => { if (phase !== 'completed') setLiveView(false) }, [phase])
  useLayoutEffect(() => { if (['idle', 'cancelled', 'invalidated'].includes(phase)) calibrationReference.current = null }, [phase])
  const presentation = current?.presentationId
  // Double animation frame gives the new target a paint before the settling clock.
  useLayoutEffect(() => {
    if (phase !== 'target-presentation' || !presentation) return
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { session.current?.presented(presentation, performance.now()); refresh() }) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [phase, presentation])
  const summary = current?.summary()
  const headReadiness = method === 'headAware' && current ? current.headReadiness(features, performance.now()) : null
  const headPreparing = method === 'headAware' && ['head-instruction', 'head-recovery', 'target-retry-required'].includes(phase)
  useEffect(() => {
    if (!adventure || !current || phase !== 'head-instruction' || !adventureCanConfirm(current.target.headCondition!, !!headReadiness?.achieved)) return
    validateContext()
    if (current.phase === 'head-instruction' && current.confirmHeadCondition(inputRef.current.features, performance.now())) refresh()
  }, [adventure, phase, presentation, features, headReadiness?.achieved])
  const preparationReason = referenceValid ? 'reference-successfully-captured' : referenceAcquisition?.reason ?? referenceReason ?? 'no-current-observation'
  const progressFrames = referenceValid ? headReference!.sampleCount : referenceAcquisition?.sampleCount ?? referenceSampleCount
  const progressSpan = referenceValid ? headReference!.windowEndMs - headReference!.windowStartMs : referenceAcquisition?.spanMs ?? 0
  const preparationMessage = referenceValid ? 'Reference successfully captured.'
    : referenceFeedback.phase === 'failed' ? `Capture failed: ${referenceFeedback.reason}.`
      : referenceFeedback.phase === 'publishing' ? 'Reference captured; waiting for compatible publication.'
        : !running || !referenceAcquisition?.geometryValid || preparationReason === 'latest-frame-too-old'
          ? `Waiting for camera observations: ${preparationReason}.`
          : `Collecting stable frames${referenceRequest.current ? ' for your capture request' : ''}: ${preparationReason}.`
  const calibrationReport = () => JSON.stringify({ ...current?.summary(), referencePreparation: { status: referenceValid ? 'captured' : referenceFeedback.phase,
    reason: referenceFeedback.phase === 'failed' ? referenceFeedback.reason : preparationReason, requested: !!referenceRequest.current,
    distinctFrames: progressFrames, spanMs: progressSpan,
    frameId: referenceAcquisition?.frameId ?? null, frameTimestampMs: referenceAcquisition?.timestampMs ?? null,
    readyForCapture: referenceReady, readyForTargets: beginReady, lastResetReason: referenceAcquisition?.resetReason ?? null,
    lastAcquisitionWindowResetReason: referenceAcquisition?.resetReason ?? null, referenceRetained: referenceValid,
    resetReasonMeaning: 'Historical tracker/acquisition-window event; a temporary geometry failure does not itself replace the captured reference.' } }, null, 2)
  const copyCalibrationReport = async () => {
    try { await navigator.clipboard.writeText(calibrationReport()); if (alive.current) setMessage('Status-only report copied; no feature vectors.') }
    catch { if (alive.current) setMessage('Clipboard unavailable; inspect the status-only summary.') }
  }
  const activeTarget = current && ['head-instruction', 'head-recovery', 'target-presentation', 'settling', 'collecting', 'target-accepted', 'target-retry-required'].includes(phase) ? current.target : null
  const act = (operation: (value: CalibrationSession, now: number) => void) => { if (session.current) operation(session.current, performance.now()); refresh() }
  const setupVisible = !current?.active || phase === 'reference-preparation'
  const movingSetup = method !== 'static' && setupVisible
  const modeName = method === 'headAware' ? 'Head-Aware' : method === 'continuous' ? 'Continuous' : 'Hybrid'
  const settingsReasons = [
    ...(!running || !trackingContext ? ['Close Calibration, select a camera and click Start Camera in the Tracking Lab, then reopen calibration and enter fullscreen.'] : []),
    ...(!viewport?.valid ? [`Viewport unavailable: ${viewport?.reason ?? 'initializing'}. Wait for the surface to align; enlarge the window if needed.`] : []),
    ...(viewport?.valid && Math.min(viewport.width, viewport.height) * Math.min(current?.protocol.margin ?? .1, method === 'static' ? .1 : .08) < 18 ? ['Enlarge the viewport so the entire target fits inside its safe margin.'] : []),
    ...(['continuous', 'hybrid'].includes(method) && !delay.trim() ? ['Enter a research pursuit delay from 0 to 1000 ms. Enter 0 only to deliberately assume zero delay; no value is scientifically established.'] : []),
    ...(['continuous', 'hybrid'].includes(method) && delay.trim() && (!Number.isFinite(Number(delay)) || Number(delay) < 0 || Number(delay) > 1000) ? ['Research pursuit delay must be a finite number from 0 to 1000 ms.'] : []),
    ...(['continuous', 'hybrid'].includes(method) && (!speed.trim() || !Number.isFinite(Number(speed)) || Number(speed) < 40 || Number(speed) > 600) ? ['Select a movement speed from 40 to 600 CSS px/s.'] : []),
  ]
  const begin = () => { if (phase === 'reference-preparation' && beginReady) act((value, now) => { if (value.begin(features.metadata.reference.id, now)) { calibrationReference.current = headReference; referenceRequest.current = null } }) }
  const reset = () => { if (session.current) researchResults.validity(session.current.id, 'cleared', 'Calibration reset; active samples/models cleared.'); session.current?.cancel(performance.now()); session.current = null; referenceRequest.current = null; setReferenceFeedback({ phase: 'idle', reason: '' }); refresh() }
  const beginExplanation = phase !== 'reference-preparation' ? `Click Prepare ${modeName} Calibration first, then capture the head reference.`
    : !running || !trackingContext ? 'Camera tracking is unavailable. Close this surface, restart the camera and prepare a new calibration.'
      : !beginReady ? referenceValid ? `Wait for fresh compatible head observations: ${features.groups.headPosition.reason ?? 'keep the entire face visible'}.`
        : features.metadata.reference.id ? 'The existing reference is incompatible. Cancel, reset the head reference in the Tracking Lab, then prepare a new calibration.'
          : 'Click Set Calibration Head Reference and remain still until capture succeeds. No reference or feature check is bypassed.'
        : method === 'headAware' ? 'Ready. Start Head-Aware Calibration begins guided conditions across five screen regions. Confirm each comfortable action.' : method === 'hybrid' ? 'Ready. Start Hybrid Calibration begins the static targets, then automatically continues to the moving target.'
          : 'Ready. Click Start Continuous Calibration; the target appears, settles, then moves.'
  const start = () => {
    if (!viewport || !trackingContext || settingsReasons.length) return
    if (session.current) researchResults.validity(session.current.id, 'cleared', 'New calibration replaces active samples/models.')
    session.current?.cancel(performance.now())
    calibrationReference.current = null
    referenceRequest.current = null; setReferenceFeedback({ phase: 'idle', reason: '' })
    const next = new CalibrationSession({ layout, profile, method, speedPxPerSecond: Number(speed), pursuitDelayMs: delay.trim() ? Number(delay) : null })
    if (next.start(viewport, trackingContext, performance.now())) { next.prepare(performance.now()); session.current = next; setMessage('') }
    else setMessage('Viewport too small for the complete visible target; enlarge it before calibration.')
    refresh()
  }
  const modelPanel = phase === 'completed' && current && viewport && <ModelDiagnostics adventure={adventure} key={current.id} session={current} viewport={viewport}
        validate={() => { validateContext(); return session.current === current && current.phase === 'completed' }}
        surface={surfaceRef.current!} liveInput={{ features, trackingContext, running, trackingFps, clockMs: performance.now(), reference: headReference, calibrationReference: calibrationReference.current, chinStatus }} onLiveModeChange={setLiveView} onResearchReport={report => setMethodReports(previous => [...previous.filter(item => item.report.sessionId !== report.sessionId), { report, viewportId: viewport.id, revision: viewport.revision, capture: trackingContext ? { ...trackingContext } : null, referenceId: features.metadata.reference.id }])} />
  return createPortal(<div className={`calibration-surface${adventure ? ' adventure' : ''}`} role="dialog" aria-modal="true" data-calibration-phase={phase} aria-label={adventure ? 'Butterfly Adventure' : 'Developer Calibration'} tabIndex={-1} ref={surfaceRef}
    onKeyDown={event => {
      if (event.key !== 'Tab') return
      const controls = Array.from(surfaceRef.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary')).filter(element => element.getClientRects().length > 0)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === surfaceRef.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }}>
    {adventure && <GardenBackdrop />}
    {activeTarget && <div className="calibration-target" role="img" aria-label={`Calibration target ${activeTarget.id}`}
      style={{ left: `${activeTarget.point.x * 100}%`, top: `${activeTarget.point.y * 100}%` }}>{adventure && <AdventureTarget />}</div>}
    {activeTarget && adventure && summary && <AdventureActive condition={activeTarget.headCondition as HeadCalibrationCondition} phase={phase} completed={summary.completedTargets} total={summary.totalTargets} targetY={activeTarget.point.y} readiness={headReadiness}
      onConfirm={() => act((value, now) => { value.confirmHeadCondition(inputRef.current.features, now) })}
      onPause={() => act((value, now) => value.pause(now))} onRetry={() => act((value, now) => value.restartHeadCondition(now))}
      onCancel={() => act((value, now) => value.cancel(now))} onExit={onClose}/>}
    {activeTarget && !adventure && <div className="calibration-live" aria-live="polite" style={method === 'headAware' ? { maxHeight: headPreparing ? '48%' : '15%', background: '#17313d', ...(activeTarget.point.y > .5 ? { top: 0, bottom: 'auto' } : {}) } : undefined}>
      <span>Status: <output aria-label="Calibration status">{phase}</output> · Targets {summary?.completedTargets}/{summary?.totalTargets} · Samples {current!.pendingCount}/{current!.timing.minSamples} · {viewport?.surfaceFullscreen ? 'Fullscreen' : 'Development fallback'}</span>
      <span>{phase === 'settling' ? 'Let your eyes settle.' : phase === 'collecting' ? (summary?.motion?.holding ? 'Tracking unavailable: movement paused. Restore valid tracking; fresh settling is required.' : current?.moving ? 'Follow the moving target with your eyes.' : 'Look at the target.') : phase === 'target-retry-required' ? 'Insufficient observations; retry.' : ''}</span>
      {summary?.headAware && <>
        <span aria-label="Head-aware instruction">{summary.headAware.condition}: {headPreparing ? 'Follow the visual guide, then look at the dot before confirming.' : 'Hold your head position and look at the dot.'}</span>
        {headPreparing && <>
          <HeadMovementGuide condition={summary.headAware.condition as HeadCalibrationCondition} />
          <div className="head-readiness" role="status" aria-label="Head movement feedback" data-status={headReadiness?.status}>
            <strong>{headReadiness?.status === 'face-outside' ? 'Face outside camera frame. ' : ''}{headReadiness?.reason}</strong>
            <progress aria-label="Head movement readiness" max={1} value={headReadiness?.progress ?? 0} />
            <span>Cell {summary.currentTarget.number}/{summary.totalTargets}; {summary.completedTargets} completed. Retry {summary.currentTarget.retries}.</span>
          </div>
          {phase === 'head-instruction' && <button disabled={!headReadiness?.achieved} onClick={() => act((value, now) => { value.confirmHeadCondition(inputRef.current.features, now) })}>Confirm Head Condition and Collect</button>}
          <button onClick={() => act((value, now) => value.restartHeadCondition(now))}>Retry Head Condition</button>
        </>}
        {phase === 'head-recovery' && <p>Collection paused. Restore the requested condition and fresh valid tracking; settling restarts automatically. Reference and completed cells are preserved.</p>}
        {!headPreparing && <span>Hold position. {phase === 'collecting' ? 'Collecting valid observations.' : 'Let your eyes settle.'}</span>}
      </>}
      <button onClick={() => act((value, now) => value.pause(now))}>Pause Calibration</button>
      {phase === 'target-retry-required' && <button onClick={() => act((value, now) => value.retry(now))}>Retry Target</button>}
      <button onClick={() => act((value, now) => value.cancel(now))}>Cancel Calibration</button>
    </div>}
    {activeTarget && summary && method !== 'headAware' && <CalibrationQualityPanel compact summary={summary} target={activeTarget.point} onCopy={() => void copyCalibrationReport()} notice={message} />}
    {!activeTarget && <div className={`calibration-toolbar${movingSetup ? ' calibration-setup' : ''}`} hidden={liveView && phase === 'completed'}>
      <div className="calibration-toolbar-content">
      {adventure ? <AdventureSetup completed={summary?.completedTargets ?? 0} condition={current?.target.headCondition ?? 'neutral'} phase={phase} fullscreen={!!viewport?.surfaceFullscreen} blocked={settingsReasons.length > 0 || !viewport?.surfaceFullscreen} referenceReady={running && !referenceRequest.current && (referenceAcquisition?.geometryValid ?? referenceReady)} referenceCaptured={referenceValid} ready={beginReady}
        onFullscreen={async () => { const error = await owner.current?.enter(); if (alive.current) setMessage(error ?? '') }} onPrepare={start} onReference={requestReference} onBegin={begin}
        onResume={() => act((value, now) => value.resume(now))} onRetry={() => act((value, now) => value.retry(now))} onCancel={() => act((value, now) => value.cancel(now))} onReset={reset} onExit={onClose}>
        <details className="adventure-facilitator"><summary>Facilitator: tracking and reference details</summary><p>{adventure && !viewport?.surfaceFullscreen ? message || 'Enter Adventure Fullscreen before preparing; fullscreen keeps target coordinates compatible.' : settingsReasons.join(' ') || message || beginExplanation}</p><p>{preparationMessage}</p><output aria-label="Calibration status">{phase}</output></details>
        {!liveView && !current?.active && <ResearchResultsPanel />}
        {modelPanel && <details className="adventure-facilitator"><summary>Facilitator: fitting and Magic Flowers</summary>{modelPanel}</details>}
      </AdventureSetup> : <>
      <h2 id="calibration-title">Developer Calibration</h2>
      <p>Adult developer only. Follow the target with your eyes. Intended gaze labels; fixation is not verified.</p>
      <p>{viewport?.surfaceFullscreen ? 'Fullscreen active' : 'Non-fullscreen development fallback'} · Status: <output aria-label="Calibration status">{phase}</output></p>
      <div className="calibration-actions">
        <button disabled={!!viewport?.surfaceFullscreen} onClick={async () => { const error = await owner.current?.enter(); if (alive.current) { setMessage(error ?? ''); surfaceRef.current?.focus() } }}>Enter Calibration Fullscreen</button>
        <button disabled={!viewport?.surfaceFullscreen} onClick={() => void owner.current?.exit()}>Exit Calibration Fullscreen</button>
        <button onClick={onClose}>Close Calibration</button>
      </div>
      {setupVisible && <fieldset className="calibration-actions calibration-settings" disabled={phase === 'reference-preparation'}>
        <label>Calibration mode <select aria-label="Calibration mode" value={method === 'static' ? layout : method} onChange={event => {
          const value = event.target.value
          if (value === 'continuous' || value === 'hybrid' || value === 'headAware') { setMethod(value); if (value === 'headAware') setProfile('full'); if (value === 'hybrid' && layout === 'cross5') setLayout('grid9') }
          else { setMethod('static'); setLayout(value as Layout) }
        }}><option value="cross5">Static 5-point</option><option value="grid9">Static 9-point</option><option value="grid16">Static 16-point</option><option value="continuous">Continuous moving target</option><option value="hybrid">Hybrid static and continuous</option><option value="headAware">Head-Aware Calibration (developer)</option></select></label>
        <label hidden={method === 'continuous' || method === 'headAware'}>Layout <select aria-label="Layout" value={layout} onChange={event => setLayout(event.target.value as Layout)}><option value="cross5" disabled={method === 'hybrid'}>Five-point cross</option><option value="grid9">Nine-point grid</option><option value="grid16">Sixteen-point grid</option></select></label>
        <label>Required profile <select aria-label="Required profile" disabled={method === 'headAware'} value={profile} onChange={event => setProfile(event.target.value as FeatureProfile)}><option value="full">Full (18)</option><option value="eyeRotation">Eye + rotation (13)</option><option value="eyeOnly">Eye only (10)</option></select></label>
        {['continuous', 'hybrid'].includes(method) && <>
          <label>Movement speed (CSS px/s) <input aria-label="Movement speed" type="number" min="40" max="600" value={speed} onChange={event => setSpeed(event.target.value)} /></label>
          <label>Research pursuit delay (ms) <input aria-label="Research pursuit delay" type="number" min="0" max="1000" placeholder="Explicit value required" value={delay} onChange={event => setDelay(event.target.value)} /></label>
          <p>Choose a delay hypothesis explicitly (0 means deliberately assuming zero). It is not validated or automatically tuned. Collection can slow the requested speed to preserve sample coverage.</p>
        </>}
        {method === 'static' && phase !== 'reference-preparation' && <><button onClick={start} disabled={settingsReasons.length > 0}>Start Calibration</button><button onClick={reset}>Reset Calibration</button></>}
      </fieldset>}
      {phase === 'reference-preparation' && method !== 'static' && <p>{method === 'headAware' ? 'Head-Aware preparation is active. The mode and Full profile are locked for this session.' : 'Preparation is active. Speed, delay and mode remain visible and are locked for this session.'} Use Reset Calibration to edit them before collecting targets.</p>}
      {!running && <p>Start the camera in the Tracking Lab before starting calibration.</p>}
      {!viewport?.valid && <p role="status">Viewport unavailable: {viewport?.reason ?? 'initializing'}</p>}
      {phase === 'reference-preparation' && <>
        <p>{profile === 'full' ? 'Remain comfortable and still briefly to set a head reference. Natural head movement is allowed afterwards.' : 'Reference optional for this profile. Use the existing reference if available.'}</p>
        <p>Reference capture: {features.metadata.reference.id ? 'Reference already set; no replacement is needed. Use Begin Targets when compatible.'
          : !running ? 'Unavailable: camera is not tracking.' : referenceReady ? 'Ready: stable observations are available.'
            : referenceAcquisition?.geometryValid ? 'Collecting stable observations. Click Set once to request capture when the validity window is ready.'
            : `Unavailable: awaiting stable fresh head observations (${referenceSampleCount}/8 distinct frames and at least 500 ms). ${referenceReason ?? 'Keep the face visible and still briefly.'}`}</p>
        <p role="status" aria-label="Reference capture feedback" aria-live="polite">{preparationMessage}</p>
        <p>Reference capture progress: {progressFrames}/{HEAD_REFERENCE_WINDOW.minSamples} distinct frames; {progressSpan.toFixed(0)}/{HEAD_REFERENCE_WINDOW.minSpanMs} ms; motion spread must remain ≤ {HEAD_REFERENCE_WINDOW.maxSpread * 100}%.</p>
        <progress aria-label="Reference stable frame progress" max={HEAD_REFERENCE_WINDOW.minSamples} value={Math.min(progressFrames, HEAD_REFERENCE_WINDOW.minSamples)} />
        <progress aria-label="Reference stable time progress" max={HEAD_REFERENCE_WINDOW.minSpanMs} value={Math.min(progressSpan, HEAD_REFERENCE_WINDOW.minSpanMs)} />
        <p>Begin Targets: {profile !== 'full' ? 'Ready: this profile does not require a head reference.' : beginReady ? 'Ready: compatible head reference set.'
          : `Unavailable: ${referenceValid ? 'fresh compatible head observations required' : features.metadata.reference.reason ?? 'compatible reference required'}. Capture a stable reference first; no validity check is bypassed.`}</p>
        {method === 'static' && <><button disabled={!!referenceRequest.current || !!features.metadata.reference.id || !running || !(referenceAcquisition?.geometryValid ?? referenceReady)} onClick={requestReference}>Set Calibration Head Reference</button>
        <button disabled={!beginReady} onClick={begin}>Begin Targets</button></>}
      </>}
      <div className="calibration-actions">
        <button disabled={!current?.active || ['paused', 'reference-preparation', 'preparing'].includes(phase)} onClick={() => act((value, now) => value.pause(now))}>Pause Calibration</button>
        <button disabled={phase !== 'paused'} onClick={() => act((value, now) => value.resume(now))}>Resume Calibration</button>
        <button disabled={phase !== 'target-retry-required'} onClick={() => act((value, now) => value.retry(now))}>Retry Target</button>
        <button disabled={!current || ['cancelled', 'invalidated'].includes(phase)} onClick={() => act((value, now) => value.cancel(now))}>Cancel Calibration</button>
      </div>
      {summary && !liveView && <>
        <p>Targets: {summary.completedTargets}/{summary.totalTargets} · Current samples: {summary.pendingObservations}/{current!.timing.minSamples} · Coverage: {Math.round(summary.pendingCoverageMs)} ms</p>
        <p>{phase === 'settling' ? 'Let your eyes settle on the target.' : phase === 'collecting' ? 'Keep looking at the target; collecting eligible observations.' : phase === 'target-retry-required' ? 'Not enough eligible observations. Retry this target.' : phase === 'paused' ? 'Paused. Resume repeats this target with fresh settling.' : ''}</p>
        {summary.reason && <p role="status">{summary.reason}</p>}
        {phase === 'invalidated' && <p role="status">Recalibration required. Fullscreen exit, resize, camera or reference changes invalidate this coordinate context; Fit Models is removed because those samples are incompatible. Stay in this fullscreen surface to fit, validate and test live. The previous samples, models and live predictions cannot be reused in this context.</p>}
        {!['preparing', 'reference-preparation'].includes(phase) && <CalibrationQualityPanel summary={summary} />}
        <details onToggle={event => setSummaryExpanded(event.currentTarget.open)}><summary>Calibration summary</summary><pre aria-label="Active calibration summary JSON">{summaryExpanded || ['cancelled', 'invalidated'].includes(phase) ? calibrationReport() : 'Expand to format the active summary, or use Copy Calibration Report.'}</pre></details>
        <button onClick={() => void copyCalibrationReport()}>Copy Calibration Report</button>
      </>}
      {methodReports.length > 0 && <details><summary>Calibration method comparison (summary only)</summary>
        <p>Compare only compatible camera, reference and viewport conditions. A delay/lambda change after viewing validation is a new research condition, not an independently validated improvement.</p>
        <table><thead><tr><th>Method</th><th>Static / continuous / head-aware</th><th>Coverage</th><th>Independent validation</th><th>Mean validation error A / B / C (px)</th><th>Context</th></tr></thead><tbody>{methodReports.map(({ report, viewportId, revision, capture, referenceId }) => <tr key={report.sessionId}><td>{report.method} ({report.layout})</td><td>{report.staticSamples} / {report.continuousSamples} / {report.headAwareSamples}</td><td>{report.spatialCoverage.occupiedBins}/16</td><td>{report.headMovementValidation ? 'Head-movement validation completed' : report.independentValidation ? 'Fixed-target validation completed' : 'Not tested'}</td><td>{report.headMovementValidation?.profiles.map(result => result.commonFrameMetrics?.meanErrorCssPx.toFixed(2) ?? 'Unavailable').join(' / ') ?? report.independentValidation?.profiles.map(result => result.metrics?.meanEuclideanCssPx.toFixed(2) ?? 'Unavailable').join(' / ') ?? 'Not tested'}</td><td>{viewport?.id === viewportId && viewport?.revision === revision && !!capture && !!trackingContext && sameContext(capture, trackingContext) && referenceId === features.metadata.reference.id ? 'Compatible camera, reference and viewport' : 'Incompatible: recalibration required'}</td></tr>)}</tbody></table>
        <button onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify(methodReports.map(item => ({ ...item.report, compatibleWithCurrentContext: viewport?.id === item.viewportId && viewport?.revision === item.revision && !!item.capture && !!trackingContext && sameContext(item.capture, trackingContext) && item.referenceId === features.metadata.reference.id })), null, 2)); if (alive.current) setMessage('Summary-only method reports copied.') } catch { if (alive.current) setMessage('Clipboard unavailable.') } }}>Copy Calibration Method Reports</button>
      </details>}
      {message && <p role="status">{message}</p>}
      {referenceFeedback.phase === 'failed' && phase !== 'reference-preparation' && <p role="status">Capture failed: {referenceFeedback.reason}.</p>}
      {!liveView && !current?.active && <ResearchResultsPanel />}
      {modelPanel}
      </>}
      </div>
      {movingSetup && !adventure && <div className="calibration-start-actions" aria-label="Calibration preparation and start">
        <p role="status" aria-label="Calibration setup requirements">{settingsReasons.length ? settingsReasons.join(' ') : beginExplanation}</p>
        {phase === 'reference-preparation' && <p role="status" aria-label="Reference action availability">{referenceValid ? 'Reference already captured and compatible.'
          : referenceRequest.current ? preparationMessage : !running ? 'Start camera tracking before capturing a reference.'
            : features.metadata.reference.id ? 'Reference is incompatible; cancel and reset it in the Tracking Lab before preparing again.'
              : !(referenceAcquisition?.geometryValid ?? referenceReady) ? `Waiting for valid head geometry: ${preparationReason}. Keep the entire face visible, including the chin.`
                : 'Click Set Calibration Head Reference once. Remain still while stable frames are collected.'}</p>}
        <div className="calibration-actions">
          <button disabled={phase === 'reference-preparation' || settingsReasons.length > 0} onClick={start}>Prepare {modeName} Calibration</button>
          {phase === 'reference-preparation' && <button disabled={!!referenceRequest.current || !!features.metadata.reference.id || !running || !(referenceAcquisition?.geometryValid ?? referenceReady)} onClick={requestReference}>Set Calibration Head Reference</button>}
          <button disabled={phase !== 'reference-preparation' || !beginReady || settingsReasons.length > 0} onClick={begin}>Start {modeName} Calibration</button>
          <button onClick={reset}>Reset Calibration</button>
        </div>
      </div>}
    </div>}
  </div>, document.body)
}
