import { researchResults } from '../research/results'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CalibrationSession } from '../calibration/session'
import type { ValidationModels } from '../calibration/independentValidation'
import type { ViewportContext } from '../coordinates/contracts'
import { StrategyValidation } from '../validation/strategyValidation'
import type { TrainingStrategy } from '../calibration/trainingStrategies'
import { GazeHeadValidation, type HeadGazeReport } from '../validation/gazeHeadValidation'
import type { HeadProtocol } from '../validation/gazeHeadProtocol'
import type { TrainingSampleCounts } from '../validation/trainingSampleCounts'
import type { LiveGazeInput } from './LiveGazeLab'
import './headMovementGazeValidation.css'

const number = (value: number | null | undefined, digits = 2) => value == null ? 'Unavailable' : value.toFixed(digits)
export function HeadMovementResults({ report }: { report: HeadGazeReport }) {
  return <section aria-label="Head movement gaze results"><p>Frozen models compared: {report.comparisonProfiles.join(", ")}. Model D: {report.modelDStatus}. Raw predictions; no default-model replacement.</p>
    <h3>Independent head movement results</h3>
    <p>Raw predictions only. Intended fixation is not independently verified. No compensation or accuracy pass is claimed. Jitter measures scatter around each window mean, not target error.</p>
    <p>Movement direction is manually confirmed. Coverage checks estimated proxy magnitudes with provisional thresholds; it does not verify physical pose. An inconclusive condition may still contain valid predictions.</p>
    <table><thead><tr><th>Model</th><th>Common-frame mean / median / P90 error (px)</th><th>RMSE X / Y (px)</th><th>Within-window jitter RMS (px)</th><th>Common OOB</th><th>Availability</th><th>Rejected</th></tr></thead>
      <tbody>{report.profiles.map((profile, index) => <tr key={profile.profile}><th>{String.fromCharCode(65 + index)}: {profile.profile}</th>
        <td>{number(profile.commonFrameMetrics?.meanErrorCssPx)} / {number(profile.commonFrameMetrics?.medianErrorCssPx)} / {number(profile.commonFrameMetrics?.p90ErrorCssPx)}</td>
        <td>{number(profile.commonFrameMetrics?.rmseXCssPx)} / {number(profile.commonFrameMetrics?.rmseYCssPx)}</td><td>{number(profile.commonFrameMetrics?.withinWindowJitterRmsCssPx)}</td>
        <td>{number(profile.commonFrameMetrics ? profile.commonFrameMetrics.outOfBoundsRate * 100 : null)}%</td>
        <td>{profile.validPredictions}/{profile.attemptedObservations} ({number(profile.availability === null ? null : profile.availability * 100)}%)</td><td>{profile.rejectedObservations}</td></tr>)}</tbody></table>
    <p>Landmark 152: {report.landmark152.invalidObservations}/{report.landmark152.knownObservations} known observations invalid ({number(report.landmark152.invalidFrequency === null ? null : report.landmark152.invalidFrequency * 100)}%). Missing/no-face/unknown events and discarded attempts are separately reported.</p>
    {report.trainingStrategyComparison && <section aria-label="Training strategy validation comparison"><h4>Frozen training strategies on the same validation workflow</h4>
      <p>{report.sharedComparisonStatus}</p><table><thead><tr><th>Strategy / model</th><th>Mean / median / P90 (px)</th><th>Normalized mean / RMSE X,Y / jitter px</th><th>Common frames</th><th>OOB / availability</th></tr></thead><tbody>{report.trainingStrategyComparison.flatMap(row => row.metrics.map(model => <tr key={`${row.strategy}:${model.profile}`}><th>{row.strategy}: {model.profile}</th><td>{number(model.commonFrameMetrics?.meanErrorCssPx)} / {number(model.commonFrameMetrics?.medianErrorCssPx)} / {number(model.commonFrameMetrics?.p90ErrorCssPx)}</td><td>{number(model.commonFrameMetrics?.meanErrorNormalized, 4)} / {number(model.commonFrameMetrics?.rmseXCssPx)},{number(model.commonFrameMetrics?.rmseYCssPx)} / {number(model.commonFrameMetrics?.withinWindowJitterRmsCssPx)}</td><td>{model.commonFrameMetrics?.observations ?? 0}</td><td>{number(model.commonFrameMetrics?.outOfBoundsRate, 3)} / {number(model.availability, 3)}</td></tr>))}</tbody></table>
      <details><summary>Feature distribution shift and extreme prediction contributions</summary>{report.trainingStrategyComparison.map(row => <div key={row.strategy}><h4>{row.strategy}</h4><p>Unseen coarse head combinations: {row.featureShift.unseenCoarseHeadCombinations}/{row.featureShift.commonFrames}. Units/order use the unchanged 18-feature schema.</p><table><thead><tr><th>Feature</th><th>Training mean / SD</th><th>Validation mean / SD</th><th>Max |z| / constant deviation frames</th></tr></thead><tbody>{row.featureShift.validation.map((feature, i) => <tr key={feature.name}><th>{feature.name}</th><td>{number(row.featureShift.training[i].mean, 4)} / {number(row.featureShift.training[i].sd, 4)}</td><td>{number(feature.mean, 4)} / {number(feature.sd, 4)}</td><td>{number(feature.maxAbsTrainingZ)} / {feature.constantTrainingDeviation}</td></tr>)}</tbody></table><p>Largest absolute linear terms (normalized output, not causal importance): {row.featureShift.featureContributions.slice(0, 8).map(term => `${term.feature}: X ${number(term.maxAbsX)}, Y ${number(term.maxAbsY)}, OOB-term max X/Y ${number(term.maxExtremeAbsX)}/${number(term.maxExtremeAbsY)} (${term.extremeCount} OOB frames)`).join('; ')}</p></div>)}</details>
    </section>}
    <details><summary>Per-target, condition, displacement and recovery</summary>
      <table><thead><tr><th>Target / condition</th><th>Comparison</th><th>Observed movement</th><th>A / B / C / D (when fitted) neutral displacement (px)</th><th>A / B / C / D (when fitted) mean error (px)</th><th>Recovery</th></tr></thead>
        <tbody>{report.windows.map(window => <tr key={window.stepId}><th>{window.targetId}: {window.condition}</th><td>{window.comparisonStatus}</td><td>{window.headCoverage.status}</td>
          <td>{window.profiles.map(profile => number(profile.displacementFromNeutralCssPx?.magnitudeCssPx)).join(' / ')}</td>
          <td>{window.profiles.map(profile => number(profile.commonFrameMetrics?.meanErrorCssPx)).join(' / ')}</td>
          <td>{window.recovery ? `${window.recovery.proxyNeutralRecovered ? 'Neutral proxy recovered' : 'Inconclusive neutral return'}; first common prediction ${number(window.recovery.firstCommonPredictionMsFromCollectionStart)} ms after collection began (after settling)` : '-'}</td></tr>)}</tbody></table>
    </details>
    <details><summary>Prediction computational timing</summary>{report.profiles.map(profile => <p key={profile.profile}>{profile.profile}: {profile.predictionTiming.calls} calls; mean {number(profile.predictionTiming.meanMs, 4)} ms; maximum {number(profile.predictionTiming.maxMs, 4)} ms. Includes validation and transformation; not camera/MediaPipe inference.</p>)}</details>
    <details><summary>Availability and rejection reasons</summary>{report.profiles.map(profile => <p key={profile.profile}>{profile.profile}: {Object.entries(profile.rejectionReasons).map(([reason, count]) => `${reason}: ${count}`).join('; ') || 'No profile rejections.'}</p>)}
      <p>Rates count distinct observed frames in retained collection windows. No-frame events and retried/paused attempts are not silently treated as successful predictions. See the summary report for each window and discarded attempts.</p>
    </details>
  </section>
}

