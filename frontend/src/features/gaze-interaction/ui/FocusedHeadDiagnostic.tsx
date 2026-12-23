import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import type { CaptureContext, FaceObservation } from '../contracts'
import type { FrameFeatures } from '../features/unifiedFeatures'
import { HeadMovementDiagnostic, DIAGNOSTIC_METHOD, DIAGNOSTIC_PHASE_TIMEOUT_MS } from '../diagnostics/headMovementDiagnostic'
import { UNVERIFIED_DIRECTIONS, type PoseDirections } from '../calibration/continuousHead'
import { HEAD_DIAGNOSTIC_SI as T } from '../localisation/headDiagnosticSi'
import { HeadAlignmentGuide } from './HeadAlignmentGuide'
import { SceneVisual } from './SceneVisual'
import { movementGuidance } from '../adventure/headAlignment'
import { researchResults } from '../research/results'
import { ReportStorageStatus } from './TeacherReports'
import './focusedHeadDiagnostic.css'

export function FocusedHeadDiagnostic({ observation, context, parts, running, cameraVideoRef, clockMs, onClose }: {
  observation: FaceObservation | null; context: CaptureContext | null; parts: FrameFeatures; running: boolean
  cameraVideoRef?: RefObject<HTMLVideoElement | null>; clockMs: number; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null), alive = useRef(false), run = useRef<HeadMovementDiagnostic | null>(null)
  const [directions, setDirections] = useState<PoseDirections>({ ...UNVERIFIED_DIRECTIONS })
  const [playing, setPlaying] = useState(false), [message, setMessage] = useState(''), [, refresh] = useState(0)
  const savedRevision = useRef(-1)
  const archive = useSyncExternalStore(researchResults.subscribe, researchResults.snapshot)
  const history = archive.filter(row => row.method === DIAGNOSTIC_METHOD).slice(-10).reverse()
  const persist = (controller: HeadMovementDiagnostic) => {
    if (controller.revision === savedRevision.current) return
    researchResults.checkpoint(controller.id, DIAGNOSTIC_METHOD, 'head-movement-diagnostic', 'diagnosis', controller.summary())
    savedRevision.current = controller.revision
  }
  useEffect(() => {
    alive.current = true; dialog.current?.showModal()
    return () => {
      alive.current = false
      // StrictMode's setup/cleanup probe must not cancel or archive a phantom run.
      queueMicrotask(() => { if (!alive.current && run.current) { run.current.finish('cancelled', 'diagnostic-panel-closed', performance.now()); persist(run.current) } })
    }
  }, [])
  useEffect(() => {
    const controller = run.current
    if (!controller) return
    const video = cameraVideoRef?.current
    controller.observe({ observation, context, parts, running, previewPlaying: playing, now: Math.max(clockMs, performance.now()),
      nativeWidth: video?.videoWidth || undefined, nativeHeight: video?.videoHeight || undefined })
    persist(controller); refresh(n => n + 1)
  }, [observation, context, parts, running, playing, clockMs])
  useEffect(() => {
    const pauseHidden = () => { if (document.hidden && run.current) { run.current.pause(performance.now()); persist(run.current); refresh(n => n + 1) } }
    const pageLeaving = () => { if (run.current) { run.current.finish('failed', 'page-navigation-or-reload', performance.now()); persist(run.current) } }
    document.addEventListener('visibilitychange', pauseHidden)
    window.addEventListener('pagehide', pageLeaving)
    return () => { document.removeEventListener('visibilitychange', pauseHidden); window.removeEventListener('pagehide', pageLeaving) }
  }, [])
  const start = () => {
    const controller = new HeadMovementDiagnostic(directions); controller.start(performance.now()); run.current = controller
    researchResults.record(controller.id, DIAGNOSTIC_METHOD, 'head-movement-diagnostic', 'diagnosis', controller.summary())
    savedRevision.current = controller.revision; refresh(n => n + 1)
  }
  const controller = run.current, live = controller?.live
  const requested = controller?.step.startsWith('yaw-') ? controller.step : 'neutral'
  const feedback = live ? movementGuidance(requested, live.readiness, live.poseRecognition, !live.confirmationRequired || live.confirmed, false) : null
  useEffect(() => { if (dialog.current) dialog.current.scrollTop = 0 }, [controller?.step])
  const active = !!controller && ['running', 'paused'].includes(controller.status)
  const close = () => { if (controller) { controller.finish('cancelled', 'diagnostic-panel-closed', performance.now()); persist(controller) } onClose() }
  const action = (fn: (value: HeadMovementDiagnostic) => void) => { if (controller) { fn(controller); persist(controller); refresh(n => n + 1) } }
  const format = (values: readonly number[] | null | undefined) => values ? values.map(n => n.toFixed(2)).join(' / ') : 'Unavailable'
  return <dialog ref={dialog} className="focused-head-diagnostic" aria-label="Focused Head Movement Diagnosis" data-head-diagnostic-step={controller?.step ?? 'idle'} data-head-diagnostic-status={controller?.status ?? 'idle'} onCancel={event => { event.preventDefault(); close() }}>
    <header><h2>{T.title}</h2><button onClick={close}>{T.close}</button></header>
    <p>Researcher-only, independent of butterfly calibration. No gaze samples, fitting, new camera stream or inference loop. Completed blocks use existing Full-profile validity; pose-only and SO(3) results are diagnostic comparisons only.</p>
    <ReportStorageStatus/>
    <details><summary>Saved Head Movement Diagnostic Summaries</summary>
      {!history.length && <p>No saved head movement diagnostics.</p>}
      {history.map(row => <article key={row.sessionId}><h3>{row.sessionId}</h3><p>{row.updatedAt}; {row.completionStatus}. Historical diagnostic only; no model or reference is restored.</p>
        <pre>{JSON.stringify(row.reports.filter(report => report.kind === 'head-movement-diagnostic').map(report => report.data), null, 2)}</pre>
        <button onClick={() => { void navigator.clipboard.writeText(researchResults.export(row.sessionId)).then(() => setMessage('Saved summary copied.'), () => setMessage('Clipboard failed. Use Research Results JSON export.')) }}>Copy saved diagnostic summary</button>
      </article>)}
    </details>
    {!controller ? <>
      <p>Six short stages, bounded to 90 seconds active plus optional rest. Each stage has a 15-second active diagnostic deadline; blocked stages are inconclusive, never a calibration success. Observe the participant's anatomical left/right before confirming.</p>
      <fieldset><legend>Diagnostic direction settings only — match the calibration settings under investigation</legend>
        <label><input type="checkbox" checked={directions.verified} onChange={e => setDirections({ ...directions, verified: e.target.checked })}/> I have independently verified these anatomical pose signs</label>
        <label>Yaw sign for anatomical left <select value={directions.yawLeft} onChange={e => setDirections({ ...directions, yawLeft: Number(e.target.value) as 1 | -1 })}><option value="1">+1</option><option value="-1">−1</option></select></label>
        <p>Default is unverified: each turn needs an observed-action confirmation. These settings do not change production calibration.</p>
      </fieldset>
      <button disabled={!running} onClick={start}>{T.start}</button>{!running && <p role="status">Start the existing camera and wait for tracking, then retry.</p>}
    </> : <>
      <p role="status">Diagnostic status: <strong>{controller.status}</strong>. Step {controller.index + 1}/6. {controller.step}</p>
      {active ? <>
        <h3 lang="si">{T.steps[controller.step]}</h3>
        <div className="diagnostic-actions">
          {live?.confirmationRequired && <button disabled={controller.status !== 'running' || !live.poseRecognition.achieved || !live.fullEligible} onClick={() => action(c => c.confirmAction(performance.now()))}>{controller.step === 'yaw-left' ? T.left : T.right}</button>}
          <button onClick={() => action(c => c.status === 'paused' ? c.resume(performance.now()) : c.pause(performance.now()))}>{controller.status === 'paused' ? T.resume : T.pause}</button>
          <button disabled={controller.status !== 'running'} onClick={() => action(c => c.skip(performance.now()))}>Finish blocked stage as Inconclusive</button>
        </div>
        <div className="diagnostic-guidance">
          <SceneVisual kind="avatar" condition={feedback?.correction ?? requested} mirrored hold={feedback?.holdAvatar}/>
          <HeadAlignmentGuide pose={parts.pose.valid?[parts.pose.angles.yawDeg,parts.pose.angles.pitchDeg,parts.pose.angles.rollDeg]:null} observation={observation} cameraVideoRef={cameraVideoRef} measurement={parts.headMeasurement} reference={controller.headReference}
            condition={controller.step.startsWith('yaw-') ? controller.step : 'neutral'} correction={feedback?.correction ?? requested} movementReadiness={live?.poseRecognition} initial={controller.index < 2}
            readiness={live?.readiness ?? { achieved: false, status: 'tracking-unavailable', reason: 'waiting-for-observations', progress: 0 }}
            stable={(live?.stableProgress.spanMs ?? 0) >= 500 && (live?.stableProgress.count ?? 0) >= 5} verified={!live?.confirmationRequired || !!live.confirmed}
            directions={controller.directions} neutralPose={controller.neutralAngles} onPreviewPlaying={setPlaying}/>
        </div>
        {live && <p role="status" data-movement-blocker="true">Movement: {live.poseRecognition.reason}; Full eligibility: {String(live.fullEligible)}; confirmation required: {String(live.confirmationRequired)}; confirmed: {String(live.confirmed)}. Euler / multi-frame / SO(3): {String(live.poseRecognition.achieved)} / {String(live.multiRecognition.achieved)} / {String(live.matrixRecognition.achieved)}. Accepted yaw magnitude: 5 to 20 degrees; current relative yaw: {live.eulerDelta?.[0].toFixed(2) ?? 'Unavailable'}. Feedback: {feedback?.action}.</p>}
        {live?.poseRecognition.achieved && !live.fullEligible && <p role="alert" className="diagnostic-conflict">Valid pose movement recognized; Full-profile eligibility is invalid. This is not a pose-rotation detection failure. No gaze sample is permitted.</p>}
        {live && <section aria-label="Correlated head movement diagnostics">
          <dl className="diagnostic-facts">
            <div><dt>Phase / requested movement</dt><dd>{live.phase} / {live.condition}</dd></div>
            <div><dt>Neutral / current Euler ° (yaw / pitch / roll)</dt><dd>{format(live.neutralOrientation)} → {format(live.currentOrientation)}</dd></div>
            <div><dt>Relative Euler differences °</dt><dd>{format(live.eulerDelta)}</dd></div>
            <div><dt>Multi-frame neutral / multi-relative Euler °</dt><dd>{format(live.multiFrameNeutralOrientation)} / {format(live.multiEulerDelta)}</dd></div>
            <div><dt>Relative SO(3) Euler ° — comparison only</dt><dd>{format(live.relativeMatrixAngles)}; {live.matrixReason ?? 'valid'}</dd></div>
            <div><dt>Direction signs / facilitator observation</dt><dd>{JSON.stringify(live.directions)}; required: {String(live.confirmationRequired)}; confirmed: {String(live.confirmed)}</dd></div>
            <div><dt>Pose geometry / head-position geometry</dt><dd>{String(live.poseValid)} ({live.poseReason ?? 'valid'}) / {String(live.geometryValid)} ({live.geometryReason ?? 'valid'})</dd></div>
            <div><dt>Eye / head position / pose feature validity</dt><dd>{Object.entries(live.quality.groups).map(([key, group]) => <p key={key}>{key}: {String(group.valid)}; {group.reason ?? 'valid'}; synchronized: {String(group.synchronized)}</p>)}</dd></div>
            <div><dt>Required landmark validity</dt><dd>{Object.entries(live.anchors).map(([index, status]) => <span key={index} data-anchor={index}>{index}: {status}; </span>)}</dd></div>
            <div><dt>Frame / age / freshness</dt><dd>{JSON.stringify(live.frame)}; age: {live.ageMs?.toFixed(1) ?? 'Unavailable'} ms; fresh: {String(live.fresh)}</dd></div>
            <div><dt>Context / reference / native dimensions compatible</dt><dd>{String(live.compatible)} / {String(live.referenceCompatible)} / {String(live.nativeMatches)}</dd></div>
            <div><dt>Stable supporting frames / span</dt><dd>{live.stableProgress.count}/5; {live.stableProgress.spanMs.toFixed(1)}/500 ms; acquisition: {live.acquisition.reason}, {live.acquisition.sampleCount} observations / {live.acquisition.spanMs.toFixed(1)} ms</dd></div>
            <div><dt>Preview playing</dt><dd>{String(live.previewPlaying)}</dd></div>
            <div><dt>Exact numerical blockers</dt><dd data-numerical-blockers>{live.numericalReasons.join('; ') || 'None'}</dd></div>
            <div><dt>Exact presentation blockers</dt><dd data-presentation-blockers>{live.presentationReasons.join('; ') || 'None'}</dd></div>
          </dl>
          <p>Facilitator observation records the physical action. It never overrides Full-profile eligibility or attests global pose signs.</p>
        </section>}
      </> : <><h3 lang="si">{T.done}</h3><p>The summary is saved automatically. Completed sequence does not establish physical accuracy or successful compensation.</p><button disabled={!running} onClick={start}>Start another independent diagnostic</button></>}
      <details open={!active}><summary>Summary-only diagnostic result</summary><pre>{JSON.stringify(controller.summary(), null, 2)}</pre></details>
      {!active && live && <details><summary>Last correlated snapshot — temporary memory only, excluded from saved reports</summary><pre>{JSON.stringify(live, null, 2)}</pre></details>}
      <button onClick={() => { void navigator.clipboard.writeText(researchResults.export(controller.id)).then(() => setMessage('Summary-only report copied.'), () => setMessage('Clipboard failed. Use Research Results JSON export.')) }}>Copy Head Movement Diagnostic Report</button>
      <p role="status">{message}</p>
    </>}
    <p>Deadline: {DIAGNOSTIC_PHASE_TIMEOUT_MS / 1000}s active per stage. Pause excludes rest time. No filtering is applied; observed neutral variation includes real motion. Await physical evidence before changing production gates.</p>
  </dialog>
}
