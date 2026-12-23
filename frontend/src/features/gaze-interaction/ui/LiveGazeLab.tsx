import { GazePointer } from './GazePointer'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ChinStatus } from '../validation/gazeHeadProtocol'
import type { CaptureContext } from '../contracts'
import type { CalibrationSession } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { FeatureProfile } from '../features/featureSchema'
import { LiveGazeController, type LiveModels } from '../live/liveGaze'
import './liveGaze.css'
import type { HeadReference } from '../geometry/relativeHead'
import { LiveGazeDebug } from './LiveGazeDebug'

export interface LiveGazeInput {
  features: UnifiedFeatures; trackingContext: CaptureContext | null; running: boolean; trackingFps: number; clockMs: number
  reference: HeadReference | null; calibrationReference: HeadReference | null; chinStatus?: ChinStatus
}
export function LiveGazeLab({ models, session, viewport, surface, input, initialProfile, onProfileChange, onBack }: {
  models: LiveModels; session: CalibrationSession; viewport: ViewportContext; surface: HTMLElement; input: LiveGazeInput
  initialProfile: FeatureProfile; onProfileChange: (profile: FeatureProfile) => void; onBack: () => void
}) {
  const [controller] = useState(() => new LiveGazeController(models))
  const [snapshot, setSnapshot] = useState(() => controller.snapshot(input.clockMs))
  const [visible, setVisible] = useState(true), [grid, setGrid] = useState(false), [targets, setTargets] = useState(false)
  const [message, setMessage] = useState('')
  const panel = useRef<HTMLDivElement>(null), opener = useRef(document.activeElement), alive = useRef(false)
  // StrictMode replay stops/starts this resource-free controller; final cleanup also clears timing state.
  useEffect(() => {
    alive.current = true; controller.start(initialProfile); setSnapshot(controller.snapshot(performance.now())); panel.current?.focus()
    return () => { alive.current = false; controller.stop(); if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus() }
  }, [controller])
  useLayoutEffect(() => {
    setSnapshot(controller.update(input.features, { viewport, calibrationSessionId: session.id, calibrationStatus: session.phase,
      trackingContext: input.trackingContext, running: input.running }, input.clockMs))
  }, [controller, input.features, input.trackingContext, input.running, viewport, session])
  useLayoutEffect(() => {
    setSnapshot(controller.refresh(input.features, { viewport, calibrationSessionId: session.id, calibrationStatus: session.phase,
      trackingContext: input.trackingContext, running: input.running }, input.clockMs))
  }, [controller, input.clockMs, input.features, input.trackingContext, input.running, viewport, session])
  const act = (operation: () => void) => { operation(); setSnapshot(controller.snapshot(performance.now())) }
  const available = snapshot.phase === 'available' && snapshot.raw && snapshot.displayCss
  const point = (value: { x: number; y: number } | null) => value ? `${value.x.toFixed(4)}, ${value.y.toFixed(4)}` : 'Unavailable'
  return createPortal(<section className={`live-gaze-surface${grid ? ' live-gaze-grid' : ''}`} aria-label="Developer Live Gaze Lab">
    {targets && <div className="live-gaze-guides" aria-label="Visual guides only; no gaze selection">
      {[{ x: 25, y: 35 }, { x: 75, y: 65 }, { x: 50, y: 80 }].map((target, index) => <div key={index} className="live-gaze-guide" role="img" aria-label={`Visual guide ${index + 1}; no interaction`} style={{ left: `${target.x}%`, top: `${target.y}%` }}>{index + 1}</div>)}
    </div>}
    <div className="live-gaze-panel" ref={panel} tabIndex={-1}>
      <h2>Developer Live Gaze Lab</h2>
      <p>Estimated gaze only. Adult developer testing. No clicking, selection or accuracy claim.</p>
      <p>Prediction: <output aria-label="Live prediction availability">{snapshot.phase}</output>{snapshot.reason ? ` — ${snapshot.reason}` : ''}</p>
      <p>{viewport.surfaceFullscreen ? 'Fullscreen live gaze' : 'Normal browser live gaze'} · {snapshot.displayBounded ? 'BOUNDED DISPLAY — raw prediction outside viewport; not an edge fixation or selection.' : 'Raw continuous predictions; no smoothing or target snapping.'}</p>
      <details open><summary>Live gaze controls and diagnostics</summary>
        <label>Live model profile <select aria-label="Live model profile" value={snapshot.profile} onChange={event => {
          const profile = event.target.value as FeatureProfile
          act(() => { if (controller.selectProfile(profile)) onProfileChange(profile) })
        }}><option value="eyeOnly">Eye Only (10)</option><option value="eyeRotation">Eye + Head Rotation (13)</option><option value="full">Full Features (18)</option></select></label>
        <p>Full is a provisional default based on one reported session, not a validated best model.</p>
        <div className="calibration-actions">
          <button disabled={snapshot.phase !== 'stopped'} onClick={() => act(() => { controller.start(snapshot.profile) })}>Start Live Gaze</button>
          <button disabled={snapshot.phase === 'stopped' || snapshot.phase === 'invalidated'} onClick={() => act(() => controller.stop())}>Stop Live Gaze</button>
          <button onClick={() => { controller.stop(); onBack() }}>Back to Model Diagnostics</button>
        </div>
        <label><input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} /> Show gaze pointer</label>
        <label><input type="checkbox" checked={grid} onChange={event => setGrid(event.target.checked)} /> Show viewport grid</label>
        <label><input type="checkbox" checked={targets} onChange={event => setTargets(event.target.checked)} /> Show visual guides</label>
        <p>Raw normalized X,Y: <output aria-label="Live raw normalized coordinates">{point(snapshot.raw)}</output></p>
        <p>Displayed CSS X,Y: <output aria-label="Live displayed CSS coordinates">{point(snapshot.displayCss)}</output></p>
        <p>Out of bounds: <output aria-label="Live out of bounds">{snapshot.prediction?.available ? String(snapshot.prediction.outOfBounds) : 'Unavailable'}</output> · Display bounded: {String(snapshot.displayBounded)} · Pointer {visible && available ? 'visible' : 'hidden'}</p>
        <p>Tracking FPS: <output aria-label="Live tracking FPS">{input.trackingFps.toFixed(2)}</output> · Prediction updates/s: <output aria-label="Live prediction update rate">{snapshot.predictionRateHz.toFixed(2)}</output></p>
        <p>Observation age: {snapshot.observationAgeMs?.toFixed(2) ?? 'Unavailable'} ms · Feature-to-prediction computation: {snapshot.processingDurationMs?.toFixed(3) ?? 'Unavailable'} ms. These are not end-to-end gaze latency.</p>
        <p>Model: <output aria-label="Live model identity">{snapshot.modelId ?? 'Unavailable'}</output> · Profile: {snapshot.profile}</p>
        <p>Viewport: {viewport.id}/{viewport.revision} · Calibration: {session.id} · Capture: {input.trackingContext ? `${input.trackingContext.sessionId}/${input.trackingContext.revision}` : 'Unavailable'} · Reference: {models[snapshot.profile]!.context.referenceId}</p>
        <button onClick={async () => { try { await navigator.clipboard.writeText(controller.report(performance.now(), input.trackingFps)); if (alive.current) setMessage('Status-only live report copied; no feature vectors, coefficients or individual gaze trajectories.') } catch { if (alive.current) setMessage('Clipboard unavailable.') } }}>Copy Live Gaze Report</button>
        {message && <p role="status">{message}</p>}
        <LiveGazeDebug session={session} viewport={viewport} models={models} features={input.features} snapshot={snapshot} controller={controller}
          reference={input.reference} calibrationReference={input.calibrationReference} />
      </details>
    </div>
    <GazePointer controller={controller} snapshot={snapshot} visible={visible} allowBounded/>
  </section>, surface)
}