export function HeadMovementGazeValidation({ training, models, viewport, surface, input, counts, strategy = 'legacy-balanced', strategyModels = {}, onDone, onCompleted, reportOperationId }: {
  training: CalibrationSession; models: ValidationModels; viewport: ViewportContext; surface: HTMLElement; input: LiveGazeInput
  counts: TrainingSampleCounts; reportOperationId?: string; strategy?: TrainingStrategy; strategyModels?: Partial<Record<TrainingStrategy, ValidationModels>>; onCompleted?: (report: HeadGazeReport) => void; onDone: (report: HeadGazeReport | null) => void
}) {
  const operationId = useRef(reportOperationId ?? `head-progress-${crypto.randomUUID()}`)
  const checkpoint = (closing = false) => { const value = controller.current; if (!value || value.phase === 'completed') return; const s = value.snapshot(); researchResults.checkpoint(training.id, training.method, 'head-validation', operationId.current, { schema: 'omnisign.research.validation-progress.v1', status: closing && !['cancelled', 'invalidated'].includes(value.phase) ? 'interrupted' : value.phase, completedWindows: s.number - 1, totalWindows: s.total, protocol: protocolRef.current }) }
  const controller = useRef<GazeHeadValidation | null>(null), latest = useRef(input), alive = useRef(false)
  latest.current = input
  const [protocol, setProtocol] = useState<HeadProtocol>('feasibility'), [message, setMessage] = useState(''), [, render] = useState(0)
  const protocolRef = useRef(protocol); protocolRef.current = protocol
  const refresh = () => render(value => value + 1)
  useEffect(() => {
    alive.current = true
    let savedAt = -Infinity
    const timer = window.setInterval(() => {
      const value = controller.current, current = latest.current, now = performance.now()
      if (value) { value.checkContext(viewport, current.trackingContext, current.features.metadata.reference.id, current.running, now); value.tick(now); if (now - savedAt >= 1000) { checkpoint(); savedAt = now } refresh() }
    }, 50)
    const visibility = () => { if (document.hidden) { controller.current?.pause(performance.now()); refresh() } }
    document.addEventListener('visibilitychange', visibility)
    return () => { alive.current = false; clearInterval(timer); document.removeEventListener('visibilitychange', visibility); checkpoint(true); controller.current?.cancel(performance.now()); controller.current = null }
  }, [])
  useEffect(() => {
    const value = controller.current, now = performance.now()
    if (value) { value.checkContext(viewport, input.trackingContext, input.features.metadata.reference.id, input.running, now); value.observe(input.features, input.chinStatus ?? null, now); refresh() }
  }, [viewport, input.features, input.trackingContext, input.running, input.chinStatus])
  const snapshot = controller.current?.snapshot(), phase = snapshot?.phase
  useLayoutEffect(() => {
    if (phase !== 'presentation') return
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { controller.current?.painted(performance.now()); refresh() }) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [phase])
  const act = (fn: (value: GazeHeadValidation, now: number) => void) => { if (controller.current) fn(controller.current, performance.now()); refresh() }
  const completed = phase === 'completed', stopped = phase === 'invalidated' || phase === 'cancelled'
  const report = useMemo(() => completed ? controller.current!.report() : null, [completed])
  useLayoutEffect(() => { if (report) { researchResults.checkpoint(training.id, training.method, 'head-validation', operationId.current, report); onCompleted?.(report) } }, [report])
  const copy = async () => {
    if (!controller.current) return
    try { await navigator.clipboard.writeText(JSON.stringify({ ...controller.current.report(), trainingSampleCounts: counts }, null, 2)); if (alive.current) setMessage('Summary-only head movement validation report copied.') }
    catch { if (alive.current) setMessage('Clipboard unavailable. No report was uploaded or saved.') }
  }
  return createPortal(<section className="head-gaze-validation" aria-label="Independent Head Movement Validation">
    {!snapshot && <div className="head-gaze-card">
      <h2>Independent Head Movement Validation</h2>
      <p>Adult developer only. Keep looking at the fixed dot while making one comfortable, moderate head movement at a time. Confirm each action manually; do not chase a predicted pointer. Models remain frozen. Use moderate comfortable motion, never force a pose to meet a threshold. Stop if uncomfortable.</p>
      <label>Head movement protocol <select value={protocol} onChange={event => setProtocol(event.target.value as HeadProtocol)}><option value="feasibility">Short feasibility: 1 fixed target, 14 windows</option><option value="extended">Extended research: 6 fixed targets, 150 windows</option></select></label>
      <p>Short: about 1-3 minutes with movement and confirmation. Extended: at least 7.5 minutes of settling/collection plus movement, confirmation and breaks, often 15 minutes or more. All motion directions are included. No child testing.</p>
      <p>Use the same fullscreen surface. Exiting fullscreen or changing camera, reference or viewport requires recalibration. No training or reference capture takes place in this validation.</p>
      <button onClick={() => {
        try { const next = new StrategyValidation(training, models, viewport, protocol, performance.now(), strategy, strategyModels); next.checkContext(viewport, input.trackingContext, input.features.metadata.reference.id, input.running, performance.now()); controller.current = next; setMessage(''); refresh() }
        catch (error) { setMessage(error instanceof Error ? error.message : 'validation-start-failed') }
      }}>Begin Head Movement Validation</button>
      <button onClick={() => onDone(null)}>Back to Model Diagnostics</button>
      {message && <p role="status">{message}</p>}
    </div>}
    {snapshot && !completed && !stopped && <>
      <div className="calibration-target" role="img" aria-label={`Fixed head validation target ${snapshot.step.target.id}`} style={{ left: `${snapshot.step.target.point.x * 100}%`, top: `${snapshot.step.target.point.y * 100}%` }} />
      <div className={`head-gaze-controls${snapshot.step.target.point.y > .5 ? ' head-gaze-controls-top' : ''}`}>
        <p aria-live="polite" aria-label="Head movement instruction">{snapshot.step.instruction}</p>
        <p>Window {snapshot.number}/{snapshot.total}; attempt {snapshot.attempt}. <output aria-label="Head movement validation status">{phase}</output>
          {phase === 'collecting' && <>; shared valid observations {snapshot.common}/{snapshot.minSamples}</>}</p>
        <progress aria-label="Head movement validation progress" max={snapshot.total} value={snapshot.number - 1} />
        {snapshot.reason && <p role="status">{snapshot.reason}</p>}
        {phase === 'instructions' && <button onClick={() => act((value, now) => { value.confirmAction(now, true) })}>Confirm Head Action and Capture</button>}
        {phase === 'settling' && <p>Let your eyes and head settle comfortably on the fixed dot.</p>}
        {phase === 'review' && <><button onClick={() => act((value, now) => value.next(now))}>{snapshot.number === snapshot.total ? 'Finish Head Movement Validation' : 'Next Head Condition'}</button><button onClick={() => act((value, now) => value.retry(now))}>Retry Head Condition</button></>}
        {phase === 'paused' ? <button onClick={() => act((value, now) => value.resume(now))}>Resume Head Validation</button>
          : <button disabled={phase === 'review'} onClick={() => act((value, now) => value.pause(now))}>Pause Head Validation</button>}
        <button onClick={() => { controller.current?.cancel(performance.now()); onDone(null) }}>Cancel Head Movement Validation</button>
      </div>
    </>}
    {(completed || stopped) && <div className="head-gaze-card">
      {report ? <><HeadMovementResults report={report} /><button onClick={() => void copy()}>Copy Head Movement Validation Report</button></>
        : <p role="status">Validation {phase}: {snapshot?.reason}. No incompatible measurements are retained.</p>}
      <button onClick={() => onDone(report)}>Back to Model Diagnostics</button>
      {message && <p role="status">{message}</p>}
    </div>}
  </section>, surface)
}
