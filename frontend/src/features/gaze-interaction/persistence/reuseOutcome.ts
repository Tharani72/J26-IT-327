import {calibrationQuality} from '../live/calibrationQuality'
import {validationQuality} from '../interaction/reliability'
import {INTERACTION_LIMITS as L} from '../interaction/policies'
import type {RegressionProfile} from '../regression/interactionFeatures'
import type {HeadGazeReport} from '../validation/gazeHeadValidation'
import {SAVED_CALIBRATION_SI as T} from '../localisation/savedCalibrationSi'

export interface ReuseFeedback {message:string;action:string;detail:string}
/** Same existing quality rules for authorization and its visible outcome. No
 * model selection, new cutoff, training, or neutral-position gate belongs here. */
export function savedReuseQuality(profile:RegressionProfile,report:HeadGazeReport,width:number,height:number){
 const decision=calibrationQuality({selectedProfile:profile},report)
 const metrics=report.profiles.find(row=>row.profile===profile)?.commonFrameMetrics
 const fraction=metrics?metrics.p90ErrorCssPx/Math.hypot(width,height):null,oob=metrics?.outOfBoundsRate??null
 const reasons=decision.activationAllowed?[]:[...decision.reasons]
 if(fraction===null||!Number.isFinite(fraction)||fraction<0)reasons.push('selected-model-p90-unavailable')
 else if(fraction>L.maxP90DiagonalFraction)reasons.push('selected-model-p90-exceeds-limit')
 if(oob===null||!Number.isFinite(oob)||oob<0)reasons.push('selected-model-oob-unavailable')
 else if(oob>L.maxValidationOobRate)reasons.push('selected-model-oob-exceeds-limit')
 const allowed=decision.activationAllowed&&validationQuality(fraction,oob)
 const percent=(value:number|null)=>value!==null&&Number.isFinite(value)?`${(value*100).toFixed(1)}%`:T.unavailable
 const detail=`${T.completedFlowers}: ${report.completedWindows}/${report.totalWindows}. P90: ${percent(fraction)} (${T.limit}: ${percent(L.maxP90DiagonalFraction)}). ${T.outside}: ${percent(oob)} (${T.limit}: ${percent(L.maxValidationOobRate)}).`
 const message=reasons.includes('independent-validation-incomplete')?T.incompleteCheck:reasons.includes('selected-model-p90-exceeds-limit')?T.errorTooHigh:reasons.includes('selected-model-oob-exceeds-limit')?T.outsideTooHigh:T.insufficientCheck
 return {allowed,decision,metrics,fraction,oob,reasons,feedback:{message,action:reasons.some(reason=>reason.endsWith('exceeds-limit'))?T.reviewAccuracy:T.retryCheck,detail} satisfies ReuseFeedback}
}
/** Known lifecycle failures get a specific Sinhala explanation. The original
 * technical reason remains available, without pretending to diagnose hardware. */
export function savedReuseFailure(reason:string):ReuseFeedback {
 const text=reason.toLowerCase()
 const message=/h03|empirical|combined.*failure/.test(text)?T.evidenceBlocked:/viewport|fullscreen|zoom|screen size|display/.test(text)?T.viewportMismatch:/reference|positioning|stable|neutral/.test(text)?T.referenceMissing:/permission|camera|device|resolution|frame rate/.test(text)?T.cameraProblem:/fresh|tracking|observation|landmark|flower|eligible/.test(text)?T.trackingProblem:/version|contract|schema/.test(text)?T.versionMismatch:T.processingProblem
 return {message,action:/viewport|fullscreen|zoom/.test(text)?T.restoreViewport:/h03|empirical/.test(text)?T.reviewEvidence:T.retryCheck,detail:reason}
}
