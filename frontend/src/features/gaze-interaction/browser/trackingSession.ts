import { runtimeMonitor } from '../live/runtimeMonitor'
import { initialState, isFresh, validateObservation, type CameraDevice, type CaptureContext, type TrackingState } from '../contracts'
import { CameraSession, cameraError } from './cameraSession'
import { createLandmarker, type Landmarker } from './faceLandmarkerAdapter'
import { scheduleFrames } from './frameScheduler'

let sessionSequence = 0
export class TrackingSession {
  private camera: CameraSession
  private task: Landmarker | null = null
  private cancelFrames: (() => void) | null = null
  private detachTrackEvents: (() => void) | null = null
  private generation = 0
  private pending = false
  private disposed = false
  private context: CaptureContext | null = null
  private lastFrameAt: number | null = null
  private state = initialState()
  private initialization: Promise<void> | null = null
  private wanted = false
  private blinkComparison = false
  configureBlinkComparison(enabled:boolean){if(this.pending||!['idle','error'].includes(this.state.phase))return false;this.blinkComparison=enabled;return true}
  constructor(private video: HTMLVideoElement, private notify: (state: TrackingState) => void,
    private model = createLandmarker, camera = new CameraSession(),
    private scheduler = scheduleFrames, private clock = () => performance.now()) { this.camera = camera }
  private publish(next: Partial<TrackingState>) {
    this.state = { ...this.state, ...next }
    if (!this.disposed) this.notify(this.state)
  }
  start(deviceId?: string): Promise<void> {
    if (this.disposed || this.pending || this.state.phase === 'tracking') return Promise.resolve()
    this.wanted = true
    const operation = this.initialize(deviceId)
    this.initialization = operation
    return operation.finally(() => { if (this.initialization === operation) this.initialization = null })
  }
  /** Decide from the owner, not React state retained across a development effect restart. */
  async requestDevice(deviceId: string): Promise<void> {
    if(this.disposed)return
    if(this.pending){const generation=this.generation;await this.initialization;if(this.disposed||generation!==this.generation||!this.wanted)return}
    if(this.state.phase==='tracking'){if(this.state.cameraDetails?.deviceId!==deviceId)await this.switchCamera(deviceId)}
    else await this.start(deviceId)
  }
  async switchCamera(deviceId?: string) {
    if (this.disposed || !this.wanted) return
    if (!this.stop()) return
    this.wanted = true
    const generation = this.generation
    await this.initialization
    if (!this.disposed && this.wanted && generation === this.generation) await this.start(deviceId)
  }
  checkCameraDevices(devices: readonly CameraDevice[]) {
    const activeId = this.state.cameraDetails?.deviceId
    if (activeId && !devices.some(device => device.deviceId === activeId)) {
      this.fail(new Error('The active camera was disconnected or is no longer available. Select a camera and press Start Camera.'))
    }
  }
  private updateCameraDetails(stream: MediaStream) {
    const track = stream.getVideoTracks()[0]
    if (!track) return
    const settings = track.getSettings?.() ?? {}
    const positive = (n: number | undefined) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null
    const details = { name: track.label || 'Camera name unavailable', deviceId: settings.deviceId || '',
      width: positive(settings.width), height: positive(settings.height), frameRate: positive(settings.frameRate) }
    if (JSON.stringify(details) !== JSON.stringify(this.state.cameraDetails)) this.publish({ cameraDetails: details })
  }
  private async initialize(deviceId?: string) {
    const generation = ++this.generation
    const current = () => !this.disposed && generation === this.generation
    this.pending = true
    this.publish({ ...initialState(), phase: 'requesting-camera', camera: 'requesting' })
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost and a supported browser.')
      const stream = await this.camera.start(deviceId)
      if (!stream || !current()) return
      this.updateCameraDetails(stream)
      const ended = () => this.fail(new Error('Camera disconnected or permission was revoked. Restart the camera to continue.'))
      const muted = () => this.publish({ face: 'stale', observation: null, fps: 0 })
      stream.getVideoTracks().forEach(track => { track.addEventListener('ended', ended); track.addEventListener('mute', muted) })
      this.detachTrackEvents = () => stream.getVideoTracks().forEach(track => { track.removeEventListener('ended', ended); track.removeEventListener('mute', muted) })
      this.video.srcObject = stream
      this.publish({ camera: 'on', phase: 'loading-model' })
      // Play can remain pending; stop detaches the video and invalidates this generation.
      await this.video.play()
      if (!current()) return
      const task = await this.model({outputFaceBlendshapes:this.blinkComparison})
      if (!current()) { task.close(); return }
      this.task = task
      const sessionId = ++sessionSequence
      let frameId = 0
      let revision = 0
      let count = 0
      let windowStart = this.clock()
      this.lastFrameAt = windowStart
      this.publish({ phase: 'tracking', captureSessionId: sessionId })
      this.cancelFrames = this.scheduler(this.video, timestamp => {
        if (!current()) return
        this.updateCameraDetails(stream)
        if (stream.getVideoTracks().some(track => track.muted || track.readyState !== 'live')) {
          this.publish({ observation: null, face: 'stale', fps: 0 })
          return
        }
        const width = this.video.videoWidth, height = this.video.videoHeight
        const previous = this.context
        if (previous && (previous.width !== width || previous.height !== height
          || previous.viewportWidth !== window.innerWidth || previous.viewportHeight !== window.innerHeight)) revision++
        const context: CaptureContext = { sessionId, revision, width, height,
          viewportWidth: window.innerWidth, viewportHeight: window.innerHeight, mirroredInference: false,
          landmarkModel: task.modelId ?? 'unspecified' }
        this.context = context
        runtimeMonitor.beat('inferenceStart',timestamp)
        const detection = task.detect(this.video, timestamp)
        runtimeMonitor.beat('inference',timestamp)
        const landmarks = detection.landmarks
        const observation = validateObservation({ frameId: ++frameId, timestampMs: timestamp,
          mediaTimeSeconds: this.video.currentTime, context, landmarks,
          facialTransformation: detection.facialTransformation, poseMatrixReason: detection.poseMatrixReason, blinkBlendshapes:detection.blinkBlendshapes })
        this.lastFrameAt = timestamp
        const now = this.clock()
        count++
        const elapsed = now - windowStart
        let fps = this.state.fps
        if (elapsed >= 1000) { fps = count * 1000 / elapsed; count = 0; windowStart = now }
        const fresh = isFresh(observation, context, now)
        this.publish({ observation: fresh ? observation : null, face: !fresh ? 'stale' : landmarks.length ? 'present' : 'absent', fps: fresh ? fps : 0 })
      }, error => this.fail(error))
    } catch (error) { if (current()) this.fail(error) }
    finally {
      this.pending = false
      if (!current() && this.state.phase === 'stopping') this.publish({ ...initialState() })
    }
  }
  checkFreshness(now = this.clock()) {
    if (this.state.phase !== 'tracking') return
    const c = this.context
    const dimensionsChanged = c && (c.width !== this.video.videoWidth || c.height !== this.video.videoHeight
      || c.viewportWidth !== window.innerWidth || c.viewportHeight !== window.innerHeight)
    if (document.hidden || dimensionsChanged || this.lastFrameAt === null || now - this.lastFrameAt > 1000) {
      this.publish({ observation: null, face: 'stale', fps: 0 })
    }
  }
  private release() {
    this.cancelFrames?.(); this.cancelFrames = null
    this.detachTrackEvents?.(); this.detachTrackEvents = null
    this.camera.stop()
    this.video.pause(); this.video.srcObject = null
    try { this.task?.close() } finally { this.task = null; this.context = null; this.lastFrameAt = null }
  }
  stop() {
    this.wanted = false
    ++this.generation
    try { this.release() }
    catch (error) { this.publish({ ...initialState(), phase: 'error', error: cameraError(error) }); return false }
    this.publish({ ...initialState(), phase: this.pending ? 'stopping' : 'idle' })
    return true
  }
  private fail(error: unknown) {
    this.wanted = false
    ++this.generation
    let message = cameraError(error)
    try { this.release() } catch (cleanupError) { message += ` Cleanup: ${cameraError(cleanupError)}` }
    this.publish({ ...initialState(), phase: 'error', error: message })
  }
  dispose() { this.disposed = true; this.stop() }
}
