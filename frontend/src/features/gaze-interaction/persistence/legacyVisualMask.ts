import type {FaceObservation,CaptureContext} from '../contracts'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {HeadMeasurement} from '../geometry/faceGeometry'
import {makeAlignmentMask} from '../geometry/alignmentMask'
import {HEAD_REFERENCE_WINDOW} from '../geometry/headReference'
import {NEUTRAL_OPERATING_LIMITS} from '../interaction/headOperatingPolicy'
import {savedPositioning} from './savedPositioning'
import type {SavedCalibration} from './savedCalibration'

/** Optional enrichment only. Failing this check NEVER blocks positioning/actions.
 * Observe a real stable face near the original geometry; do not warp a new pose
 * into an invented historical face. No reference/model value is replaced. */
export function legacyVisualMask(saved:SavedCalibration,observation:FaceObservation|null|undefined,measurement:HeadMeasurement|undefined,features:UnifiedFeatures,capture:CaptureContext|null,now:number,stable:boolean){
 if(!stable||!measurement?.valid||!savedPositioning(saved,measurement,features,capture,now,NEUTRAL_OPERATING_LIMITS).readiness.achieved)return null
 const a=measurement.geometry,b=saved.reference.geometry,d=[(a.centerPx.x-b.centerPx.x)/b.faceWidthPx,(a.centerPx.y-b.centerPx.y)/b.faceHeightPx,(a.nosePx.x-b.nosePx.x)/b.faceWidthPx,(a.nosePx.y-b.nosePx.y)/b.faceHeightPx,a.faceWidthPx/b.faceWidthPx-1,a.faceHeightPx/b.faceHeightPx-1]
 if(d.some(n=>Math.abs(n)>HEAD_REFERENCE_WINDOW.maxSpread))return null
 return makeAlignmentMask(observation,b,now,'compatible-legacy-reference-observation')
}
