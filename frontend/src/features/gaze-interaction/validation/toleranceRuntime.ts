import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {LidEvidence} from '../interaction/blink'
import type {ChinStatus} from './gazeHeadProtocol'
export interface ToleranceObservation {features:UnifiedFeatures;lids:LidEvidence|null;tracking:boolean;now:number;chin:ChinStatus}
class ToleranceDelivery {
 private consumer:((frame:ToleranceObservation)=>void)|null=null
 bind(consumer:(frame:ToleranceObservation)=>void){if(this.consumer)throw Error('one-tolerance-experiment-only');this.consumer=consumer;return()=>{if(this.consumer===consumer)this.consumer=null}}
 ingest(frame:ToleranceObservation){this.consumer?.(frame)}
}
const key=Symbol.for('omnisign.tolerance.delivery.v1'),stores=globalThis as unknown as Record<symbol,ToleranceDelivery|undefined>
export const toleranceRuntime=stores[key]??new ToleranceDelivery();Object.setPrototypeOf(toleranceRuntime,ToleranceDelivery.prototype);stores[key]=toleranceRuntime
