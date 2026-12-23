import type { ResearchSession } from './results'

/** Scalar summary metrics only; raw arrays never enter the report store. */
export function reportsCsv(sessions: readonly ResearchSession[]) {
  const rows: unknown[][] = [['sessionId', 'createdAt', 'completionStatus', 'reportKind', 'profile', 'metric', 'value']]
  for (const session of sessions) {
    rows.push([session.sessionId, session.createdAt, session.completionStatus, 'session', '', 'workflowStatus', session.workflowStatus])
    for (const report of session.reports) {
      const walk = (value: unknown, path: string, profile = '') => {
        if (typeof value === 'number' || typeof value === 'boolean') rows.push([session.sessionId, session.createdAt, session.completionStatus, report.kind, profile, path, value])
        else if (value && typeof value === 'object') Object.entries(value).forEach(([key, item]) => walk(item, path ? `${path}.${key}` : key, String((value as Record<string, unknown>).profile ?? profile)))
      }
      walk(report.data, '')
    }
  }
  const cell = (value: unknown) => { let text = String(value ?? ''); if (typeof value === 'string' && /^[=+\-@\t\r\n]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"` }
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
export function downloadReport(text: string, filename: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type })), link = document.createElement('a')
  try { link.href = url; link.download = filename; document.body.appendChild(link); link.click() }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 0) }
}
