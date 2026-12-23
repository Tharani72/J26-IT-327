import { memo, type ReactNode } from 'react'
import type { CalibrationPhase } from '../calibration/session'
import type { HeadCalibrationCondition } from '../calibration/headAware'
import { adventureFeedback, adventureStage } from '../adventure/presentation'
import { AdventureFriend } from './AdventureArt'
import { HeadMovementGuide } from './HeadMovementGuide'
import './butterflyAdventure.css'

export const AdventureProgress = memo(function AdventureProgress({ stage, completed, total }: { stage: number; completed: number; total: number }) {
  return <nav className="adventure-progress" aria-label="Garden adventure stages"><ol>{['Butterfly Hunt', 'Copy the Bunny', 'Turtle Adventure', 'Magic Flowers'].map((name, i) => <li key={name} aria-current={stage === i + 1 ? 'step' : undefined}><span>{i + 1}</span>{name}</li>)}</ol><progress aria-label="Garden activity progress" value={completed} max={total}/><small>{completed} of {total} garden steps - activity completion, not gaze accuracy</small></nav>
})
export function AdventureActive({ condition, phase, completed, total, targetY, readiness, onConfirm, onPause, onRetry, onCancel, onExit }: {
  condition: HeadCalibrationCondition; phase: CalibrationPhase; completed: number; total: number; targetY: number
  readiness: { achieved: boolean; status: string; reason: string; progress: number } | null
  onConfirm: () => void; onPause: () => void; onRetry: () => void; onCancel: () => void; onExit: () => void
}) {
  const preparing = ['head-instruction', 'head-recovery', 'target-retry-required'].includes(phase), rotation = /^(yaw|pitch)-/.test(condition)
  return <><aside className={`adventure-coach${preparing ? '' : ' adventure-coach-quiet'}`} aria-label="Garden movement coach" style={targetY > .5 ? { top: '0.5rem', bottom: 'auto' } : undefined}>
      <AdventureProgress stage={adventureStage(condition)} completed={completed} total={total}/>
      <p className="adventure-caption" role="status">{phase === 'target-accepted' ? 'Another garden step finished!' : adventureFeedback(readiness?.status ?? 'waiting', !preparing)}</p>
      {preparing && <div className="adventure-demonstration"><AdventureFriend condition={condition}/><HeadMovementGuide condition={condition}/><progress aria-label="Garden movement readiness" max={1} value={readiness?.progress ?? 0}/></div>}
      <div className="adventure-actions"><button onClick={onPause}>Pause Adventure</button>{preparing && <button onClick={onRetry}>Try This Step Again</button>}<button onClick={onCancel}>Cancel Adventure</button><button onClick={onExit}>Exit Adventure</button></div>
      {preparing && <details className="adventure-facilitator"><summary>Facilitator: readiness and direction</summary><p>Condition: {condition}. <output aria-label="Adventure collector status">{phase}</output></p><p>{readiness?.reason}</p><p>Illustrations use the learner's own left/right in a labelled mirror view. Yaw/pitch direction is not automatically verified. Check physical direction throughout rotation, including recovery.</p>
        {rotation && <button disabled={!readiness?.achieved || phase !== 'head-instruction'} onClick={onConfirm}>Facilitator: Confirm Rotation Direction and Collect</button>}
        <p>Verified Sinhala Sign Language instruction video slot: unavailable. No sign demonstration is generated. Research prototype; adult evaluation only at this stage.</p>
      </details>}
    </aside></>
}
export function AdventureSetup({ completed, condition, phase, referenceReady, referenceCaptured, ready, blocked, onFullscreen, fullscreen, onPrepare, onReference, onBegin, onResume, onRetry, onCancel, onReset, onExit, children }: {
  completed: number; condition: string; phase: CalibrationPhase; referenceReady: boolean; referenceCaptured: boolean; ready: boolean; blocked: boolean; fullscreen: boolean
  onFullscreen: () => void; onPrepare: () => void; onReference: () => void; onBegin: () => void; onResume: () => void; onRetry: () => void; onCancel: () => void; onReset: () => void; onExit: () => void; children?: ReactNode
}) {
  return <section className="adventure-welcome" aria-label="Butterfly Adventure prototype">
    <h1>Butterfly Adventure</h1><p>{phase === 'completed' ? 'Garden trail complete! Magic Flowers is next.' : phase === 'paused' ? 'Our garden can wait. Take a little break.' : phase === 'invalidated' ? 'The garden changed size. A grown-up can help us start again.' : phase === 'cancelled' ? 'See you another time!' : 'Find butterflies. Copy our friends. Make a garden!'}</p>
    <p>Look at the little dot in each butterfly or flower. Move gently. We can always pause.</p>
    <AdventureProgress stage={phase === 'completed' ? 4 : adventureStage(condition)} completed={completed} total={55}/>
    <div className="adventure-actions">{phase === 'paused' && <button onClick={onResume}>Resume Adventure</button>}<button onClick={onExit}>Exit Adventure</button></div>
    <details className="adventure-facilitator" open={phase === 'idle' || phase === 'reference-preparation' || phase === 'invalidated'}><summary>Facilitator: setup and research controls</summary>
      <p>Supervised research prototype for future accessibility evaluation; no child usability/accuracy result. Full 55-cell requirements remain. A 2-3 minute duration is a future goal, not achieved here. Direction confirmations are manual for the 20 yaw/pitch cells. No audio is required.</p>
      <button disabled={fullscreen} onClick={onFullscreen}>Enter Adventure Fullscreen</button>
      <button disabled={blocked || phase === 'reference-preparation' || !['idle','cancelled','invalidated'].includes(phase)} onClick={onPrepare}>Prepare Adventure</button>
      {phase === 'reference-preparation' && <><p>{referenceCaptured ? 'Reference captured.' : 'Help the learner sit comfortably still while stable observations collect.'}</p><button disabled={!referenceReady || referenceCaptured} onClick={onReference}>Set Adventure Head Reference</button><button disabled={!ready} onClick={onBegin}>Begin Butterfly Hunt</button></>}
      <button onClick={onReset}>Reset Adventure</button><button disabled={phase === 'idle' || phase === 'cancelled' || phase === 'invalidated'} onClick={onCancel}>Cancel Adventure</button>
      {phase === 'target-retry-required' && <button onClick={onRetry}>Retry Adventure Step</button>}
      <p>Camera permission, reference capture, physical rotation direction, fitting and starting validation require facilitator actions. Verified Sinhala Sign Language video slot is reserved; no unverified signing is shown.</p>
    </details>
    {children}
  </section>
}
