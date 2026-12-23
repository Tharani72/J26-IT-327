/** Native MediaPipe normalized coordinates; x/y are not mirrored or screen gaze. */
export interface Landmark { readonly x: number; readonly y: number; readonly z: number }
export interface FacialTransformation {
  readonly rows: number
  readonly columns: number
  readonly data: readonly number[]
  readonly layout: 'column-major'
}
export interface CaptureContext {
  readonly sessionId: number
  readonly revision: number
  readonly width: number
  readonly height: number
  readonly viewportWidth: number
  readonly viewportHeight: number
  readonly mirroredInference: false
  /** Identifies landmark topology/model; optional for older synthetic fixtures. */
  readonly landmarkModel?: string
}
export interface BlinkBlendshapes { readonly left: number | null; readonly right: number | null }
export interface FaceObservation {
  readonly frameId: number
  readonly timestampMs: number
  readonly mediaTimeSeconds: number
  readonly context: CaptureContext
  readonly landmarks: readonly Landmark[]
  /** Same detectForVideo result as landmarks; optional for pre-pose fixtures. */
  readonly facialTransformation?: FacialTransformation | null
  readonly poseMatrixReason?: string
  readonly blinkBlendshapes?: BlinkBlendshapes
}
export type Phase = 'idle' | 'requesting-camera' | 'loading-model' | 'tracking' | 'stopping' | 'error'
export interface CameraDevice { readonly deviceId: string; readonly label: string }
export interface CameraDetails {
  readonly name: string
  readonly deviceId: string
  readonly width: number | null
  readonly height: number | null
  /** Negotiated track setting, not measured inference throughput. */
  readonly frameRate: number | null
}
export interface TrackingState {
  phase: Phase
  /** Lifecycle identity exists before the first observation of a new tracking run. */
  captureSessionId: number | null
  camera: 'off' | 'requesting' | 'on'
  cameraDetails: CameraDetails | null
  face: 'unavailable' | 'present' | 'absent' | 'stale'
  observation: FaceObservation | null
  fps: number
  error: string | null
}
export const initialState = (): TrackingState => ({
  phase: 'idle', captureSessionId: null, camera: 'off', cameraDetails: null, face: 'unavailable', observation: null, fps: 0, error: null,
})
export const STALE_AFTER_MS = 1000
export function validateObservation(value: FaceObservation): FaceObservation {
  const c = value.context
  if (![value.frameId, c.sessionId, c.revision].every(n => Number.isSafeInteger(n) && n >= 0)
    || ![value.timestampMs, value.mediaTimeSeconds].every(n => Number.isFinite(n) && n >= 0)
    || ![c.width, c.height, c.viewportWidth, c.viewportHeight].every(n => Number.isSafeInteger(n) && n > 0)
    || c.mirroredInference !== false) throw new Error('Invalid frame identity or capture context.')
  if (value.landmarks.length !== 0 && value.landmarks.length !== 478) throw new Error('Expected 478 face landmarks or no face.')
  if (!value.landmarks.every(p => [p.x, p.y, p.z].every(Number.isFinite))) throw new Error('Non-finite face landmark coordinates.')
  // Landmarks can extend outside [0,1] near image boundaries; do not clamp observations.
  return value
}
export function sameContext(a: CaptureContext, b: CaptureContext): boolean {
  return a.sessionId === b.sessionId && a.revision === b.revision && a.width === b.width
    && a.height === b.height && a.viewportWidth === b.viewportWidth && a.viewportHeight === b.viewportHeight
    && a.mirroredInference === b.mirroredInference && a.landmarkModel === b.landmarkModel
}
export function isFresh(observation: FaceObservation, context: CaptureContext, now: number): boolean {
  return sameContext(observation.context, context) && now >= observation.timestampMs
    && now - observation.timestampMs <= STALE_AFTER_MS
}
export function overlayPoint(point: Landmark, width: number, height: number, mirrored: boolean) {
  return { x: (mirrored ? 1 - point.x : point.x) * width, y: point.y * height }
}
