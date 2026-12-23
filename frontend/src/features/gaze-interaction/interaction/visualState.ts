import { TASK_POLICIES, type TaskKind } from './policies'
import type { InteractionController } from './controller'
export function interactionVisualState(state:ReturnType<InteractionController['snapshot']>,id:string,authorized:boolean,task:TaskKind='navigation') {
 if(state.pending?.id===id)return ['closing','closed-candidate','reopening-transition','awaiting-tracking-recovery','reopening'].includes(state.blink.state)||state.confirmationRecovery?'confirming':'armed'
 if(authorized&&(!state.reliability.eligible||state.reliability.state==='limited'&&!TASK_POLICIES[task].limitedAllowed))return 'unavailable'
 if(state.focus===id)return state.progress>0?'dwelling':'focused'
 if(state.lastActivation?.targetId===id&&state.generatedAtMs-state.lastActivation.atMs<600)return 'selected'
 if(state.diagnostics.cooldownActive&&state.lastActivation?.targetId===id)return 'cooldown'
 return 'available'
}
