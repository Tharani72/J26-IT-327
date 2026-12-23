import { activeGazeEngine, type LiveContext, type LiveGazeController } from './liveGaze'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
/** Application-owned delivery bridge. No camera, inference, timer, fitting or storage. */
export class SharedGazeRuntime {
  private binding: { owner: LiveGazeController; context: () => LiveContext } | null = null
  bind(owner: LiveGazeController, context: () => LiveContext) { this.binding = { owner, context } }
  owns(owner: LiveGazeController) { return this.binding?.owner === owner }
  release(owner: LiveGazeController) { if(this.owns(owner)) this.binding=null }
  ingest(features: UnifiedFeatures, now: number) {
    const binding=this.binding
    if(!binding)return
    // Explicit stop, supersession and invalidation never restart themselves.
    if(activeGazeEngine.snapshot()!==binding.owner) { this.binding=null;return }
    binding.owner.update(features,binding.context(),now)
    if(binding.owner.snapshot(now).phase==='invalidated')this.binding=null
  }
}
const key=Symbol.for('omnisign.shared.gaze.runtime.v1')
const stores=globalThis as unknown as Record<symbol,SharedGazeRuntime|undefined>
export const sharedGazeRuntime=stores[key]??new SharedGazeRuntime()
if(stores[key])Object.setPrototypeOf(sharedGazeRuntime,SharedGazeRuntime.prototype)
stores[key]=sharedGazeRuntime
