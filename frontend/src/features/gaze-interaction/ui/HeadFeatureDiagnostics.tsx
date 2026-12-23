import { useEffect, useState } from 'react'
import { sameContext, type TrackingState } from '../contracts'
import { measureHead } from '../geometry/faceGeometry'
import { HeadReferenceTracker } from '../geometry/headReference'
import { HEAD_FEATURE_ORDER, HEAD_FEATURE_SCHEMA_VERSION } from '../geometry/headFeatureSchema'
import { relativeHead } from '../geometry/relativeHead'
import type { HeadValidationRun } from '../validation/headMovementValidation'
import { HeadMovementValidationPanel } from './HeadMovementValidationPanel'
import type { HeadMeasurement } from '../geometry/faceGeometry'
import type { HeadReference } from '../geometry/relativeHead'
import type { FrameFeatures } from '../features/unifiedFeatures'

export interface SharedHeadDiagnostics {
  view: ReturnType<HeadReferenceTracker['update']>
  measurement: HeadMeasurement
  reference: HeadReference | null
  result: ReturnType<typeof relativeHead>
  tracking: boolean
  capture: () => void
  reset: () => void
  parts?: FrameFeatures
}
type Props = { state: TrackingState; validationRun?: HeadValidationRun; shared?: SharedHeadDiagnostics }
export function HeadFeatureDiagnostics(props: Props) {
  return props.shared ? <HeadFeatureView {...props} shared={props.shared} /> : <StandaloneHeadFeatureDiagnostics {...props} />
}
function StandaloneHeadFeatureDiagnostics({ state, validationRun }: Props) {
  const [tracker] = useState(() => new HeadReferenceTracker())
  const [view, setView] = useState(() => tracker.update(null, null, performance.now(), false))
  const tracking = state.phase === 'tracking' && state.camera === 'on'
  const observation = tracking && state.face === 'present' ? state.observation : null
  const context = state.observation?.context ?? null
  useEffect(() => {
    const refresh = () => setView(tracker.update(observation, context, performance.now(), tracking))
    refresh()
    const timer = window.setInterval(refresh, 100)
    return () => window.clearInterval(timer)
  }, [tracker, observation, context, tracking])
  // Derive current numbers from current props and time, never a cached diagnostic view.
  const measurement = measureHead(observation, context, performance.now())
  const reference = tracking && view.reference && (!context || sameContext(context, view.reference.context)) ? view.reference : null
  const result = relativeHead(measurement, reference)
  const refresh = () => setView(tracker.update(observation, context, performance.now(), tracking))
  return <HeadFeatureView state={state} validationRun={validationRun} shared={{ view, measurement, reference, result, tracking,
    capture: () => { tracker.capture(observation, context, performance.now(), tracking); refresh() },
    reset: () => { tracker.reset(); refresh() } }} />
}
function HeadFeatureView({ state, validationRun, shared }: Props & { shared: SharedHeadDiagnostics }) {
  const { view, measurement, reference, result, tracking } = shared
  const format = (value: number | undefined) => value === undefined ? 'Unavailable' : value.toFixed(5)
  const geometry = measurement.geometry
  return <section aria-label="Head feature diagnostics">
    <h3>Head position and relative face scale</h3>
    <p>Schema: {HEAD_FEATURE_SCHEMA_VERSION}. Native image-right/down axes. Relative scale is a distance-related proxy; rotation also changes apparent width.</p>
    <div className="gaze-controls">
      <button disabled={!tracking || !measurement.valid || !view.ready || !!reference} onClick={shared.capture}>Set Head Reference</button>
      <button onClick={shared.reset}>Reset Head Reference</button>
    </div>
    <p>Head reference: {reference ? 'set' : !tracking ? 'unavailable' : view.reference ? 'tracking-context-changed' : view.referenceStatus}</p>
    {!reference && <p>Reference capture requires at least 8 distinct stable frames spanning 500 ms within the last 800 ms. Hold still briefly, then select Set Head Reference.</p>}
    {reference && <p>Reference window: {reference.sampleCount} samples; {reference.windowStartMs.toFixed(1)}–{reference.windowEndMs.toFixed(1)} ms. Reset to replace.</p>}
    <p>Geometry validity: {measurement.valid ? 'valid' : 'invalid/unavailable'}; reason: {measurement.reason ?? 'none'}</p>
    <p>Current head frame: {measurement.frame ? `${measurement.frame.sessionId}/${measurement.frame.revision}/${measurement.frame.frameId} at ${measurement.frame.timestampMs.toFixed(1)} ms` : 'Unavailable'}</p>
    <dl>
      <dt>Native image dimensions</dt><dd>{geometry ? `${geometry.imageWidth} × ${geometry.imageHeight}` : 'Unavailable'}</dd>
      <dt>Face center (native pixels)</dt><dd>{geometry ? `${format(geometry.centerPx.x)}, ${format(geometry.centerPx.y)}` : 'Unavailable'}</dd>
      <dt>Face width (pixels)</dt><dd>{format(geometry?.faceWidthPx)}</dd>
      <dt>Face height (pixels)</dt><dd>{format(geometry?.faceHeightPx)}</dd>
      <dt>Nose reference (native pixels)</dt><dd>{geometry ? `${format(geometry.nosePx.x)}, ${format(geometry.nosePx.y)}` : 'Unavailable'}</dd>
    </dl>
    <p>Required landmarks: {Object.entries(measurement.landmarkValidity).map(([id, status]) => `${id}: ${status}`).join('; ') || 'Unavailable'}</p>
    <table><caption>Calculated relative head features</caption><thead><tr><th>Feature</th><th>Value</th></tr></thead>
      <tbody>{HEAD_FEATURE_ORDER.map(name => <tr key={name}><th scope="row">{name}</th><td>{format(result.features?.[name])}</td></tr>)}</tbody></table>
    {!result.valid && <p>Head features unavailable: {result.reason}</p>}
    <p>Ordinary head movement is allowed. No fixed-head lock, identity, pose, physical distance, or gaze prediction is inferred.</p>
    {validationRun && <HeadMovementValidationPanel state={state} reference={reference} run={validationRun} parts={shared.parts} />}
  </section>
}
