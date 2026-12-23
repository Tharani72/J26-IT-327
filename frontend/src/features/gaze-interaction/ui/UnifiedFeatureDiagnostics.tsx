import { FEATURE_PROFILES, type FeatureProfile } from '../features/featureSchema'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
export function UnifiedFeatureDiagnostics({ features, fps }: { features: UnifiedFeatures; fps: number }) {
  return <section aria-label="Unified Feature Diagnostics">
    <h3>Unified Feature Diagnostics</h3>
    <p>Schema: {features.schema}. Available candidates: {features.availableFeatureCount} / {features.totalCandidateFeatureCount}.</p>
    <p>Eye geometry: {features.groups.eye.geometryValid ? 'valid' : 'unavailable'}; head-position features: {features.groups.headPosition.valid ? 'valid' : 'unavailable'}; head pose: {features.groups.headPose.valid ? 'valid' : 'unavailable'}.</p>
    <p>Same-frame consistency: {features.metadata.sameFrameConsistent ? 'consistent' : 'unavailable or incompatible'}. Reference: {features.metadata.reference.available ? features.metadata.reference.id : features.metadata.reference.reason}.</p>
    <p>Feature frame: {features.metadata.identity ? `${features.metadata.identity.sessionId}/${features.metadata.identity.revision}/${features.metadata.identity.frameId} at ${features.metadata.identity.timestampMs.toFixed(1)} ms` : 'Unavailable'}. Processing FPS: {fps.toFixed(1)}</p>
    <p>Provisional open-eye guard: {features.metadata.openEyeGuard ? 'passed' : 'not passed'}. Prediction eligibility is not defined; no model is trained.</p>
    <table><caption>Candidate feature profiles</caption><thead><tr><th>Profile</th><th>Features</th><th>Availability</th><th>Provisional suitability</th><th>Reasons</th></tr></thead><tbody>
      {(Object.keys(FEATURE_PROFILES) as FeatureProfile[]).map(name => {
        const profile = features.profiles[name]
        return <tr key={name}><th scope="row">{name}</th><td>{profile.dimension}</td><td>{profile.available ? 'Available' : 'Unavailable'}</td>
          <td>{profile.provisionalCalibrationSuitable ? 'open-eye guard passed; unvalidated' : 'not provisionally suitable'}</td><td>{[...profile.reasons, ...(!features.metadata.openEyeGuard ? ['provisional-open-eye-guard-not-passed'] : [])].join('; ') || 'none'}</td></tr>
      })}
    </tbody></table>
    <details><summary>Detailed candidate values and group reasons</summary>
      <p>{Object.entries(features.groups).map(([name, group]) => `${name}: ${group.reason ?? 'valid'}`).join(' · ')}</p>
      <table><thead><tr><th>Index</th><th>Feature</th><th>Value</th></tr></thead><tbody>{features.order.map((name, i) => <tr key={name}>
        <th scope="row">{i + 1}</th><td>{name}</td><td>{features.candidateValues[i]?.toFixed(5) ?? 'Unavailable'}</td></tr>)}</tbody></table>
      <p>Missing values remain null in diagnostics. A model input vector is available only when every required group passes synchronization and validity checks.</p>
    </details>
  </section>
}
