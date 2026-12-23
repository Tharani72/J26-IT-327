import { BlinkTest } from './BlinkTest'
import { APP_SI as T } from '../localisation/appSi'
import { useEffect, useRef, useState } from 'react'
import { useFaceTracking } from '../hooks/useFaceTracking'
import { LandmarkOverlay } from './LandmarkOverlay'
import { TrackingStatus } from './TrackingStatus'
import { HeadValidationRun } from '../validation/headMovementValidation'
import { FeatureDiagnostics } from './FeatureDiagnostics'
import { CoordinateLab } from './CoordinateLab'
import './trackingLab.css'
import { HeadLandmarkDebug } from './HeadLandmarkDebug'

export function TrackingLab({ presentation = 'researcher-all', launchRequest = 0, onCameraChange, onCalibrationChange }: { onCameraChange?: (on: boolean) => void; onCalibrationChange?: (open: boolean) => void; presentation?: 'hidden' | 'teacher-camera' | 'teacher-calibration' | 'researcher' | 'researcher-all'; launchRequest?: number }) {
  const { state, videoRef, start, startSavedCamera, stop, devices, deviceError, selectedDeviceId, selectCamera, refreshDevices, configureBlinkComparison } = useFaceTracking()
  useEffect(() => { onCameraChange?.(state.camera === 'on') }, [state.camera, onCameraChange])
  const [blinkComparison,setBlinkComparison]=useState(false)
  const [tab, setTab] = useState('camera')
  const researcher = presentation.startsWith('researcher'), all = presentation === 'researcher-all'
  const cameraVisible = presentation === 'teacher-camera' || researcher && (all || (tab === 'camera'||tab==='blink'))
  const diagnostics = researcher ? all ? 'all' : tab : 'none'
  const [mirrored, setMirrored] = useState(true)
  const [aspectRatio, setAspectRatio] = useState('4 / 3')
  const [validationRun] = useState(() => new HeadValidationRun())
  const [showValidation, setShowValidation] = useState(false)
  const [showCoordinates, setShowCoordinates] = useState(false)
  const [showLandmarkDebug, setShowLandmarkDebug] = useState(false)
  const previewRef = useRef<HTMLDivElement>(null)
  const busy = !['idle', 'error'].includes(state.phase)
  const selectedMissing = !!selectedDeviceId && !devices.some(device => device.deviceId === selectedDeviceId)
  return <section hidden={presentation === 'hidden'} className={`gaze-lab ${presentation === 'teacher-camera' ? 'teacher-camera' : ''}`} aria-labelledby="gaze-lab-title">
    <h2 id="gaze-lab-title">{researcher ? 'OmniSign SL - Custom Gaze Tracking Lab' : presentation === 'teacher-camera' ? T.camera : T.calibration}</h2>
    {researcher && <><nav className="research-tabs" aria-label="Research diagnostics">{['camera', 'eye', 'head', 'unified', 'calibration', 'blink'].map(id => <button key={id} aria-pressed={!all && tab === id} onClick={() => { setTab(id); if (all) location.hash = 'researcher' }}>{id}</button>)}<a href="#researcher/all">All diagnostics</a></nav><p>Facilitator shortcut: Alt+R in Smart Calibration. Research navigation is not an access-control boundary.</p></>}
    {!researcher && <><div className="teacher-camera-status" role="status"><span>{state.camera === 'on' ? T.cameraOn : busy ? T.cameraWaiting : T.cameraOff}</span><span>{state.face === 'present' ? T.trackingOn : state.camera === 'on' ? T.trackingWaiting : T.trackingStopped}</span></div><p>{T.privacy}</p>{state.error && <p role="alert">{T.cameraError}</p>}</>}
    <div hidden={!cameraVisible}>
    <p hidden={!researcher}>Adult developer testing only. Frames stay in this browser; no image recording or upload. Fitted calibration parameters are now saved locally for explicitly requested reuse; delete them in Saved Calibration.</p>
    <p hidden={!researcher}>Landmarks alone are observations. Calibration and model outputs are developer estimates, not validated gaze accuracy.</p>
    <div className="gaze-controls">
      <label>{researcher ? 'Camera device' : T.cameraDevice} <select value={selectedDeviceId} onChange={event => selectCamera(event.target.value)}>
        <option value="">{researcher ? 'Browser default camera' : T.cameraDefault}</option>
        {selectedMissing && <option value={selectedDeviceId} disabled>{researcher ? 'Selected camera unavailable' : T.cameraMissing}</option>}
        {devices.map((device, index) => <option key={device.deviceId || `anonymous-${index}`} value={device.deviceId || `anonymous-${index}`} disabled={!device.deviceId}>{!researcher && /^Camera \d|permission/i.test(device.label) ? `${T.cameraAnonymous} ${index + 1}` : device.label}</option>)}
      </select></label>
      <button onClick={refreshDevices}>{researcher ? 'Refresh cameras' : T.cameraRefresh}</button>
      <button onClick={start} disabled={busy || selectedMissing}>{researcher ? 'Start Camera' : T.cameraStart}</button>
      <button onClick={stop} disabled={!busy}>{researcher ? 'Stop Camera' : T.cameraStop}</button>
      <label hidden={!researcher}><input type="checkbox" checked={mirrored} onChange={e => setMirrored(e.target.checked)} /> Mirror preview only</label>
    </div>
    <p>{researcher ? 'Names may appear only after you allow camera access. Changing the selection while active releases the old camera before starting the new one.' : T.cameraNames}</p>
    <label hidden={!researcher}><input type="checkbox" checked={showLandmarkDebug} onChange={event => setShowLandmarkDebug(event.target.checked)} /> Show Head Landmark Debug (no calibration)</label>
    {deviceError && <p role="status">{researcher ? `Camera discovery: ${deviceError}` : T.cameraError}</p>}
    {selectedMissing && <p role="status">{researcher ? 'The selected camera is unavailable. Refresh cameras or choose another device.' : T.cameraMissing}</p>}
    <div ref={previewRef} className={`gaze-preview${mirrored ? ' gaze-mirrored' : ''}`}
      style={{ aspectRatio }}>
      <video ref={videoRef} muted playsInline aria-label={researcher ? 'Live camera preview' : T.cameraPreview}
        onResize={event => {
          const video = event.currentTarget
          if (video.videoWidth > 0 && video.videoHeight > 0) setAspectRatio(`${video.videoWidth} / ${video.videoHeight}`)
        }} />
      {!showLandmarkDebug && <LandmarkOverlay observation={state.observation} />}
    </div>
    <p hidden={!researcher}>{showLandmarkDebug ? 'Head debug: 152 yellow, other required anchors cyan. Off-image points are shown in the expanded native map.' : 'Face points: mint · Eye contours: yellow · Iris contours: pink.'}</p>
    {showLandmarkDebug && researcher && <HeadLandmarkDebug state={state} mirrored={mirrored} previewRef={previewRef} videoRef={videoRef} />}
    <div hidden={!researcher}><TrackingStatus state={state} /></div>
    </div>
    <div hidden={!researcher || !all && tab !== 'head'}>
    <button onClick={() => setShowCoordinates(true)}>Open Developer Coordinate Lab</button>
    {showCoordinates && <CoordinateLab onClose={() => setShowCoordinates(false)} />}
    <label><input type="checkbox" checked={showValidation} onChange={event => {
      setShowValidation(event.target.checked); if (!event.target.checked) validationRun.clear()
    }} /> Show developer Head Movement Validation Panel</label>
    </div>
    {researcher&&(all||tab==='blink')&&<><label><input type="checkbox" checked={blinkComparison} disabled={busy} onChange={e=>{if(configureBlinkComparison(e.target.checked))setBlinkComparison(e.target.checked)}}/> Include MediaPipe blink blendshape comparison on next camera start (Researcher only)</label><p>Enable before Start Camera. If already running, use the existing Stop Camera, enable comparison, then Start Camera. This restarts the same owner; no second stream or inference loop. Normal camera startup leaves this optional output disabled.</p><BlinkTest state={state}/></>}
    <FeatureDiagnostics requestSavedCamera={startSavedCamera} requestCamera={start} onCalibrationChange={onCalibrationChange} launchRequest={launchRequest} researcher={researcher} calibrationVisible={presentation === 'teacher-calibration' || researcher && (all || tab === 'calibration')} diagnostics={diagnostics} cameraVideoRef={videoRef} mirrored={mirrored} state={state} validationRun={showValidation ? validationRun : undefined} />
    <p hidden={!researcher}>Processing is capped at one face. This does not establish that only one person is present.</p>
    {researcher && state.phase === 'stopping' && <p>Stopped. Waiting for the pending browser permission or initialization operation to settle before restart.</p>}
  </section>
}
