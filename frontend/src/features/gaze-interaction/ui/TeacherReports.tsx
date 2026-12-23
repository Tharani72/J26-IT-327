import { JOURNEY_SI as J } from '../localisation/journeySi'
import { INTERACTION_SI as I } from '../localisation/interactionSi'
import { PICTURE_SI as P } from '../activities/picture-selection/si'
import { useState, useSyncExternalStore } from 'react'
import { APP_SI as T } from '../localisation/appSi'
import { SI } from '../localisation/si'
import { researchResults, type ResearchSession, type ResearchResult } from '../research/results'
import { downloadReport, reportsCsv } from '../research/exportReports'

type Row = Record<string, unknown>
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}
const array = (value: unknown): Row[] => Array.isArray(value) ? value.map(object) : []
const profileNames: Record<string, string> = { eyeOnly: 'A', eyeRotation: 'B', full: 'C', interaction: 'D' }
const format = (value: unknown, percent = false) => typeof value === 'number' && Number.isFinite(value) ? percent ? `${(value * 100).toFixed(1)}%` : new Intl.NumberFormat('si-LK', { maximumFractionDigits: 2 }).format(value) : T.noMetric
const status = (value: unknown) => T.statuses[String(value)] ?? T.noMetric
const latest = (session: ResearchSession, kind: string) => [...session.reports].reverse().find(report => report.kind === kind)
const stamp = (value: string) => { const d = new Date(value), n = (value: number) => String(value).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())}` }

export function ReportStorageStatus() {
  const storage = useSyncExternalStore(researchResults.subscribe, researchResults.storageSnapshot)
  return <div className={`storage-status storage-${storage.state}`} role={storage.state === 'error' ? 'alert' : 'status'}>
    {storage.state === 'error' ? <>{T.storageError} <button onClick={() => researchResults.retry()}>{T.retry}</button></> : T[storage.state === 'loading' ? 'loading' : storage.state === 'saving' ? 'saving' : storage.state === 'memory' ? 'memory' : 'saved']}
  </div>
}

export function TeacherReports({ section, technical = false }: { section: string; technical?: boolean }) {
  const allSessions = useSyncExternalStore(researchResults.subscribe, researchResults.snapshot)
  const sessions = technical ? allSessions : allSessions.filter(row => row.method !== 'headMovementDiagnostic')
  const storage = useSyncExternalStore(researchResults.subscribe, researchResults.storageSnapshot)
  const historyUnavailable = ['loading', 'error', 'memory'].includes(storage.state)
  const emptyTitle = storage.state === 'error' ? T.noMetric : storage.state === 'loading' ? T.loading : storage.state === 'memory' ? T.memory : T.empty
  const emptyDescription = storage.state === 'error' ? T.storageError : T.emptyHint
  const [selected, setSelected] = useState(''), [message, setMessage] = useState('')
  const sorted = [...sessions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), session = sorted.find(row => row.sessionId === selected) ?? sorted[0]
  const exportFile = (csv: boolean, single = false) => {
    try { downloadReport(csv ? reportsCsv(single && session ? [session] : sorted) : researchResults.export(single ? session?.sessionId : undefined), `omnisign-${single ? session?.sessionId : 'research-summary'}.${csv ? 'csv' : 'json'}`, csv ? 'text/csv;charset=utf-8' : 'application/json'); setMessage(T.exportDone) }
    catch { setMessage(T.exportFailed) }
  }
  const remove = async (all = false) => { if (!window.confirm(all ? T.confirmClear : T.confirmDelete)) return; if (all) researchResults.clear(); else if (session) { researchResults.remove(session.sessionId); setSelected('') } await researchResults.flush(); setMessage(researchResults.storageSnapshot().state === 'error' ? T.storageError : T.deleted) }
  if (section === 'home') return <section className="teacher-reports" aria-label={T.overview}><ReportStorageStatus/><div className="summary-grid">{[[T.savedSessions, historyUnavailable ? T.noMetric : sessions.length], [T.completedSessions, historyUnavailable ? T.noMetric : sessions.filter(row => row.completionStatus === 'completed').length], [T.evaluatedSessions, historyUnavailable ? T.noMetric : sessions.filter(row => row.workflowStatus === 'completed').length]].map(([label, count]) => <article className="app-card" key={label}><h3>{label}</h3><strong className="summary-number" style={historyUnavailable ? { fontSize: '1rem' } : undefined}>{count}</strong></article>)}</div><article className="app-card">{session ? <><h3>{T.session}</h3><p>{stamp(session.updatedAt)} / {status(session.completionStatus)}</p><a href="#teacher/results">{T.results}</a></> : <><h3>{emptyTitle}</h3><p>{emptyDescription}</p></>}<p>{T.noLearning}</p></article></section>
  return <section className="teacher-reports" aria-label={T.reports}>
    <ReportStorageStatus/>
    <p>{T.localOnly}</p>
    {section === 'reports' && <button className="danger" onClick={() => void remove(true)}>{T.clear}</button>}
    {!session ? <div className="app-card"><h3>{emptyTitle}</h3><p>{emptyDescription}</p></div> : <>
      <div className="report-actions"><button onClick={() => exportFile(false)}>{T.allJson}</button><button onClick={() => exportFile(true)}>{T.allCsv}</button>
      </div>
      <label className="session-picker">{T.sessionChoose}<select value={session.sessionId} onChange={event => setSelected(event.target.value)}>{sorted.map((row, index) => <option key={row.sessionId} value={row.sessionId}>{T.session} {sorted.length - index} · {stamp(row.createdAt)} · {status(row.completionStatus)}</option>)}</select></label>
      <article className="app-card">
        <h3>{T.details}</h3>{technical && <p className="report-id">{session.sessionId}</p>}
        <dl className="facts-grid"><div><dt>{T.created}</dt><dd>{stamp(session.createdAt)}</dd></div><div><dt>{T.updated}</dt><dd>{stamp(session.updatedAt)}</dd></div>
          <div><dt>{T.method}</dt><dd>{T.methods[session.method] ?? T.noMetric}</dd></div><div><dt>{T.completion}</dt><dd>{status(session.completionStatus)}</dd></div><div><dt>{T.workflow}</dt><dd>{status(session.workflowStatus)}</dd></div><div><dt>{T.modelState}</dt><dd>{status(session.modelValidity)}</dd></div></dl>
        <p>{T.historical}</p>
        <div className="report-actions"><button onClick={() => exportFile(false, true)}>{T.json}</button><button onClick={() => exportFile(true, true)}>{T.csv}</button><button className="danger" onClick={() => void remove()}>{T.delete}</button></div>
      </article>
      {section === 'results' ? <SessionResults session={session} technical={technical}/> : <details className="app-card"><summary>{T.results}</summary><SessionResults session={session} technical={technical}/></details>}
    </>}
    {message && <p role="status">{message}</p>}
  </section>
}

function SessionResults({ session, technical }: { session: ResearchSession; technical: boolean }) {
  if (!technical) return <TeacherOutcome session={session}/>
  return <ResearchSessionResults session={session}/>
}
export function ResearchSessionResults({ session }: { session: ResearchSession }) {
  const selection = object(latest(session, 'model-selection')?.data), fit = [...session.reports].reverse().find(report => report.kind === 'model-fitting' && object(report.data).strategy === 'all-eligible') ?? latest(session, 'model-fitting')
  const calibration = object([...session.reports].reverse().find(report => report.kind === 'calibration' && object(report.data).status === 'completed')?.data ?? latest(session, 'calibration')?.data)
  const independent = latest(session, 'independent-validation'), head = latest(session, 'head-validation')
  const continuous = object(calibration.continuousHead), quality = object(latest(session, 'quality-check')?.data)
  return <>
    <section className="app-card"><h3>{T.selection}</h3><p>{profileNames[String(selection.selectedProfile)] ?? T.noSelection}</p>{!selection.selectedProfile && <p>{T.facilitator}</p>}{!!selection.selectedProfile && <p>{T.selectionWhy}</p>}<p>{T.accuracyCaution}</p></section>
    <details className="app-card" open><summary>{T.comparison}</summary>{fit ? <ModelTable report={fit} training/> : <p>{T.noFit}</p>}</details>
    <details className="app-card"><summary>{T.independent}</summary>{independent ? <ModelTable report={independent}/> : head && String(object(head.data).protocol).includes('m01') ? <ModelTable report={head}/> : <p>{T.missingOperation}</p>}</details>
    <details className="app-card"><summary>{T.headValidation}</summary>{head ? <><ModelTable report={head}/>{array(object(head.data).perCondition).map(row => <details key={String(row.condition)}><summary>{T.additionalHeadConditions[String(row.condition)] ?? SI.conditions[String(row.condition) as keyof typeof SI.conditions] ?? T.headValidation}</summary><ModelTable report={{ ...head, data: { profiles: row.profiles } } as ResearchResult}/></details>)}</> : <p>{T.missingOperation}</p>}</details>
    <details className="app-card" open><summary>{T.quality}</summary><dl className="facts-grid">
      <div><dt>{T.targets}</dt><dd>{format(calibration.completedTargets)} / {format(calibration.totalTargets)}</dd></div>
      <div><dt>{T.retainedCount}</dt><dd>{format(calibration.retainedTrainingSamplesAtCompletion ?? calibration.retainedTrainingSampleCount)}</dd></div>
      <div><dt>{T.historicalEligible}</dt><dd>{format(object(calibration.historicalCollection).eligibleObservations)}</dd></div>
      <div><dt>{T.rejected}</dt><dd>{format(calibration.rejectedObservations)}</dd></div>
      <div><dt>{T.availability}</dt><dd>{format(continuous.trackingAvailability, true)}</dd></div>
      <div><dt>{T.chinInvalid}</dt><dd>{format(object(object(head?.data).landmark152).invalidFrequency, true)}</dd></div>
    </dl>{!!quality.status && <p>{session.modelValidity !== 'compatible-active' ? T.statuses.closed : quality.activationAllowed === true ? T.statuses.ready : T.facilitator}</p>}<p>{T.accuracyCaution}</p></details>
    <details className="app-card"><summary>{T.counts}</summary>{session.reports.filter(report => report.kind === 'training-counts').map(report => { const counts = object(report.data); return <div key={report.id}><p>{stamp(report.capturedAt)}</p><dl className="facts-grid"><div><dt>{T.retainedCount}</dt><dd>{format(counts.retainedCalibrationObservations)}</dd></div><div><dt>{T.historicalEligible}</dt><dd>{format(counts.historicalEligibleObservations)}</dd></div><div><dt>{T.selectedCount}</dt><dd>{format(counts.selectedAfterBalancing)}</dd></div><div><dt>{T.excluded}</dt><dd>{format(counts.totalExcludedRetainedObservations)}</dd></div></dl></div> })}{!session.reports.some(report => report.kind === 'training-counts') && <p>{T.missingOperation}</p>}</details>
  </>
}
function ModelTable({ report, training = false }: { report: ResearchResult; training?: boolean }) {
  const rows = array(object(report.data).profiles)
  if (!rows.length) return <p>{status(object(report.data).status)} / {T.noMetric}</p>
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={T.comparison}><table><thead><tr><th>{T.model}</th><th>{T.samples}</th><th>{T.error} ({T.meanUnit})</th><th>{T.p90}</th><th>{T.out}</th><th>{T.availability}</th><th>{T.jitter}</th></tr></thead><tbody>{rows.map(row => {
    const metrics = object(training ? object(row.heldOut).metrics : row.commonFrameMetrics ?? row.metrics)
    return <tr key={String(row.profile)}><th scope="row">{profileNames[String(row.profile)] ?? T.noMetric}{training && <small style={{ display: 'block' }}>{status(row.fitStatus)}</small>}</th><td>{format(training ? row.fittingSamples : metrics.observations ?? metrics.sampleCount)}</td><td>{format(metrics.meanErrorCssPx ?? metrics.meanEuclideanCssPx)}</td><td>{format(metrics.p90ErrorCssPx ?? metrics.p90EuclideanCssPx)}</td><td>{format(row.outOfBoundsPredictionRate ?? metrics.outOfBoundsRate ?? (typeof metrics.outOfBoundsCount === 'number' && typeof metrics.sampleCount === 'number' && metrics.sampleCount > 0 ? metrics.outOfBoundsCount / metrics.sampleCount : null), true)}</td><td>{format(row.availability ?? row.validPredictionRate, true)}</td><td>{format(metrics.withinWindowJitterRmsCssPx)}</td></tr>
  })}</tbody></table></div>
}

function TeacherOutcome({ session }: { session: ResearchSession }) {
  if (session.method === 'pictureSelection') { const result = object(latest(session, 'picture-selection')?.data); return <section className="app-card"><h3>{P.title}</h3>{result.mode === 'free' ? <p>{P.freeCount}: {format(result.freeSelections)}</p> : <><p>{P.attempted}: {format(result.questionsAttempted)}</p><p>{P.right}: {format(result.confirmedCorrect)}</p></>}<p>{P.uncertain}: {format(result.uncertainResponses)}</p><p>{P.privacy}</p></section> }
  if (session.method === 'handsFreePractice') {
    const counts = object(object(latest(session, 'interaction')?.data).counts)
    return <section className="app-card" aria-label={I.results}><h3>{I.results}</h3><dl className="facts-grid"><div><dt>{I.completed}</dt><dd>{format(counts.completed)}</dd></div><div><dt>{I.uncertain}</dt><dd>{format(counts.uncertain)}</dd></div><div><dt>{I.losses}</dt><dd>{format(counts.trackingLosses)}</dd></div><div><dt>{I.fallback}</dt><dd>{format(counts.fallback)}</dd></div></dl><p>{I.experimental}</p><p>{I.privacy}</p></section>
  }
  const quality = object(latest(session, 'quality-check')?.data)
  const active = session.modelValidity === 'compatible-active'
  const checked = !!latest(session, 'head-validation') || !!latest(session, 'independent-validation')
  return <section className="app-card" aria-label={J.outcome}>
    <h3>{J.outcome}</h3>
    <p>{session.completionStatus === 'completed' ? J.completed : J.incomplete}</p>
    <p>{active && quality.activationAllowed === true ? J.ready : J.historical}</p>
    <p>{checked ? J.review : J.check}</p>
    <p>{T.accuracyCaution}</p>
    <a href="#teacher/calibration">{J.prepare}</a>
  </section>
}
