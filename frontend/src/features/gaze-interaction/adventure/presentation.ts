import { HEAD_CALIBRATION_CONDITIONS } from '../calibration/headAware'
export function adventureStage(condition: string) { return condition === 'neutral' ? 1 : /^(yaw|pitch)-/.test(condition) ? 2 : 3 }
export function adventureCanConfirm(condition: string, ready: boolean) {
  return ready && HEAD_CALIBRATION_CONDITIONS.some(([name]) => name === condition) && !/^(yaw|pitch)-/.test(condition)
}
export function adventureFeedback(status: string, collecting = false) {
  if (collecting) return 'Keep looking at the little dot. Hold your gentle pose.'
  if (status === 'ready') return 'Lovely! Hold still and look at the dot.'
  if (status === 'more') return 'A tiny bit more, only if comfortable.'
  if (status === 'wrong-direction') return 'Try the other way. Follow the arrow.'
  if (status === 'too-far' || status === 'return-neutral') return 'Come gently back toward your starting pose.'
  if (status === 'face-outside') return 'Let the camera see your whole face. A grown-up can help.'
  if (status === 'tracking-unavailable' || status === 'baseline-required') return 'We can wait. Face the camera comfortably.'
  return 'Copy our friend, then look at the little dot.'
}
