import { useEffect, useState } from 'react'
import { isFresh, sameContext, type TrackingState } from '../contracts'
import type { HeadReference } from '../geometry/relativeHead'
import { HEAD_FEATURE_ORDER } from '../geometry/headFeatureSchema'
import { GUIDE, HeadValidationRun, VALIDATION_LIMITS } from '../validation/headMovementValidation'
import { measureHead } from '../geometry/faceGeometry'
import { relativeHead } from '../geometry/relativeHead'
import type { FrameFeatures } from '../features/unifiedFeatures'

export function HeadMovementValidationPanel({ state, reference, run, parts }: {
  state: TrackingState; reference: HeadReference | null; run: HeadValidationRun; parts?: FrameFeatures
}) {
  const [, redraw] = useState(0)
  const [confirmed, setConfirmed] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  useEffect(() => {
    const tick = () => { run.observe(state, reference, performance.now(), parts); redraw(n => n + 1) }
    tick()
    const timer = window.setInterval(tick, 100)
    return () => window.clearInterval(timer)
  }, [state, reference, run, parts])
  const update = () => redraw(n => n + 1)
  const reusable = state.phase === 'tracking' && state.face === 'present' && parts?.source && state.observation && isFresh(state.observation, state.observation.context, performance.now())
    && parts.source.frameId === state.observation.frameId && parts.source.timestampMs === state.observation.timestampMs
    && parts.source.mediaTimeSeconds === state.observation.mediaTimeSeconds && sameContext(parts.source.context, state.observation.context)
  const live = reusable ? parts!.headMeasurement : measureHead(state.phase === 'tracking' && state.face === 'present' ? state.observation : null,
    state.observation?.context ?? null, performance.now())
  const geometry = live.geometry, currentValues = relativeHead(live, reference).features
  const ref = reference
  const imageWidth = geometry?.imageWidth ?? ref?.geometry.imageWidth ?? 640
  const imageHeight = geometry?.imageHeight ?? ref?.geometry.imageHeight ?? 480
  const result = run.results[run.index]
  const now = performance.now()
  return <section className="head-validation" aria-label="Head movement validation panel">
    <h3>Developer-only head movement validation</h3>
    <p>Adult developer checks only. Thresholds are provisional, not scientifically validated accuracy. No head pose or gaze accuracy is measured.</p>
    <svg viewBox={`0 0 ${imageWidth} ${imageHeight}`} role="img" aria-label="Reference and current head position" className="head-position-map">
      {ref && <ellipse cx={ref.geometry.centerPx.x} cy={ref.geometry.centerPx.y} rx={ref.geometry.faceWidthPx / 2}
        ry={ref.geometry.faceHeightPx / 2} fill="none" stroke="#1764aa" strokeWidth={imageWidth / 200} strokeDasharray={`${imageWidth / 50}`} />}
      {geometry && <ellipse cx={geometry.centerPx.x} cy={geometry.centerPx.y} rx={geometry.faceWidthPx / 2}
        ry={geometry.faceHeightPx / 2} fill="none" stroke="#a84100" strokeWidth={imageWidth / 200} />}
    </svg>
    <p>Blue dashed: saved reference. Orange: current four-anchor geometry. Native image coordinates; this diagram is unmirrored.</p>
    <p>Horizontal: {currentValues?.centerDxFaceWidths.toFixed(4) ?? 'Unavailable'} reference widths · Vertical: {currentValues?.centerDyFaceHeights.toFixed(4) ?? 'Unavailable'} reference heights · Relative scale: {currentValues?.scaleRatio.toFixed(4) ?? 'Unavailable'}</p>
    <div className="head-validation-graphs">
      {HEAD_FEATURE_ORDER.map((name, feature) => {
        const low = feature === 4 ? .4 : -.75, high = feature === 4 ? 1.6 : .75
        const segments: string[][] = [[]]
        for (const point of run.graph) {
          if (!point.values) { if (segments[segments.length - 1].length) segments.push([]); continue }
          const x = Math.max(0, Math.min(300, 300 * (1 - (now - point.timestamp) / VALIDATION_LIMITS.graphMs)))
          const y = 70 * (1 - (Math.max(low, Math.min(high, point.values[feature])) - low) / (high - low))
          segments[segments.length - 1].push(`${x.toFixed(1)},${y.toFixed(1)}`)
        }
        return <figure key={name}><figcaption>{name}: {currentValues?.[name].toFixed(4) ?? 'Unavailable'}</figcaption>
          <svg viewBox="0 0 300 70" role="img" aria-label={`${name} last 10 seconds`}>
            <line x1="0" x2="300" y1="35" y2="35" stroke="#8b9ca5" />
            {segments.filter(segment => segment.length > 1).map((segment, i) => <polyline key={i} points={segment.join(' ')} fill="none" stroke="#1764aa" strokeWidth="2" />)}
          </svg></figure>
      })}
    </div>
    <p>Graphs retain at most 10 seconds / 150 points, break across unavailable data, and reset with the reference. Display bounds: displacement ±0.75, scale 0.4–1.6; numeric values remain unclamped.</p>
    <h4>{run.completed ? 'Guided tests completed' : `Step ${run.index + 1} of ${GUIDE.length}`}</h4>
    {!run.completed && <p className="head-validation-instruction">{run.step[1]}</p>}
    <label><input type="checkbox" checked={confirmed} disabled={run.capturing || run.completed}
      onChange={event => setConfirmed(event.target.checked)} /> I performed this physical action as an adult developer and kept the requested conditions controlled.</label>
    <div className="gaze-controls">
      <button disabled={!confirmed || run.capturing || run.completed} onClick={() => {
        run.observe(state, reference, performance.now(), parts); run.capture(confirmed, performance.now()); update()
      }}>Capture Measurement</button>
      <button disabled={run.completed} onClick={() => { run.retry(); setConfirmed(false); update() }}>Retry</button>
      <button disabled={run.capturing || result.status === 'Not Tested' || run.completed} onClick={() => {
        run.next(); setConfirmed(false); update()
      }}>Next</button>
      <button onClick={() => { run.clear(); setConfirmed(false); setCopyStatus(''); update() }}>Clear guided tests</button>
    </div>
    {run.capturing && <p role="status">Capturing a valid observation window: {(run.remainingMs / 1000).toFixed(1)} seconds remaining. Hold the requested position.</p>}
    <p role="status">Current result: {result.status}. {result.reason}</p>
    {result.summary && <table><caption>Representative measurements and sample standard deviations</caption><thead><tr><th>Feature</th><th>Mean</th><th>SD</th></tr></thead>
      <tbody>{result.summary.mean.map((value, i) => <tr key={i}><th scope="row">{i < 5 ? HEAD_FEATURE_ORDER[i] : `${i < 10 ? 'left' : 'right'}.${['irisX', 'irisY', 'openness', 'irisRadius', 'verticalRatio'][(i - 5) % 5]}`}</th>
        <td>{value.toFixed(5)}</td><td>{result.summary!.sd[i].toFixed(5)}</td></tr>)}</tbody></table>}
    <details><summary>Provisional numerical thresholds and eye-distance procedure</summary>
      <p>Head windows: 2 s, ≥12 valid samples, ≥1.5 s span; eye windows: 5 s, ≥50 valid bilateral open-eye samples, ≥3.75 s span. Maximum valid-frame gap 350 ms; ≥80% valid observations.</p>
      <p>Settled head SD ≤0.03 per feature. Translation requires both center and nose change ≥0.12 reference dimensions in the requested direction. Scale change ≥0.10. Return/baseline tolerance ±0.05. Head translation is never locked by these test criteria.</p>
      <p>Eye steps compare five-second means and SD with a same-reference baseline at scale near 1, then closer/farther by ≥0.10 and back near baseline. Keep center displacement within ±0.05 and manually minimize rotation. Baseline eye SD must be ≤0.02 (0.05 for verticalRatio). Flag mean shifts or current SD &gt;max(0.02, 3×baseline SD), using 0.05 for verticalRatio. Passing one window does not resolve distance stability scientifically; repeat the guide for repeatability checks.</p>
    </details>
    <h4>Consolidated test summary</h4>
    <table><thead><tr><th>Test</th><th>Status</th><th>Reason</th></tr></thead><tbody>
      {GUIDE.map(([id], i) => <tr key={id}><th scope="row">{id}</th><td>{run.results[i].status}</td><td>{run.results[i].reason}</td></tr>)}
    </tbody></table>
    <button onClick={async () => {
      try { await navigator.clipboard.writeText(run.report()); setCopyStatus('Status-only report copied. No numeric biometric measurements or device IDs included.') }
      catch { setCopyStatus('Clipboard unavailable. Select and copy the status-only report below.') }
    }}>Copy Test Report</button>
    <p role="status">{copyStatus}</p>
    <details><summary>Status-only report preview</summary><pre>{run.report()}</pre></details>
    <p>Measurements and aggregates exist only in memory. Clear guided tests or close this page to discard them. Hiding the panel clears its data. Copying is an explicit status-only clipboard action; do not treat developer checks as participant research results.</p>
  </section>
}
