import { useEffect, useState } from 'react'
import type { TrackingState } from '../contracts'
import { extractHeadPose } from '../geometry/headPose'
import { HeadPoseHistory } from '../geometry/headPoseHistory'
import { HEAD_POSE_ORDER } from '../geometry/headPoseSchema'

type Pose = ReturnType<typeof extractHeadPose>
export function HeadPoseDiagnostics({ state, pose, now, plotsVisible = true }: { state: TrackingState; pose?: Pose; now?: number; plotsVisible?: boolean }) {
  return pose ? <SharedPoseDiagnostics plotsVisible={plotsVisible} state={state} pose={pose} now={now ?? performance.now()} /> : <StandalonePoseDiagnostics plotsVisible={plotsVisible} state={state} />
}
function SharedPoseDiagnostics({ state, pose, now, plotsVisible }: { state: TrackingState; pose: Pose; now: number; plotsVisible: boolean }) {
  const [history] = useState(() => new HeadPoseHistory())
  const [, redraw] = useState(0)
  useEffect(() => { history.push(pose, now); if (plotsVisible) redraw(n => n + 1) }, [history, pose, now, plotsVisible])
  return <PoseView plotsVisible={plotsVisible} state={state} pose={pose} history={history} now={now} />
}
function StandalonePoseDiagnostics({ state, plotsVisible }: { state: TrackingState; plotsVisible: boolean }) {
  const [history] = useState(() => new HeadPoseHistory())
  const [, redraw] = useState(0)
  useEffect(() => {
    const tick = () => {
      const observation = state.phase === 'tracking' && state.face === 'present' ? state.observation : null
      history.push(extractHeadPose(observation, observation?.context ?? null, performance.now()), performance.now())
      if (plotsVisible) redraw(n => n + 1)
    }
    tick(); const timer = window.setInterval(tick, 100)
    return () => window.clearInterval(timer)
  }, [state, history, plotsVisible])
  const observation = state.phase === 'tracking' && state.face === 'present' ? state.observation : null
  const pose = extractHeadPose(observation, observation?.context ?? null, performance.now())
  return <PoseView plotsVisible={plotsVisible} state={state} pose={pose} history={history} now={performance.now()} />
}
function PoseView({ state, pose, history, now, plotsVisible }: { state: TrackingState; pose: Pose; history: HeadPoseHistory; now: number; plotsVisible: boolean }) {
  const rotation = pose.rotation
  return <section aria-label="Head Pose Diagnostics">
    <h3>Head Pose Diagnostics</h3>
    <p>Schema: {pose.schema}. Absolute canonical-to-runtime orientation, not relative to the head-position reference.</p>
    <p>Pose validity: {pose.valid ? 'valid' : 'unavailable'}; rotation valid: {pose.rotationValid ? 'yes' : 'no'}; Euler singularity: {pose.singular ? 'yes' : 'no'}; reason: {pose.reason ?? 'none'}</p>
    <p>Pose frame: {pose.frame ? `${pose.frame.sessionId}/${pose.frame.revision}/${pose.frame.frameId} at ${pose.frame.timestampMs.toFixed(1)} ms` : 'Unavailable'}</p>
    <p>Existing MediaPipe processing FPS: {state.fps.toFixed(1)}</p>
    <table><caption>Estimated native head rotation</caption><thead><tr><th>Angle</th><th>Degrees</th><th>Signed indicator</th></tr></thead>
      <tbody>{HEAD_POSE_ORDER.map(name => <tr key={name}><th scope="row">{name}</th>
        <td>{pose.valid ? pose.angles[name].toFixed(2) : 'Unavailable'}</td>
        <td>{pose.valid ? <meter aria-label={`${name} native degrees`} min={name === 'yawDeg' ? -90 : -180} max={name === 'yawDeg' ? 90 : 180} value={pose.angles[name]} /> : 'Unavailable'}</td></tr>)}</tbody></table>
    <p>Native right-handed axes: +X image-right, +Y up, +Z toward the virtual camera. Positive yaw turns canonical +Z toward image-right; positive pitch tips it down; positive roll is counterclockwise in the unmirrored image. Mirrored preview does not change values.</p>
    {plotsVisible && rotation && <svg viewBox="0 0 140 100" role="img" aria-label="Projected native orientation axes" style={{ maxWidth: 220 }}>
      {['X', 'Y', 'Z'].map((axis, i) => {
        const x = 70 + 35 * rotation[i], y = 55 - 35 * rotation[i + 3]
        return <g key={axis}><line x1="70" y1="55" x2={x} y2={y} stroke={['#b51b2d', '#187044', '#1764aa'][i]} strokeWidth="3" /><text x={x + 3} y={y - 3}>{axis}</text></g>
      })}
    </svg>}
    {plotsVisible && <div className="head-validation-graphs">
      {HEAD_POSE_ORDER.map((name, feature) => {
        const bound = name === 'yawDeg' ? 90 : 180, segments: string[][] = [[]]
        for (const point of history.points) {
          if (!point.values) { if (segments[segments.length - 1].length) segments.push([]); continue }
          const x = 300 * (1 - (now - point.timestamp) / 10000), y = 35 - point.values[feature] / bound * 35
          segments[segments.length - 1].push(`${x.toFixed(1)},${y.toFixed(1)}`)
        }
        return <figure key={name}><figcaption>{name} recent history (±{bound}°)</figcaption>
          <svg viewBox="0 0 300 70" role="img" aria-label={`${name} recent angle history`}><line x1="0" x2="300" y1="35" y2="35" stroke="#8b9ca5" />
            {segments.filter(segment => segment.length > 1).map((segment, i) => <polyline key={i} points={segment.join(' ')} fill="none" stroke="#1764aa" strokeWidth="2" />)}
          </svg></figure>
      })}
    </div>}
    <p>Histories are bounded to 10 seconds / 150 points, with gaps for invalid or singular observations and angle-branch wraps. No smoothing, neutral recentering, distance interpretation, gaze prediction or compensation is applied.</p>
  </section>
}
