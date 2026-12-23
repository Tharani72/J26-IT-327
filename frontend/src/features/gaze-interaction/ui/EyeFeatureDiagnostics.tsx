import { useEffect, useState } from 'react'
import type { TrackingState } from '../contracts'
import { extractEyeFeatures } from '../geometry/extractEyeFeatures'
import { EYE_FEATURE_NAMES } from '../geometry/featureSchema'
type EyeResult = ReturnType<typeof extractEyeFeatures>
export function EyeFeatureDiagnostics({ state, result }: { state: TrackingState; result?: EyeResult }) {
  return result ? <EyeFeatureView state={state} result={result} /> : <StandaloneEyeFeatureDiagnostics state={state} />
}
function StandaloneEyeFeatureDiagnostics({ state }: { state: TrackingState }) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(timer)
  }, [])
  const current = state.phase === 'tracking' && state.face === 'present' ? state.observation : null
  const result = extractEyeFeatures(current, current?.context ?? null, Math.max(now, performance.now()))
  return <EyeFeatureView state={state} result={result} />
}
function EyeFeatureView({ state, result }: { state: TrackingState; result: EyeResult }) {
  return <section aria-label="Eye feature diagnostics">
    <h3>Eye feature diagnostics</h3>
    <p>Schema: {result.schema}. Native image coordinates; preview mirroring does not affect values.</p>
    <p>Current feature frame: {result.frame ? `${result.frame.sessionId}/${result.frame.revision}/${result.frame.frameId} at ${result.frame.timestampMs.toFixed(1)} ms` : 'Unavailable'}</p>
    {!result.available && <p>Features unavailable: {result.reason} (tracking: {state.face})</p>}
    <table><caption>Calculated eye features</caption><thead><tr><th>Feature</th><th>Anatomical left</th><th>Anatomical right</th></tr></thead>
      <tbody>{EYE_FEATURE_NAMES.map(name => <tr key={name}><th scope="row">{name}</th>
        {(['left', 'right'] as const).map(side => { const eye = result[side]; return <td key={side}>{eye?.valid ? eye.features[name].toFixed(5) : 'Unavailable'}</td> })}
      </tr>)}</tbody></table>
    {(['left', 'right'] as const).map(side => { const eye = result[side]; return <p key={side}>{side} geometry: {eye?.valid ? 'valid' : 'invalid/unavailable'}; reason: {eye?.reason ?? result.reason ?? 'none'}; open-eye guard: {eye?.eyeOpenForFeatures ? 'passed' : 'not passed'}</p> })}
    <p>Models A/B/C/D are implemented. Predictions require fitted, compatible models and eligible fresh features. Open-eye guard is provisional.</p>
  </section>
}
