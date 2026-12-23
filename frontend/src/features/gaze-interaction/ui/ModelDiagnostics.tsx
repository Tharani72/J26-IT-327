import { COMPARISON_PROFILES, regressionDefinition } from '../regression/interactionFeatures'
import { comparisonModels } from '../calibration/independentValidation'
import { researchResults } from '../research/results'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { coverageReport } from '../diagnostics/coverageReport'
import { TRAINING_STRATEGIES, type TrainingStrategy } from '../calibration/trainingStrategies'
import type { ValidationModels } from '../calibration/independentValidation'
import { HeadMovementGazeValidation, HeadMovementResults } from './HeadMovementGazeValidation'
import type { HeadGazeReport } from '../validation/gazeHeadValidation'
import { reconcileTrainingSamples } from '../validation/trainingSampleCounts'
import { IndependentValidation } from './IndependentValidation'
import type { IndependentReport } from '../calibration/independentValidation'
import { completedRegressionData } from '../regression/dataset'
import { calibrationMethodReport, type CalibrationMethodReport } from '../calibration/researchReport'
import type { CalibrationSession } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import { REGRESSION_PROFILES, RIDGE_DEFAULT_LAMBDA, type Evaluation, type ModelComparison } from '../regression/contracts'
import { fitCalibrationModels, modelReport } from '../regression/evaluation'
import './modelDiagnostics.css'
import type { FeatureProfile } from '../features/featureSchema'
import { LiveGazeLab, type LiveGazeInput } from './LiveGazeLab'

const EvaluationView = memo(function EvaluationView({ title, result, pathGroups = false }: { title: string; result: Evaluation; pathGroups?: boolean }) {
  const metrics = result.metrics
  if (!metrics) return <section aria-label={title}><h4>{title}</h4><p>Unavailable: {result.reason}</p></section>
  const coordinates = result.perTarget.flatMap(target => [target.expected, target.meanPredicted])
  const minX = Math.min(0, ...coordinates.map(point => point.x)) - .08, maxX = Math.max(1, ...coordinates.map(point => point.x)) + .08
  const minY = Math.min(0, ...coordinates.map(point => point.y)) - .08, maxY = Math.max(1, ...coordinates.map(point => point.y)) + .08
  return <section aria-label={title}><h4>{title}</h4>
    <p>{metrics.sampleCount} observations / {metrics.targetCount} targets · Out of bounds: {metrics.outOfBoundsCount}</p>
    <p>Normalized mean Euclidean: {metrics.meanEuclideanNormalized.toFixed(5)} · RMSE X: {metrics.rmseXNormalized.toFixed(5)} / Y: {metrics.rmseYNormalized.toFixed(5)}</p>
    <p>CSS px Euclidean mean: {metrics.meanEuclideanCssPx.toFixed(2)} · median: {metrics.medianEuclideanCssPx.toFixed(2)} · P90: {metrics.p90EuclideanCssPx.toFixed(2)}</p>
    <svg className="model-target-plot" role="img" aria-label={`${title}: intended targets and mean raw predictions`} viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}>
      <rect x="0" y="0" width="1" height="1" fill="#f7fafb" stroke="#687b86" strokeWidth=".004" />
      {result.perTarget.map(target => <g key={target.targetId}>
        <title>{target.targetId}: intended {target.expected.x.toFixed(3)}, {target.expected.y.toFixed(3)}; mean prediction {target.meanPredicted.x.toFixed(3)}, {target.meanPredicted.y.toFixed(3)}</title>
        <line x1={target.expected.x} y1={target.expected.y} x2={target.meanPredicted.x} y2={target.meanPredicted.y} stroke="#78909c" strokeWidth=".003" />
        <circle cx={target.expected.x} cy={target.expected.y} r=".012" fill="#1265a6" />
        <path d={`M ${target.meanPredicted.x - .012} ${target.meanPredicted.y - .012} l .024 .024 m 0 -.024 l -.024 .024`} stroke="#b34208" strokeWidth=".006" />
      </g>)}
    </svg>
    <p>{pathGroups ? 'Trajectory dots are group-mean intended labels, not fixed targets. Numerical errors use each timestamp-matched sample label. ' : ''}Blue dots: intended targets. Orange crosses: per-target mean raw predictions. Top-left origin; X right / Y down. Plot expands for out-of-bounds means; no clipping to [0,1].</p>
    <details><summary>Per-target numerical errors and positions</summary>
      <table><thead><tr><th>Target</th><th>Intended X,Y</th><th>Mean predicted X,Y</th><th>Mean CSS px error</th><th>Out of bounds</th></tr></thead>
        <tbody>{result.perTarget.map(target => <tr key={target.targetId}><th>{target.targetId}</th><td>{target.expected.x.toFixed(3)}, {target.expected.y.toFixed(3)}</td><td>{target.meanPredicted.x.toFixed(3)}, {target.meanPredicted.y.toFixed(3)}</td><td>{target.metrics.meanEuclideanCssPx.toFixed(2)}</td><td>{target.metrics.outOfBoundsCount}</td></tr>)}</tbody>
      </table>
    </details>
  </section>
})

