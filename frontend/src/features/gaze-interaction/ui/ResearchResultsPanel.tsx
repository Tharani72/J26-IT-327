import { memo, useState, useSyncExternalStore } from 'react'
import { researchResults } from '../research/results'

export const ResearchResultsPanel = memo(function ResearchResultsPanel() {
  const storage = useSyncExternalStore(researchResults.subscribe, researchResults.storageSnapshot)
  const sessions = useSyncExternalStore(researchResults.subscribe, researchResults.snapshot), [message, setMessage] = useState('')
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); setMessage('Summary-only report copied.') } catch { setMessage('Clipboard unavailable. Use the report text or JSON export.') } }
  return <details><summary>Research Results (developer)</summary><section aria-label="Research Results" style={{ maxHeight: '65vh', overflow: 'auto', background: '#17313d', color: 'white', padding: '0.7rem' }}>
    <p>Historical summaries only. These reports cannot restore or authorize a model. Summary-only IndexedDB storage survives reload and browser restart on this origin. No raw biometrics, models or automatic uploads are stored. Browser data deletion removes reports.</p>
    {storage.state === 'error' && <p role="alert">Report storage failed: {storage.error}. Export before leaving. <button onClick={() => researchResults.retry()}>Retry Report Storage</button></p>}
    {!sessions.length && <p>No retained results. Previous cleared physical sessions cannot be recovered or reconstructed.</p>}
    {sessions.map(row => <article key={row.sessionId} aria-label={`Research session ${row.sessionId}`}>
      <h3>{row.sessionId} ? {row.method}</h3><p>{row.method === 'headMovementDiagnostic' ? 'Diagnostic completion' : 'Calibration completion'}: {row.completionStatus}. Model validity: <strong>{row.modelValidity}</strong>. {row.validityReason}</p>
      <p>Operations not listed here were not captured; three profile entries or retained sample counts alone do not prove fitting or validation.</p>
      {row.reports.map(report => <details key={report.id}><summary>{report.kind} ? {report.capturedAt}</summary>
        <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '20rem', overflow: 'auto' }}>{JSON.stringify(report.data, null, 2)}</pre>
        <button onClick={() => void copy(JSON.stringify(report, null, 2))}>Copy {report.kind} report</button>
      </details>)}
    </article>)}
    <button disabled={!sessions.length} onClick={() => {
      const blob = new Blob([researchResults.export()], { type: 'application/json' }), url = URL.createObjectURL(blob), link = document.createElement('a')
      link.href = url; link.download = 'omnisign-research-summary.json'; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 0); setMessage('Summary JSON exported locally.')
    }}>Export Combined Research Summary JSON</button>
    <button disabled={!sessions.length} onClick={() => { if (!window.confirm('Delete all saved research summaries? This cannot be undone.')) return; researchResults.clear(); setMessage('Historical results cleared. Active calibration/models are unchanged; future completed operations may add new summaries.') }}>Clear Results</button>
    {message && <p role="status">{message}</p>}
  </section></details>
})
