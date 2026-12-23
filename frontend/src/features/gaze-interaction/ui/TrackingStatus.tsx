import type { TrackingState } from '../contracts'
export function TrackingStatus({ state }: { state: TrackingState }) {
  return <>
    <div role="status" aria-live="polite">
      <p>Camera: {state.camera} · Initialization: {state.phase}</p>
      <p>Face detection: {state.face}</p>
    </div>
    <dl>
      <dt>Actual camera</dt><dd>{state.cameraDetails?.name ?? 'Unavailable'}</dd>
      <dt>Capture resolution (track settings)</dt><dd>{state.cameraDetails?.width && state.cameraDetails.height ? `${state.cameraDetails.width} × ${state.cameraDetails.height}` : 'Unavailable'}</dd>
      <dt>Camera capture FPS (track setting)</dt><dd>{state.cameraDetails?.frameRate ?? 'Unavailable'}</dd>
      <dt>Landmark count</dt><dd>{state.observation?.landmarks.length ?? 'Unavailable'}</dd>
      <dt>MediaPipe processing FPS (measured)</dt><dd>{state.fps.toFixed(1)}</dd>
      <dt>Frame</dt><dd>{state.observation ? `${state.observation.context.sessionId}:${state.observation.frameId}` : 'Unavailable'}</dd>
    </dl>
    {state.error && <p role="alert">{state.error}</p>}
  </>
}
