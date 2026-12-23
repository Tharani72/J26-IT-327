import { sourceProfile } from '../regression/interactionFeatures'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CalibrationSession } from '../calibration/session'
import type { ViewportContext } from '../coordinates/contracts'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { HeadReference } from '../geometry/relativeHead'
import type { LiveGazeController, LiveGazeSnapshot, LiveModels } from '../live/liveGaze'
import { createLiveAudit, featureDeviations, outOfBoundsReason, referenceAudit } from '../live/liveAudit'
import { REGRESSION_PROFILES } from '../regression/contracts'

function DebugContents({ session, viewport, models, features, snapshot, controller, reference, calibrationReference }: {
  session: CalibrationSession; viewport: ViewportContext; models: LiveModels; features: UnifiedFeatures; snapshot: LiveGazeSnapshot
  controller: LiveGazeController; reference: HeadReference | null; calibrationReference: HeadReference | null
}) {
  const [audit] = useState(() => createLiveAudit(session, viewport, models))
  const deviations = useMemo(() => audit.ranges ? featureDeviations(audit.ranges[sourceProfile(snapshot.profile)], features, sourceProfile(snapshot.profile), models) : null, [audit, features, snapshot.profile, models])
  const ref = referenceAudit(calibrationReference, reference, models[snapshot.profile]!.context.referenceId)
  const counters = controller.counters()
  const [message, setMessage] = useState('')
  const [numericOpen, setNumericOpen] = useState(false)
  const alive = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const number = (value: number | null) => value === null ? 'Unavailable' : Number.isFinite(value) ? value.toPrecision(5) : String(value)
  const copy = async () => {
    // Explicit summary allowlist: no per-feature numerical values/statistics/contributions or coordinates.
    const report = { schema: 'omnisign.gaze.live.debug.report.v1', profile: snapshot.profile, modelId: snapshot.modelId,
      phase: snapshot.phase, reason: snapshot.reason, outOfBoundsReason: outOfBoundsReason(snapshot.raw), counters,
      replay: { status: audit.status, reason: audit.reason, tolerance: audit.tolerance, sampleCount: audit.sampleCount, profiles: audit.replay },
      distribution: deviations ? { compatible: deviations.compatible, outsideRangeFeatures: deviations.outsideNames, excessiveStandardizedFeatures: deviations.excessiveNames,
        nearConstantFeatures: deviations.constantNames, nonfiniteCount: deviations.nonfiniteCount, unavailableCount: deviations.unavailableCount, largestContributionFeatures: deviations.dominating } : null,
      reference: ref, observation: features.metadata.identity ? { sessionId: features.metadata.identity.sessionId, revision: features.metadata.identity.revision,
        frameId: features.metadata.identity.frameId, ageMs: Math.max(0, performance.now() - features.metadata.identity.timestampMs) } : null,
      viewport: { id: viewport.id, revision: viewport.revision }, interpretation: 'Distribution flags are provisional diagnostics, not confidence or physical accuracy. Physical root cause unresolved.' }
    try { await navigator.clipboard.writeText(JSON.stringify(report, null, 2)); if (alive.current) setMessage('Diagnostic summary copied; no numerical feature vectors, coefficients or trajectories.') }
    catch { if (alive.current) setMessage('Clipboard unavailable.') }
  }
  return <section aria-label="Live prediction debugging">
      <p>Profile: {snapshot.profile} · OOB reason: <output aria-label="Debug out of bounds reason">{outOfBoundsReason(snapshot.raw)}</output></p>
      <p>Raw X,Y: {snapshot.raw ? `${number(snapshot.raw.x)}, ${number(snapshot.raw.y)}` : 'Unavailable'} · Display CSS: {snapshot.displayCss ? `${number(snapshot.displayCss.x)}, ${number(snapshot.displayCss.y)}` : 'Unavailable'}</p>
      <p>Calibration replay: <output aria-label="Calibration replay consistency">{audit.status}</output>; {audit.sampleCount} same-input rows/profile; tolerance {audit.tolerance} × max(1, |offline X|, |offline Y|). {audit.reason}</p>
      {audit.replay.map(result => <p key={result.profile}>{result.profile}: {result.compared} compared, {result.failures} failures, max absolute difference {result.maxAbsoluteDifference}; {result.reasons.join(', ')}</p>)}
      <table aria-label="Per-profile live counters"><thead><tr><th>Profile</th><th>Published</th><th>OOB</th><th>OOB rate</th><th>Rejected deliveries</th><th>Repeated deliveries</th></tr></thead>
        <tbody>{REGRESSION_PROFILES.map(profile => { const counts = counters.perProfile[profile]; return <tr key={profile}><th>{profile}</th><td>{counts.published}</td><td>{counts.outOfBounds}</td><td>{counts.outOfBoundsRate === null ? 'Not tested' : `${(counts.outOfBoundsRate * 100).toFixed(1)}%`}</td><td>{counts.rejected}</td><td>{counts.duplicates}</td></tr> })}</tbody>
      </table>
      <p>Active segment {counters.segment.id} ({counters.segment.profile}): {counters.segment.published} published / {counters.segment.outOfBounds} OOB. Refresh checks: {counters.refreshChecks}; these do not run regression or count as duplicate deliveries.</p>
      <p>Reference compatibility: <output aria-label="Debug reference compatibility">{ref.available ? String(ref.compatible) : 'Unavailable'}</output>; same object {String(ref.sameObject)}, same values {String(ref.sameValues)}. {ref.reason}</p>
      <p>Observation: {features.metadata.identity ? `${features.metadata.identity.sessionId}/${features.metadata.identity.revision}/${features.metadata.identity.frameId}` : 'Unavailable'}; age {number(snapshot.observationAgeMs)} ms.</p>
      <p>Distribution: schema/order {deviations?.compatible ? 'compatible' : 'unavailable/incompatible'}; outside range {deviations?.outsideNames.length ?? 0}; |z| &gt; 6 {deviations?.excessiveNames.length ?? 0}; nonfinite {deviations?.nonfiniteCount ?? 0}; unavailable {deviations?.unavailableCount ?? 0}.</p>
      <p>Largest absolute X/Y contribution magnitudes: {deviations?.dominating.join(', ') || 'Unavailable'}. This identifies algebraic terms, not causal gaze reliability.</p>
      <p>Ranges and |z| &gt; 6 are provisional comparison flags, not confidence. Near-constant model columns have effective z=0 and remain ignored exactly as fitted.</p>
      <details onToggle={event => setNumericOpen(event.currentTarget.open)}><summary>Temporary numerical feature comparison</summary>
        {numericOpen && <table aria-label="Calibration versus live numerical features"><thead><tr><th>Feature</th><th>Training mean</th><th>Min / max</th><th>Live</th><th>Effective z</th><th>X / Y contribution</th><th>Flags</th></tr></thead>
          <tbody>{deviations?.rows.map(row => <tr key={row.name}><th>{row.name}{row.name.endsWith('Deg') ? ' (degrees)' : ' (dimensionless)'}</th><td>{number(row.mean)}</td><td>{number(row.minimum)} / {number(row.maximum)}</td><td>{number(row.value)}</td><td>{number(row.z)}</td><td>{number(row.contributionX)} / {number(row.contributionY)}</td><td>{[row.constant && 'near-constant', row.outside && 'outside range', row.excessive && 'large z', row.nonfinite && 'nonfinite', row.unavailable && 'unavailable'].filter(Boolean).join(', ')}</td></tr>)}</tbody>
        </table>}
      </details>
      <button onClick={() => void copy()}>Copy Debug Report</button>{message && <p role="status">{message}</p>}
    </section>
}
export function LiveGazeDebug(props: Parameters<typeof DebugContents>[0]) {
  const [expanded, setExpanded] = useState(false)
  return <details className="live-gaze-debug" onToggle={event => setExpanded(event.currentTarget.open)}><summary>Developer prediction debugging</summary>
    {expanded && <DebugContents {...props} />}
  </details>
}
