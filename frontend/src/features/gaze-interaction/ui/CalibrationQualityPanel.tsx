import type { CSSProperties } from 'react'
import type { CalibrationSession } from '../calibration/session'
import type { Point2 } from '../coordinates/contracts'

export function CalibrationQualityPanel({ summary, target, onCopy, notice, compact = false }: {
  summary: ReturnType<CalibrationSession['summary']>; target?: Point2; onCopy?: () => void; notice?: string; compact?: boolean
}) {
  const quality = summary.observationDiagnostics
  const style: CSSProperties | undefined = target ? {
    [target.x < .5 ? 'right' : 'left']: '.5rem', [target.y < .5 ? 'bottom' : 'top']: target.y < .5 ? 'calc(10% + .75rem)' : '.5rem',
  } : undefined
  if (compact) return <section className="calibration-recovery calibration-quality-floating" style={style} aria-label="Calibration feature validity">
    <span>Target {summary.currentTarget.number}/{summary.totalTargets}: {summary.currentTarget.id} ? Retry count {summary.currentTarget.retries}</span>
    <p role="status" aria-label="Current calibration rejection">{quality?.currentReasons.length ? quality.currentReasons.join('; ') : 'Required features eligible; no current feature rejection.'}</p>
    {!!quality?.currentReasons.length && <p>{quality.guidance}</p>}
    {summary.status === 'target-retry-required' && <><p>Click Retry Target when valid tracking returns.</p><button onClick={onCopy}>Copy Calibration Report</button></>}
    {notice && <p role="status">{notice}</p>}
  </section>
  return <section className={`calibration-quality${target ? ' calibration-quality-floating' : ''}`} style={style} aria-label="Calibration feature validity">
    <p>Target {summary.currentTarget.number}/{summary.totalTargets}: {summary.currentTarget.id} · Retry count {summary.currentTarget.retries} · Attempt {summary.currentTarget.eligibleObservations} eligible / {summary.currentTarget.rejectedInAttempt} rejected</p>
    {quality ? <>
      <p aria-label="Calibration component validity">Eye: {quality.groups.eye.valid ? 'valid' : 'invalid'} · Head position: {quality.groups.headPosition.valid ? 'valid' : 'invalid'} · Head pose: {quality.groups.headPose.valid ? 'valid' : 'invalid'} · Frame: {quality.fresh ? 'fresh' : 'unavailable/stale'}</p>
      <p>Reference compatibility: {String(quality.reference.compatible)}{quality.reference.reason ? ` (${quality.reference.reason})` : ''} · Available profiles: {Object.entries(quality.profiles).filter(([, profile]) => profile.available).map(([name]) => name).join(', ') || 'none'}</p>
      <p role="status" aria-label="Current calibration rejection">{quality.currentReasons.length ? quality.currentReasons.join('; ') : 'Required features eligible; no current feature rejection.'}</p>
      <p>Consecutive invalid observations: {quality.consecutiveInvalidObservations ?? 'Unknown (no frame identity)'} · Source age: {quality.ageMs?.toFixed(0) ?? 'Unavailable'} ms</p>
      <p>{quality.guidance}</p>
      <details><summary>Component reasons and last attempt</summary>
        {Object.entries(quality.groups).map(([name, group]) => <p key={name}>{name}: {group.reason ?? 'no component error'}; geometry {String(group.geometryValid)}, synchronized {String(group.synchronized)}</p>)}
        <p>Provisional open-eye guard: {String(quality.openEyeGuard)}. Availability is geometric; collection also requires fresh eligible observations and the active window.</p>
        {summary.currentTarget.lastAttempt && <p>Last attempt: {summary.currentTarget.lastAttempt.outcome}; {summary.currentTarget.lastAttempt.eligibleObservations} eligible, {summary.currentTarget.lastAttempt.rejected} rejected, {summary.currentTarget.lastAttempt.coverageMs.toFixed(0)} ms coverage.</p>}
        {summary.lastRejection && <p>Last historical rejection ({summary.lastRejection.targetId}): {summary.lastRejection.category}: {summary.lastRejection.details.join('; ')}</p>}
      </details>
    </> : <p>Waiting for feature observations.</p>}
    {!target && <p>Historical eligible observations: {summary.historicalCollection.eligibleObservations}; historical committed target samples: {summary.historicalCollection.committedTargetSamples}. Retained samples: {summary.retainedTotalSamples} ({summary.retainedTrainingSamples} completed-target / {summary.retainedPendingSamples} pending); currently available for fitting: {summary.trainingSamplesAvailable}.</p>}
    {onCopy && <button onClick={onCopy}>Copy Calibration Report</button>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
