import { NAVIGATION_SI as N } from '../localisation/navigationSi'
import type { InteractionController } from './controller'
/** User guidance only; never grants eligibility. */
export function selectionFeedback(state:ReturnType<InteractionController['snapshot']>){
  if(state.pending)return state.confirmationRecovery||['closing','closed-candidate','reopening-transition','awaiting-tracking-recovery','reopening'].includes(state.blink.state)?N.confirming:N.armed
  if(state.phase==='assistance')return N.assistance
  const reason=state.reliability.reason
  if(reason==='head-outside-demonstrated-support')return N.headRestore
  if(['independent-quality-insufficient','independent-validation-required','context-or-model-incompatible'].includes(reason))return N.qualityRestore
  if(reason==='eye-geometry-or-openness')return N.eyesOpen
  if(!state.reliability.eligible)return N.trackingRestore
  if(state.phase==='awaiting-reentry')return N.reentry
  if(state.blink.state==='calibrating')return N.eyesOpen
  if(state.blink.state==='calibration-failed')return N.retry
  return N.hold
}
