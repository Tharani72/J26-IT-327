import {HeadMovementRecovery} from './HeadMovementRecovery'
import {toleranceRuntime} from '../validation/toleranceRuntime'
import { runtimeMonitor } from '../live/runtimeMonitor'
import { sharedGazeRuntime } from '../live/sharedGazeRuntime'
import { interactionHub } from '../interaction/hub'
import { eyelidEvidence } from '../interaction/blink'
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isFresh, sameContext, type TrackingState } from '../contracts'
import { computeFrameFeatures, buildUnifiedFeatures } from '../features/unifiedFeatures'
import { HeadReferenceTracker } from '../geometry/headReference'
import { relativeHead } from '../geometry/relativeHead'
import type { HeadValidationRun } from '../validation/headMovementValidation'
import { EyeFeatureDiagnostics } from './EyeFeatureDiagnostics'
import { HeadFeatureDiagnostics } from './HeadFeatureDiagnostics'
import { HeadPoseDiagnostics } from './HeadPoseDiagnostics'
import { UnifiedFeatureDiagnostics } from './UnifiedFeatureDiagnostics'
import { landmark152Status } from '../validation/gazeHeadProtocol'
import { CalibrationPanel } from './CalibrationPanel'
import { FocusedHeadDiagnostic } from './FocusedHeadDiagnostic'

