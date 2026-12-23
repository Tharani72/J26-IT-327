import {sameContext,type CaptureContext} from '../contracts'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {HeadMeasurement} from '../geometry/faceGeometry'
import {relativeHead} from '../geometry/relativeHead'
import {neutralRelativeAngles} from '../calibration/adaptiveNatural'
import {assessOperatingPose,type OperatingReadiness} from '../interaction/headOperatingPolicy'
import type {TolerancePose} from '../validation/toleranceProtocol'
import type {SavedCalibration} from './savedCalibration'

/** Prospective POSITION check against the original saved geometry. The copy only
 * binds native identity for this pure calculation; it is never installed in the
 * tracker, feature pipeline or fitted model, and confers no action permission.
 * Initial head stability does not require an available open-eye gaze profile. */
export function savedPositioning(saved:SavedCalibration,measurement:HeadMeasurement|undefined,features:UnifiedFeatures,capture:CaptureContext|null,now:number,limits:Readonly<TolerancePose>){
 const fail=(reason:string)=>({readiness:{achieved:false,status:'tracking-unavailable',reason,progress:0,correction:reason.includes('out-of-frame')?'farther':'neutral',reading:null,axis:null,limit:null} as OperatingReadiness,vector:null as readonly number[]|null})
 if(!measurement?.valid)return fail(measurement?.reason??'no-current-head-geometry')
 const id=features.metadata.identity,frame=measurement.frame,pose=features.groups.headPose
 if(!capture||!id||!frame||!measurement.context||!sameContext(capture,id.context)||!sameContext(capture,measurement.context)||frame.frameId!==id.frameId||frame.timestampMs!==id.timestampMs||frame.sessionId!==id.sessionId||frame.revision!==id.revision||now<id.timestampMs||now-id.timestampMs>250)return fail('fresh-synchronized-head-geometry-required')
 if(capture.mirroredInference||capture.width!==saved.reference.geometry.imageWidth||capture.height!==saved.reference.geometry.imageHeight||capture.landmarkModel!==saved.reference.context.landmarkModel)return fail('saved-reference-image-or-model-incompatible')
 if(!pose.valid||!pose.geometryValid||!pose.synchronized||!pose.identity||!pose.values||!sameContext(pose.identity.context,capture)||pose.identity.frameId!==id.frameId||pose.identity.timestampMs!==id.timestampMs||pose.identity.mediaTimeSeconds!==id.mediaTimeSeconds)return fail(`headPose:${pose.reason??'fresh-synchronized-orientation-required'}`)
 const relative=relativeHead(measurement,{...saved.reference,context:capture})
 if(!relative.valid)return fail(relative.reason)
 const angles=neutralRelativeAngles(saved.neutral.slice(0,3),pose.values)
 if(!angles)return fail('headPose:invalid-relative-rotation')
 const head=relative.features,reading:TolerancePose={yaw:angles[0],pitch:angles[1],roll:angles[2],horizontal:head.centerDxFaceWidths-saved.neutral[3],vertical:head.centerDyFaceHeights-saved.neutral[4],scale:head.scaleRatio/saved.neutral[5]-1}
 return {readiness:assessOperatingPose(reading,limits,saved.directions),vector:[...pose.values,head.centerDxFaceWidths,head.centerDyFaceHeights,head.scaleRatio] as readonly number[]}
}
