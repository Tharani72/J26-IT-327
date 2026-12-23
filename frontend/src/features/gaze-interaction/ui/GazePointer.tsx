import { runtimeMonitor } from '../live/runtimeMonitor'
import { useEffect } from 'react'
import { interactionHub } from '../interaction/hub'
import { navigationSettings } from '../interaction/navigationPreferences'
import type { ScreenPoint } from '../interaction/stabilization'
import { useSyncExternalStore } from 'react'
import { activeGazeEngine, type LiveGazeController, type LiveGazeSnapshot } from '../live/liveGaze'
import { SI } from '../localisation/si'
import './liveGaze.css'

/** Same pointer view for Smart and Researcher consumers. Only the single leased
 * engine owner may render it, including when multiple surfaces are mounted. */
export function GazePointer({ controller, snapshot, visible = true, allowBounded = false, child = false, stabilized = null }: {
  controller: LiveGazeController; snapshot: LiveGazeSnapshot; visible?: boolean; allowBounded?: boolean; child?: boolean; stabilized?: ScreenPoint | null
}) {
  const navigation=useSyncExternalStore(navigationSettings.subscribe,navigationSettings.snapshot,navigationSettings.snapshot)
  const active = useSyncExternalStore(activeGazeEngine.subscribe, activeGazeEngine.snapshot)
  const interaction=useSyncExternalStore(interactionHub.subscribe,interactionHub.snapshot)
  const live=child?controller.snapshot(performance.now()):snapshot
  const cursor=interactionHub.cursorSnapshot()
  const point=child?cursor.point:stabilized
  const shown=active===controller&&navigation.pointerVisible&&visible&&live.phase==='available'&&!!live.displayCss&&(allowBounded||!live.displayBounded)&&(!child||!!point&&live.modelId===interactionHub.trace?.model)
  useEffect(()=>{if(child){runtimeMonitor.expected=shown;if(shown)runtimeMonitor.beat('cursorRender',cursor.atMs??performance.now())}return()=>{if(child)runtimeMonitor.expected=false}},[child,shown,point,cursor.atMs,interaction])
  if (child && (!point || live.modelId!==interactionHub.trace?.model)) return null
  if (active !== controller || !navigation.pointerVisible || !visible || live.phase !== 'available' || !live.displayCss || (!allowBounded && live.displayBounded)) return null
  return <div className={`live-gaze-pointer${snapshot.displayBounded ? ' live-gaze-bounded' : ''}`} role="img"
    aria-label={child ? SI.gazePointer : snapshot.displayBounded ? 'Bounded estimated gaze pointer; outside viewport prediction' : 'Estimated gaze pointer'}
    style={{ left: point?.x ?? live.displayCss!.x, top: point?.y ?? live.displayCss!.y }}/>
}
