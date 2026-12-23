// Reserve before permission resolves: even separate mounted labs cannot acquire duplicate streams.
let owner: CameraSession | null = null
export class CameraSession {
  private stream: MediaStream | null = null
  private cancelled = false
  private pending = false
  constructor(private acquire = (constraints: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(constraints)) {}
  async start(deviceId?: string): Promise<MediaStream | null> {
    if (owner || this.pending || this.stream) throw new Error('A camera session is already active or awaiting permission.')
    owner = this
    this.pending = true
    this.cancelled = false
    try {
      const selection: MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'user' } }
      let stream: MediaStream
      try {
        stream = await this.acquire({ video: { ...selection, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: false })
      } catch (error) {
        if (this.cancelled) return null
        // Ideal settings normally negotiate down automatically. Retry only constraint
        // failures, retaining exact selection so fallback cannot open another camera.
        if (!(error instanceof Error) || error.name !== 'OverconstrainedError'
          || (error as OverconstrainedError).constraint === 'deviceId') throw error
        stream = await this.acquire({ video: deviceId ? { deviceId: { exact: deviceId } } : true, audio: false })
      }
      if (this.cancelled) { stream.getTracks().forEach(track => track.stop()); return null }
      if (!stream.getVideoTracks().some(track => track.readyState === 'live')) {
        stream.getTracks().forEach(track => track.stop())
        throw new Error('The camera returned no live video track.')
      }
      const actualId = stream.getVideoTracks()[0]?.getSettings?.().deviceId
      if (deviceId && actualId && actualId !== deviceId) {
        stream.getTracks().forEach(track => track.stop())
        throw new Error('The browser opened a different camera. Select an available camera and try again.')
      }
      this.stream = stream
      return stream
    } finally {
      this.pending = false
      if (!this.stream && owner === this) owner = null
    }
  }
  stop() {
    this.cancelled = true
    this.stream?.getTracks().forEach(track => track.stop())
    this.stream = null
    // Permission prompts cannot be cancelled by getUserMedia; retain reservation until settled.
    if (!this.pending && owner === this) owner = null
  }
}
export function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access was denied. Allow camera access in browser settings and try again.'
  if (name === 'NotFoundError') return 'No camera was found. Connect a camera and try again.'
  if (name === 'NotReadableError') return 'The camera could not be opened. Close other camera applications and try again.'
  if (name === 'OverconstrainedError') return 'The selected camera is unavailable or does not support the requested settings. Refresh cameras and select an available device.'
  return error instanceof Error ? error.message : 'Camera or face tracking initialization failed.'
}
