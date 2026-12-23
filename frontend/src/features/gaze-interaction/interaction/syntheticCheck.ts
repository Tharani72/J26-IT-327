import { InteractionController } from './controller'
/** Isolated controller exercise: never grants live authority or writes research reports. */
export function runSyntheticInteractionCheck() {
  const controller = new InteractionController()
  let activations = 0
  controller.register({ id: 'synthetic-only-target', task: 'navigation', available: () => true, contains: p => p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100, action: () => activations++ })
  for (let at = 0; at <= 2000; at += 50) controller.ingest({ at, now: at, identity: `synthetic-${at}`, context: 'synthetic-controller-only', point: { x: 50, y: 50 }, lids: null, blinkBridge: false,
    input: { tracking: true, fresh: true, compatible: true, validated: true, quality: true, eye: true, open: true, head: true, supported: true, finite: true, inBounds: true, stable: true } })
  controller.suspend('synthetic-test-ended')
  return Object.freeze({ schema: 'omnisign.interaction.synthetic-check.v1', source: 'synthetic-controller-only', passed: activations === 1, activations,
    cameraUsed: false, liveModelUsed: false, interpretation: 'Synthetic controller timing check only. Not physical gaze testing, calibration, accuracy or child usability evidence. Not saved to physical research reports.' })
}