/** One component owns freshness/reference lifecycle; every lab view shares its results. */
export function FeatureDiagnostics({ state, validationRun, mirrored = true, cameraVideoRef, launchRequest = 0, diagnostics = 'all', calibrationVisible = true, researcher = true, onCalibrationChange, requestCamera, requestSavedCamera }: { requestSavedCamera?: (id:string)=>Promise<void>; requestCamera?: () => Promise<void>; onCalibrationChange?: (open: boolean) => void; launchRequest?: number; diagnostics?: string; calibrationVisible?: boolean; researcher?: boolean; cameraVideoRef?: RefObject<HTMLVideoElement | null>; state: TrackingState; validationRun?: HeadValidationRun; mirrored?: boolean }) {
  const [calibrationOpen, setCalibrationOpen] = useState(false)
  const [headDiagnosticOpen, setHeadDiagnosticOpen] = useState(false)
  useEffect(() => { if (!researcher || calibrationOpen) setHeadDiagnosticOpen(false) }, [researcher, calibrationOpen])
  useEffect(() => { onCalibrationChange?.(calibrationOpen) }, [calibrationOpen, onCalibrationChange])
  const [tracker] = useState(() => new HeadReferenceTracker())
  const [clock, setClock] = useState(() => performance.now())
  const [view, setView] = useState(() => tracker.update(null, null, performance.now(), false))
  useEffect(() => { const timer = window.setInterval(() => setClock(performance.now()), 100); return () => window.clearInterval(timer) }, [])
  const now = Math.max(clock, performance.now())
  const tracking = state.phase === 'tracking' && state.camera === 'on'
  const calibrationContext = useRef(state.observation?.context ?? null)
  if (state.observation) calibrationContext.current = state.observation.context
  if (!tracking || calibrationContext.current?.sessionId !== state.captureSessionId) calibrationContext.current = null
  const observation = tracking && (state.face === 'present' || state.face === 'absent') ? state.observation : null
  const context = state.observation?.context ?? null
  const fresh = !!observation && !!context && isFresh(observation, context, now)
  // A clock tick does not re-extract a still-current frame. Only new inputs or
  // the transition to stale data produce a new immutable component bundle.
  const parts = useMemo(() => computeFrameFeatures(observation, context, now), [observation, context, fresh])
  useLayoutEffect(() => {
    const next = tracker.update(observation, context, now, tracking, parts.headMeasurement)
    setView(previous => previous.reference === next.reference && previous.ready === next.ready
      && previous.sampleCount === next.sampleCount && previous.referenceStatus === next.referenceStatus && previous.reason === next.reason
      && previous.acquisition.frameId === next.acquisition.frameId && previous.acquisition.spanMs === next.acquisition.spanMs
      && previous.acquisition.reason === next.acquisition.reason && previous.acquisition.resetReason === next.acquisition.resetReason ? previous : next)
  }, [tracker, observation, context, tracking, parts, clock])
  const reference = tracking && view.reference && (!context || sameContext(view.reference.context, context)) ? view.reference : null
  const result = useMemo(() => relativeHead(parts.headMeasurement, reference), [parts, reference])
  const features = useMemo(() => buildUnifiedFeatures(observation, context, reference, now, parts), [observation, context, reference, parts])
  useEffect(() => { const deliveredAt = performance.now(); if(features.metadata.identity&&features.groups.eye.valid)runtimeMonitor.beat('feature',features.metadata.identity.timestampMs); sharedGazeRuntime.ingest(features, deliveredAt); interactionHub.ingest(features, tracking, eyelidEvidence(observation), deliveredAt);toleranceRuntime.ingest({features,tracking,lids:eyelidEvidence(observation),now:deliveredAt,chin:landmark152Status(observation)}) }, [features, tracking, observation, clock])
  const chinStatus = useMemo(() => landmark152Status(observation), [observation])
  // Explicit user actions revalidate at click time; do not overwrite a rejected
  // fresh-time capture check with the measurement cached by an earlier render.
  const refresh = () => setView(tracker.update(observation, context, performance.now(), tracking))
  return <>
    <HeadMovementRecovery observation={observation} features={features} now={now} measurement={parts.headMeasurement} reference={reference} cameraVideoRef={cameraVideoRef} researcher={researcher}/>
    <div hidden={!calibrationVisible}><CalibrationPanel observation={observation} requestSavedCamera={requestSavedCamera} cameraDetails={state.cameraDetails} resetReference={()=>{tracker.reset();refresh()}} restoreReferenceWithStatus={saved=>{const restored=tracker.restoreSavedWithStatus(saved,observation,context,performance.now(),tracking);refresh();return restored}} restoreReference={saved=>{const restored=tracker.restoreSaved(saved,observation,context,performance.now(),tracking);refresh();return restored}} requestCamera={requestCamera} cameraFailure={state.phase === 'error'} launchRequest={launchRequest} researcher={researcher} cameraVideoRef={cameraVideoRef} headMeasurement={parts.headMeasurement} previewMirrored={mirrored} onSurfaceChange={setCalibrationOpen} features={features} trackingContext={calibrationContext.current} running={tracking}
      referenceReady={view.ready} referenceReason={view.reason} referenceSampleCount={view.sampleCount} trackingFps={state.fps} headReference={reference}
      referenceAcquisition={view.acquisition} chinStatus={chinStatus}
      captureReference={() => { const captured = tracker.captureWithStatus(observation, context, performance.now(), tracking); refresh(); return captured }} /></div>
    <div hidden={!['all', 'eye'].includes(diagnostics)}><EyeFeatureDiagnostics state={state} result={parts.eye} /></div>
    <div hidden={!['all', 'head'].includes(diagnostics)}><HeadPoseDiagnostics plotsVisible={!calibrationOpen && ['all', 'head'].includes(diagnostics)} state={state} pose={parts.pose} now={now} />
    {researcher && <section aria-label="Independent head movement diagnosis launcher">
      <button disabled={calibrationOpen} onClick={() => setHeadDiagnosticOpen(true)}>Open Focused Head Movement Diagnosis</button>
      <p>{calibrationOpen ? 'Close calibration first. This independent diagnostic must not run alongside calibration.' : !tracking ? 'Start the existing camera to run this diagnostic. Saved summaries can be reviewed without a camera.' : 'Short neutral / left / neutral / right / neutral sequence. No full butterfly calibration required.'}</p>
    </section>}
    {researcher && !calibrationOpen && headDiagnosticOpen && <FocusedHeadDiagnostic observation={observation} context={context} parts={parts} running={tracking} cameraVideoRef={cameraVideoRef} clockMs={now} onClose={() => setHeadDiagnosticOpen(false)}/>}
    <HeadFeatureDiagnostics state={state} validationRun={validationRun} shared={{ view, measurement: parts.headMeasurement, reference, result, tracking, parts,
      capture: () => { tracker.capture(observation, context, performance.now(), tracking); refresh() },
      reset: () => { tracker.reset(); refresh() } }} /></div>
    <div hidden={!['all', 'unified'].includes(diagnostics)}><UnifiedFeatureDiagnostics features={features} fps={state.fps} /></div>
  </>
}
