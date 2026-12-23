import {NEUTRAL_OPERATING_LIMITS} from '../interaction/headOperatingPolicy'
import {alignmentTarget,measuredFrame} from '../adventure/headAlignment'
import {TOLERANCE_POLICY,type TolerancePose} from '../validation/toleranceProtocol'
import {useEffect,useState,type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {interactionHub as hub} from '../interaction/hub'
import {useInteraction} from './InteractionPractice'
import {HeadAlignmentGuide} from './HeadAlignmentGuide'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
import type {HeadMeasurement} from '../geometry/faceGeometry'
import type {HeadReference} from '../geometry/relativeHead'
import {HEAD_RECOVERY_SI as T} from '../localisation/headRecoverySi'
import './headMovementRecovery.css'
/** Visual delay avoids transient overlays; shared movement zones own action hysteresis. */
export function HeadMovementRecovery({features,now,measurement,reference,cameraVideoRef,researcher,observation}:{observation?:import('../contracts').FaceObservation|null;features:UnifiedFeatures;now:number;measurement:HeadMeasurement;reference:HeadReference|null;cameraVideoRef?:RefObject<HTMLVideoElement|null>;researcher:boolean}){
 useInteraction()
 const technical=researcher&&!document.querySelector('[data-ui-mode="child"]')
 const readiness=hub.movementGuidance(features,now),blocked=!!readiness&&(readiness.zone==='amber'||!readiness.achieved)&&hub.hasInteractionModel(now)&&!hub.controller.actionsInhibited
 const [visible,setVisible]=useState(false)
 useEffect(()=>{const timer=setTimeout(()=>setVisible(blocked),blocked?250:500);return()=>clearTimeout(timer)},[blocked])
 if(!visible||!readiness||hub.controller.actionsInhibited||!hub.hasInteractionModel(now))return null
 const configuration=hub.movementGuide(),correction=/^(yaw|pitch)-/.test(readiness.correction)&&!configuration?.directions.verified?'neutral':readiness.correction
 // Illustrative outline aims at the nearest inner boundary, not exact neutral.
 // Only the drawn goal is bounded; native measurements/predictions are untouched.
 const limits=(hub.movementPolicy() as {limits?:TolerancePose}|null)?.limits??NEUTRAL_OPERATING_LIMITS,current=measuredFrame(measurement),r=readiness.reading,g=reference?.geometry
 let target=alignmentTarget('neutral',reference,configuration?.directions??{verified:false,yawLeft:1,pitchUp:1},configuration?.neutral.slice(0,3))
 if(current&&r&&limits&&g){
  const goal=(axis:'horizontal'|'vertical'|'scale')=>Math.sign(r[axis])*Math.min(Math.abs(r[axis]),Math.max(0,limits[axis]-TOLERANCE_POLICY.relativeBand))
  const scale=(1+goal('scale'))/(1+r.scale)
  target={...target,x:current.x+(goal('horizontal')-r.horizontal)*g.faceWidthPx/g.imageWidth,y:current.y+(goal('vertical')-r.vertical)*g.faceHeightPx/g.imageHeight,width:current.width*scale,height:current.height*scale,kind:target.kind}
 }
 const amber=readiness.zone==='amber',display=amber?{...readiness,achieved:false,status:'adjust'}:readiness
 return createPortal(<aside className="head-movement-recovery" aria-label="Head movement recovery" data-head-recovery="true" data-movement-zone={readiness.zone??(readiness.achieved?'green':'red')} role="status"><h2>{T.title}</h2><HeadAlignmentGuide pose={features.groups.headPose.valid?features.groups.headPose.values:null} observation={observation} cameraVideoRef={cameraVideoRef} measurement={measurement} reference={reference} condition="neutral" correction={correction} readiness={display} targetOverride={target} presentationState={readiness.zone} stable={readiness.achieved} verified directions={configuration?.directions??{verified:false,yawLeft:1,pitchUp:1}} neutralPose={configuration?.neutral.slice(0,3)} operatingEnvelope={configuration?{limits,reading:readiness.reading,neutral:configuration.neutral,reason:readiness.reason,technical}:undefined}/>{technical&&<details><summary>Exact movement blocker</summary><p>{readiness.reason}</p><pre>{JSON.stringify(hub.movementPolicy(),null,2)}</pre></details>}<small>{T.helper}</small></aside>,document.fullscreenElement??document.body)
}