/** Mounted only for a completed compatible session. Unmounting drops all fitted state. */
export function ModelDiagnostics({ session, viewport, validate, surface, liveInput, onLiveModeChange, onResearchReport, adventure = false }: {
  session: CalibrationSession; viewport: ViewportContext; validate: () => boolean; surface: HTMLElement
  adventure?: boolean; liveInput: LiveGazeInput; onLiveModeChange: (active: boolean) => void; onResearchReport?: (report: CalibrationMethodReport) => void
}) {
  const [coverageExpanded, setCoverageExpanded] = useState(false)
  const [trainingStrategy, setTrainingStrategy] = useState<TrainingStrategy>('legacy-balanced')
  const [strategyModels, setStrategyModels] = useState<Partial<Record<TrainingStrategy, ValidationModels>>>({})
  const coverage = useMemo(() => { try { return coverageReport(session, viewport) } catch { return null } }, [session, viewport])
  const [headValidating, setHeadValidating] = useState(false), [headReport, setHeadReport] = useState<HeadGazeReport | null>(null)
  const [validating, setValidating] = useState(false), [independent, setIndependent] = useState<IndependentReport | null>(null)
  const [lambda, setLambda] = useState(String(RIDGE_DEFAULT_LAMBDA))
  const [status, setStatus] = useState('Not fitted'), [message, setMessage] = useState('')
  const [comparison, setComparison] = useState<ModelComparison | null>(null)
  const [selectedProfile, setSelectedProfile] = useState<FeatureProfile>('full'), [live, setLive] = useState(false)
  const operation = useRef(0), headOperation = useRef(0)
  const job = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (job.current !== null) clearTimeout(job.current) } }, [])
  const countsAudit = useMemo(() => { try { return { counts: reconcileTrainingSamples(session, viewport, comparison, trainingStrategy), reason: null } } catch (error) { return { counts: null, reason: error instanceof Error ? error.message : 'count-audit-unavailable' } } }, [session, viewport, comparison, trainingStrategy])
  const counts = countsAudit.counts
  const showPanels = !headValidating && !validating && !live
  useLayoutEffect(() => {
    if (coverage) researchResults.record(session.id, session.method, 'training-coverage', 'completion', coverage)
    if (counts) researchResults.record(session.id, session.method, 'training-counts', 'completion', counts)
  }, [])
  const retainIndependent = (report: IndependentReport) => researchResults.record(session.id, session.method, 'independent-validation', report.validationSessionId, { ...report, status: 'completed' })
  const retainHead = (report: HeadGazeReport) => researchResults.record(session.id, session.method, 'head-validation', `${operation.current}:head-${headOperation.current}`, report)
  const reset = () => { researchResults.validity(session.id, 'cleared', 'Models explicitly reset or training strategy changed; historical metrics remain.'); setStrategyModels({}); setHeadReport(null); setHeadValidating(false); setIndependent(null); setValidating(false); onLiveModeChange(false); if (job.current !== null) clearTimeout(job.current); job.current = null; setComparison(null); setStatus('Not fitted'); setMessage('Models cleared; calibration samples retained.') }
  const fit = (controlled = false) => {
    if (job.current !== null) clearTimeout(job.current)
    researchResults.validity(session.id, 'fitting', 'Model fitting in progress; previous historical fits are not active.');
    setStrategyModels({}); setHeadReport(null); setIndependent(null); setComparison(null); setStatus('Fitting'); setMessage('')
    job.current = setTimeout(() => {
      job.current = null
      if (!mounted.current) return
      if (!validate() || session.phase !== 'completed') { setStatus('Unavailable: calibration context changed'); return }
      const results = Object.fromEntries((controlled ? TRAINING_STRATEGIES : [trainingStrategy]).map(strategy => [strategy, fitCalibrationModels(session, viewport, performance.now(), Number(lambda), strategy)])) as Partial<Record<TrainingStrategy, ModelComparison>>
      const result = results[trainingStrategy]!
      const fitId = String(++operation.current)
      for (const [strategy, comparison] of Object.entries(results)) {
        researchResults.record(session.id, session.method, 'model-fitting', `${fitId}:${strategy}`, { strategy, ...JSON.parse(modelReport(comparison)) })
        researchResults.record(session.id, session.method, 'training-counts', `${fitId}:${strategy}`, reconcileTrainingSamples(session, viewport, comparison, strategy as TrainingStrategy))
      }
      if (controlled) researchResults.record(session.id, session.method, 'strategy-comparison', fitId, { strategyResults: Object.entries(results).map(([strategy, comparison]) => ({ strategy, ...JSON.parse(modelReport(comparison)) })) })
      researchResults.validity(session.id, result.status === 'ready' ? 'compatible-active' : 'cleared', result.status === 'ready' ? 'Current fitted models are compatible with the active calibration surface only.' : `Fit failed: ${result.reason}`)
      setStrategyModels(Object.fromEntries(Object.entries(results).flatMap(([strategy, comparison]) => comparison.status === 'ready' && comparison.profiles ? [[strategy, comparisonModels(comparison)]] : [])))
      setMessage(Object.entries(results).filter(([, comparison]) => comparison.status !== 'ready').map(([strategy, comparison]) => `${strategy}: ${comparison.reason}`).join('; '))
      setComparison(result); if (result.status === 'ready') onResearchReport?.(calibrationMethodReport(session, completedRegressionData(session, viewport, trainingStrategy), result, null)); setStatus(result.status === 'ready' ? 'Fitted' : `Failed: ${result.reason}`)
    }, 0)
  }
  return <section className="model-diagnostics" aria-label="Developer regression model diagnostics">
    <h3>Personalized continuous regression diagnostics</h3>
    <p>Training fit and grouped held-out target results are preliminary diagnostics, not independent scientific validation. No confidence score.</p>
    {coverage && showPanels && <details><summary>Review Training Coverage</summary><p>Retained {coverage.retained.observations}; all-three eligible {coverage.eligible.observations}. Legacy quota {coverage.legacyQuota ?? 'not applicable'}. {coverage.legacyRule}</p>
      <table><thead><tr><th>Strategy</th><th>Rows / exclusions</th><th>Spatial bins</th><th>Trajectory segments</th><th>Time quartiles</th><th>Effective rank / active dimensions</th></tr></thead><tbody>{coverage.strategies.map(row => <tr key={row.strategy}><th>{row.strategy}</th><td>{row.selected.observations} / {row.excluded}</td><td>{row.selected.occupiedSpatialBins}/16</td><td>{row.selected.observedSegmentCount} (retained {coverage.retained.observedSegmentCount})</td><td>{row.selected.temporalQuartiles.join(' / ')}</td><td>{row.conditioning.effectiveRank}/{row.conditioning.activeDimensions}{row.conditioning.rankDeficient ? ' rank deficient' : ''}</td></tr>)}</tbody></table>
      <details onToggle={event => setCoverageExpanded(event.currentTarget.open)}><summary>Bin populations, trajectory coverage, feature spread and correlations</summary>{coverageExpanded && <pre>{JSON.stringify(coverage, null, 2)}</pre>}</details>
      <button onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify(coverage, null, 2)); if (mounted.current) setMessage('Summary-only training coverage copied.') } catch { if (mounted.current) setMessage('Clipboard unavailable.') } }}>Copy Training Coverage Report</button>
    </details>}
    <label>Training strategy <select aria-label="Training strategy" disabled={status === 'Fitting'} value={trainingStrategy} onChange={event => { reset(); setTrainingStrategy(event.target.value as TrainingStrategy) }}>{TRAINING_STRATEGIES.map(strategy => <option key={strategy} value={strategy}>{strategy}</option>)}</select></label>
    <p>Choose before validation. All eligible is a controlled alternative, not an accuracy fix. Changing strategy requires refitting and new independent validation.</p>
    <label>Ridge lambda <input aria-label="Ridge lambda" type="number" min="0.000001" step="0.01" value={lambda} onChange={event => setLambda(event.target.value)} /></label>
    <p>Provisional default 0.01. Objective: mean squared error + lambda × squared standardized slopes; intercept unpenalized. No automatic hyperparameter selection.</p>
    <div className="calibration-actions"><button disabled={status === 'Fitting' || !Number.isFinite(Number(lambda)) || Number(lambda) <= 0} onClick={() => fit(false)}>Fit Models</button><button onClick={reset}>Reset Models</button><button disabled={status === 'Fitting' || !Number.isFinite(Number(lambda)) || Number(lambda) <= 0} onClick={() => fit(true)}>Fit Strategy Comparison Models</button>
      <button disabled={!comparison} onClick={async () => { if (!comparison) return; try { await navigator.clipboard.writeText(modelReport(comparison)); if (mounted.current) setMessage('Status-only model report copied.') } catch { if (mounted.current) setMessage('Clipboard unavailable.') } }}>Copy Model Report</button></div>
    <p>Model fitting status: <output aria-label="Model fitting status">{status}</output></p>
    {countsAudit.reason && <p role="status">Training count audit unavailable: {countsAudit.reason}</p>}
    {counts && <section aria-label="Training sample count reconciliation"><h4>Training sample counts</h4>
      <p>Historical eligible: {counts.historicalEligibleObservations} (discarded {counts.historicalDiscardedEligibleObservations}); retained calibration: {counts.retainedCalibrationObservations}; eligible common cohort before balancing: {counts.commonAllThreeEligibleBeforeBalancing}; selected after balancing: {counts.selectedAfterBalancing}.</p>
      <p>Excluded retained observations: {counts.totalExcludedRetainedObservations} (common-profile exclusions {counts.commonCohortExcluded}, balancing exclusions {counts.balancingExcluded}). Collection rejections: {counts.collectionRejectedObservations}, separate from retained exclusions.</p>
      {counts.models.map(model => <p key={model.profile}>{model.profile}: final fitted samples {model.finalFittingSampleCount ?? 'Not fitted'}; {model.fitStatus}{model.selectedCountMatchesFit === false ? ' WARNING: fitted and selected counts differ; investigate before comparing models.' : ''}</p>)}
      <details><summary>Exclusion reasons and reported 324 observations</summary><p>{Object.entries(counts.exclusionReasons).map(([reason, count]) => `${reason}: ${count}`).join('; ')}</p><p>{counts.reported324.explanation}</p></details>
    </section>}
    {comparison?.status === 'ready' && comparison.profiles && <>
      <label>Live gaze model <select aria-label="Live gaze model" value={selectedProfile} onChange={event => setSelectedProfile(event.target.value as FeatureProfile)}><option value="eyeOnly">Eye Only (10)</option><option value="eyeRotation">Eye + Head Rotation (13)</option><option value="full">Full Features (18)</option></select></label>
      <p>Full is a provisional default from one reported session; not a scientifically validated best model.</p>
      <p>{independent ? 'Independent validation completed for these frozen models.' : 'Independent validation not performed. Complete the separate fixed-target stage before interpreting live accuracy.'}</p>
      {counts && <button onClick={() => { if (validate()) { headOperation.current++; setHeadReport(null); setHeadValidating(true); onLiveModeChange(true) } }}>Open Independent Head Movement Validation</button>}
      {headValidating && counts && <HeadMovementGazeValidation reportOperationId={`${operation.current}:head-${headOperation.current}`} training={session} viewport={viewport} surface={surface} input={liveInput} counts={counts} strategy={trainingStrategy} strategyModels={strategyModels}
        models={comparisonModels(comparison)}
        onCompleted={retainHead} onDone={report => { setHeadValidating(false); onLiveModeChange(false); if (report && validate()) { setHeadReport(report); onResearchReport?.(calibrationMethodReport(session, completedRegressionData(session, viewport, trainingStrategy), comparison, independent, report)) } }} />}
      {headReport && counts && showPanels && <><HeadMovementResults report={headReport} /><button onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify({ ...headReport, trainingSampleCounts: counts }, null, 2)); if (mounted.current) setMessage('Summary-only head movement report copied.') } catch { if (mounted.current) setMessage('Clipboard unavailable.') } }}>Copy Head Movement Validation Report</button></>}
      <button onClick={() => { if (validate()) { setValidating(true); onLiveModeChange(true) } }}>{adventure ? 'Start Magic Flowers' : 'Start Independent Validation'}</button>
      {validating && <IndependentValidation adventure={adventure} training={session} viewport={viewport} surface={surface} input={liveInput}
        models={comparisonModels(comparison)}
        onCompleted={retainIndependent} onDone={report => { setValidating(false); onLiveModeChange(false); if (report) { setIndependent(report); onResearchReport?.(calibrationMethodReport(session, completedRegressionData(session, viewport), comparison, report)) } }} />}
      {independent && <section aria-label="Independent validation results"><h4>Independent fixed-target validation</h4><p>Common comparison cohort: {independent.commonFrameObservations} frames across {independent.comparisonProfiles.join(', ')}. The values below are common-frame errors; availability is reported separately per model.</p>
        {independent.profiles.map(result => <div key={result.profile}><p>{result.profile}: mean {result.commonFrameMetrics?.meanEuclideanCssPx.toFixed(2) ?? 'Unavailable'} px; median {result.commonFrameMetrics?.medianEuclideanCssPx.toFixed(2) ?? 'Unavailable'} px; P90 {result.commonFrameMetrics?.p90EuclideanCssPx.toFixed(2) ?? 'Unavailable'} px; RMSE X/Y {(result.commonFrameMetrics ? result.commonFrameMetrics.rmseXNormalized * viewport.width : undefined)?.toFixed(2)}/{(result.commonFrameMetrics ? result.commonFrameMetrics.rmseYNormalized * viewport.height : undefined)?.toFixed(2)} px; OOB rate {(result.commonFrameMetrics ? result.commonFrameMetrics.outOfBoundsCount / result.commonFrameMetrics.sampleCount : undefined)?.toFixed(3)}; Valid rate {result.validPredictionRate?.toFixed(3)}</p>
          <details><summary>{result.profile} profile-specific per-target error</summary>{result.perTarget.map(target => <p key={target.targetId}>{target.targetId}: mean {target.metrics?.meanEuclideanCssPx.toFixed(2) ?? 'Unavailable'} px, median {target.metrics?.medianEuclideanCssPx.toFixed(2)}, P90 {target.metrics?.p90EuclideanCssPx.toFixed(2)}</p>)}</details></div>)}
      </section>}
      <button onClick={() => { if (validate()) { setLive(true); onLiveModeChange(true) } }}>Start Live Gaze</button>
      {live && <LiveGazeLab models={comparisonModels(comparison)}
        session={session} viewport={viewport} surface={surface} input={liveInput} initialProfile={selectedProfile} onProfileChange={setSelectedProfile}
        onBack={() => { setLive(false); onLiveModeChange(false) }} />}
    </>}
    {comparison && showPanels && <>
      {session.method !== 'static' && <p>Continuous/hybrid evaluation groups trajectory blocks, purges neighbouring blocks and 2-second temporal neighbours. It is not static leave-one-target-out or independent validation.</p>}
      <p>Source observations: {comparison.sourceSamples} · Common all-three cohort: {comparison.commonSamples} · Excluded: {comparison.excludedSamples} · {session.method === 'static' ? 'Distinct targets' : 'Collection groups/cells (not fixed-point labels for trajectory samples)'}: {comparison.distinctTargets}</p>
      {comparison.profiles && COMPARISON_PROFILES.filter(profile => !!comparison.profiles?.[profile]).map((profile, index) => {
        const result = comparison.profiles![profile]!
        return <section key={profile} aria-label={`Model ${String.fromCharCode(65 + index)} ${profile}`}><h3>Model {String.fromCharCode(65 + index)}: {profile} ({regressionDefinition(profile).dimension} features)</h3>
          <p>{profile === 'interaction' ? 'Experimental Model D: selected eye?head products; not the live default. No independent physical improvement is established.' : ''}</p>
          <p>Fit / grouped evaluation timing (CPU wall ms): {result.timing?.fitMs.toFixed(2) ?? 'Unavailable'} / {result.timing?.groupedEvaluationMs.toFixed(2) ?? 'Unavailable'}</p>
          <p>Fit: {result.fit.status}{result.fit.reason ? ` — ${result.fit.reason}` : ''}</p>
          <EvaluationView pathGroups={session.method === 'continuous' || session.method === 'hybrid'} title="Training fit diagnostics" result={result.training} />
          <EvaluationView pathGroups={session.method === 'continuous' || session.method === 'hybrid'} title="Grouped held-out target evaluation" result={result.heldOut} />
        </section>
      })}
    </>}
    {message && <p role="status">{message}</p>}
  </section>
}
