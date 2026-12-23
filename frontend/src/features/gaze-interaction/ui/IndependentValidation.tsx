import { researchResults } from '../research/results'
import { AdventureTarget, GardenBackdrop } from './AdventureArt'
import { AdventureProgress } from './ButterflyAdventure'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalibrationSession } from '../calibration/session'
import { independentValidationReport, type IndependentReport, type ValidationModels } from '../calibration/independentValidation'
import type { ViewportContext } from '../coordinates/contracts'
import type { LiveGazeInput } from './LiveGazeLab'

export function IndependentValidation({ training, models, viewport, surface, input, onDone, onCompleted, adventure = false }: {
  training: CalibrationSession; models: ValidationModels; viewport: ViewportContext; surface: HTMLElement; input: LiveGazeInput
  adventure?: boolean; onCompleted?: (report: IndependentReport) => void; onDone: (report: IndependentReport | null) => void
}) {
  const collector = useRef<CalibrationSession | null>(null), latest = useRef(input)
  latest.current = input
  const [, redraw] = useState(0), [message, setMessage] = useState('')
  const refresh = () => redraw(value => value + 1)
  useEffect(() => {
    const next = new CalibrationSession({ purpose: 'validation', profile: 'full' }), now = performance.now()
    if (input.trackingContext && next.start(viewport, input.trackingContext, now)) { next.prepare(now); next.begin(input.features.metadata.reference.id, now) }
    collector.current = next; refresh()
    let savedAt = -Infinity
    const checkpoint = (closing = false) => { if (next.phase !== 'completed') { const s = next.summary(); researchResults.checkpoint(training.id, training.method, 'independent-validation', next.id, { schema: 'omnisign.research.validation-progress.v1', status: closing && !['cancelled', 'invalidated'].includes(next.phase) ? 'interrupted' : next.phase, completedTargets: s.completedTargets, totalTargets: s.totalTargets, historicalEligibleObservations: s.historicalCollection.eligibleObservations, rejectedObservations: s.rejectedObservations }) } }
    // StrictMode replays setup/cleanup before the committed microtask. Do not
    // archive that throwaway collector as a second user validation attempt.
    let mounted = true, activated = false
    queueMicrotask(() => { if (mounted) { activated = true; checkpoint() } })
    const visibility = () => { if (document.hidden) { next.pause(performance.now()); refresh() } }
    document.addEventListener('visibilitychange', visibility)
    const timer = window.setInterval(() => {
      const current = latest.current, at = performance.now()
      next.checkContext(viewport, current.trackingContext, current.features.metadata.reference.id, current.running, at); next.tick(at); if (at - savedAt >= 1000) { checkpoint(); savedAt = at } refresh()
    }, 50)
    return () => { mounted = false; document.removeEventListener('visibilitychange', visibility); clearInterval(timer); if (activated) checkpoint(true); next.cancel(performance.now()); if (collector.current === next) collector.current = null }
  }, [])
  useEffect(() => { collector.current?.observe(input.features, viewport, performance.now()); refresh() }, [input.features, viewport])
  const phase = collector.current?.phase, presentation = collector.current?.presentationId
  useLayoutEffect(() => {
    if (phase !== 'target-presentation' || !presentation) return
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { collector.current?.presented(presentation, performance.now()); refresh() }) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [phase, presentation])
  const current = collector.current, summary = current?.summary()
  useLayoutEffect(() => { if (phase === 'completed' && current) {
    try { onCompleted?.(independentValidationReport(current, training, models, viewport, performance.now())) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'validation-report-failed') }
  } }, [phase])
  const active = current && !['completed', 'invalidated', 'cancelled', 'paused'].includes(current.phase)
  const finish = () => {
    try { onDone(independentValidationReport(current!, training, models, viewport, performance.now())) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'validation-report-failed') }
  }
  return createPortal(<section className="independent-validation" aria-label="Independent gaze validation">
    {adventure && <GardenBackdrop/>}
    {active && <div className="calibration-target" role="img" aria-label={`${adventure ? 'Magic flower' : 'Independent validation'} target ${current.target.id}`} style={{ left: `${current.target.point.x * 100}%`, top: `${current.target.point.y * 100}%` }}>{adventure && <AdventureTarget flower/>}</div>}
    {adventure ? <div className="adventure-flower-controls" style={current && current.target.point.y > .5 ? { top: '.5rem', bottom: 'auto' } : undefined}>
      <AdventureProgress stage={4} completed={summary?.completedTargets ?? 0} total={6}/>
      <p className="adventure-caption" role="status">{phase === 'completed' ? 'Magic Flowers finished! Thank you for exploring.' : phase === 'paused' ? 'Our flowers can wait. Take a break.' : phase === 'invalidated' ? 'The garden changed. Ask a grown-up to help.' : summary?.observationDiagnostics?.currentReasons.length ? 'We can wait. Let the camera see your whole face.' : 'Look at the little dot in the flower. Hold a comfortable pose.'}</p>
      <div className="adventure-actions">{phase === 'paused' ? <button onClick={() => { current?.resume(performance.now()); refresh() }}>Resume Magic Flowers</button> : <button disabled={!active} onClick={() => { current?.pause(performance.now()); refresh() }}>Pause Magic Flowers</button>}
        {phase === 'target-retry-required' && <button onClick={() => { current?.retry(performance.now()); refresh() }}>Try This Flower Again</button>}
        {phase === 'completed' && <button onClick={finish}>Finish Magic Flowers</button>}
        <button onClick={() => onDone(null)}>Exit Magic Flowers</button></div>
      <details className="adventure-facilitator"><summary>Facilitator: validation status</summary><output aria-label="Independent validation status">{phase}</output><p>Frozen models; flower observations are independent validation only, never training. Completion rewards do not establish fixation or accuracy.</p><p>{message || summary?.observationDiagnostics?.guidance}</p></details>
    </div> : <div className="calibration-live">
      <span>Independent validation — look at the target. <output aria-label="Independent validation status">{phase}</output> · {summary?.completedTargets}/6</span>
      {summary?.observationDiagnostics?.currentReasons.length ? <span>{summary.observationDiagnostics.guidance}</span> : null}
      {phase === 'target-retry-required' && <button onClick={() => { current?.retry(performance.now()); refresh() }}>Retry Validation Target</button>}
      {phase === 'paused' ? <button onClick={() => { current?.resume(performance.now()); refresh() }}>Resume Validation</button>
        : <button disabled={!active} onClick={() => { current?.pause(performance.now()); refresh() }}>Pause Validation</button>}
      {phase === 'completed' && <button onClick={() => {
        try { onDone(independentValidationReport(current!, training, models, viewport, performance.now())) }
        catch (error) { setMessage(error instanceof Error ? error.message : 'validation-report-failed') }
      }}>Finish Independent Validation</button>}
      {phase === 'invalidated' && <span>Context changed; recalibration required.</span>}
      <button onClick={() => onDone(null)}>Cancel Independent Validation</button>
      {message && <span role="status">{message}</span>}
    </div>}
  </section>, surface)
}
