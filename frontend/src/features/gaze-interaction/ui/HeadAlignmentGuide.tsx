import {operatingAlignmentArea} from '../adventure/operatingAlignment'
import {alignmentCue,alignmentCues,initialRotationCues} from '../adventure/alignmentCues'
import {POSITIONING_SI as POSITION} from '../localisation/positioningSi'
import {ALIGNMENT_MASK_SI as MASK} from '../localisation/alignmentMaskSi'
import type {TolerancePose} from '../validation/toleranceProtocol'
import type {OperatingReadiness} from '../interaction/headOperatingPolicy'
import type {ReferenceAcquisition} from '../geometry/headReference'
import type {FaceObservation} from '../contracts'
import {useEffect,useRef,useState,type RefObject} from 'react'
import {alignmentState,alignmentTarget,movementGuidance,type AlignmentReadiness} from '../adventure/headAlignment'
import {SI} from '../localisation/si'
import type {HeadMeasurement} from '../geometry/faceGeometry'
import type {HeadReference} from '../geometry/relativeHead'
import type {PoseDirections} from '../calibration/continuousHead'
import {FacialAlignmentMask} from './FacialAlignmentMask'
import {visualMaskFor} from '../geometry/alignmentMask'
import {POSITION_LIMITS} from '../adventure/initialPosition'
import './headAlignment.css'

/** A second VIEW of the same owned stream. No camera, inference or matching gate. */
export function HeadAlignmentGuide({observation,pose,cameraVideoRef,measurement,reference,condition,correction,initial=false,readiness,stable,verified,directions,neutralPose,onPreviewPlaying,movementReadiness,targetOverride,presentationState,operatingEnvelope}:{
 pose?:readonly number[]|null;observation?:FaceObservation|null;cameraVideoRef?:RefObject<HTMLVideoElement|null>;measurement?:HeadMeasurement;reference?:HeadReference|null
 condition:string;correction:string;initial?:boolean;readiness:AlignmentReadiness;stable:boolean;verified:boolean;directions:PoseDirections;neutralPose?:readonly number[]|null
 onPreviewPlaying?:(playing:boolean)=>void;targetOverride?:ReturnType<typeof alignmentTarget>;presentationState?:'green'|'amber'|'red';movementReadiness?:AlignmentReadiness|null
 operatingEnvelope?:{limits:Readonly<TolerancePose>;reading:TolerancePose|null;neutral:readonly number[];reason:string;head?:{count:number;spanMs:number;ready:boolean};geometry?:ReferenceAcquisition|null;restored?:boolean;technical?:boolean}
}){
 const video=useRef<HTMLVideoElement>(null),[playing,setPlaying]=useState(false)
 useEffect(()=>{onPreviewPlaying?.(playing)},[playing,onPreviewPlaying])
 const stream=cameraVideoRef?.current?.srcObject
 useEffect(()=>{const node=video.current;let alive=true;setPlaying(false);if(!node||!(stream instanceof MediaStream))return
  node.srcObject=stream;const ended=()=>{if(alive)setPlaying(false)};stream.getVideoTracks().forEach(track=>track.addEventListener('ended',ended));void node.play().then(()=>{if(alive)setPlaying(true)}).catch(ended)
  return()=>{alive=false;stream.getVideoTracks().forEach(track=>track.removeEventListener('ended',ended));node.pause();node.srcObject=null}
 },[stream])
 const target=targetOverride??alignmentTarget(initial?'neutral':condition,reference,directions,neutralPose)
 const color=cameraVideoRef&&!playing?'red':presentationState??(operatingEnvelope&&!readiness.achieved?'red':alignmentState(readiness,stable,verified))
 const feedback=movementGuidance(condition,readiness,movementReadiness,verified,stable,correction),proposed=readiness.reason.includes('out-of-frame')?'farther':operatingEnvelope?correction:feedback.correction
 const cue=!directions.verified&&/^(yaw|pitch)/.test(proposed)?'neutral':proposed
 const width=measurement?.context?.width??observation?.context.width??reference?.geometry.imageWidth??640,height=measurement?.context?.height??observation?.context.height??reference?.geometry.imageHeight??480
 const area=operatingEnvelope&&reference?operatingAlignmentArea(reference,operatingEnvelope.neutral,operatingEnvelope.limits):null
 const freshPose=observation&&measurement?.frame?.frameId===observation.frameId&&measurement.frame.timestampMs===observation.timestampMs&&performance.now()>=observation.timestampMs&&performance.now()-observation.timestampMs<=250
 const multi=operatingEnvelope?alignmentCues({...readiness,reading:operatingEnvelope.reading} as OperatingReadiness,operatingEnvelope.limits,directions):initial&&!reference&&measurement?.valid&&freshPose?initialRotationCues(pose,directions):[]
 const fallback=alignmentCue(proposed,directions),show=operatingEnvelope?!readiness.achieved&&(!!operatingEnvelope.reading||readiness.reason.includes('out-of-frame')):feedback.showArrows
 const cues=multi.length?multi:show&&fallback?[{...fallback,axis:'primary',amount:1}]:[]
 const failure=readiness.reason,unavailable=['tracking-unavailable','face-outside','unsupported','baseline-required'].includes(readiness.status)
 const status=cameraVideoRef&&!playing?MASK.waiting:unavailable?/incompatible|conflict/.test(failure)?MASK.incompatible:failure.includes('out-of-frame')?MASK.outside:failure.startsWith('headPose:')?MASK.pose:/fresh|stale|old/.test(failure)?MASK.fresh:MASK.lost:color==='green'?MASK.ready:readiness.achieved?MASK.hold:MASK.adjust
 const progress=operatingEnvelope&&readiness.achieved&&!stable?Math.min(1,(operatingEnvelope.head?.count??0)/8,(operatingEnvelope.head?.spanMs??0)/500):readiness.progress
 return <section className={`head-alignment alignment-${color}`} data-feedback-action={feedback.action} data-cue-condition={cue} data-head-alignment="true" data-alignment-state={color} data-alignment-kind={target.kind}>
  <div className="alignment-preview" style={{aspectRatio:`${width} / ${height}`}}>
   <video ref={video} autoPlay muted playsInline aria-label={SI.alignmentCamera} data-mirrored="true"/>
   <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={SI.alignment}>
    <rect x="2" y="2" width={width-4} height={height-4} className="alignment-native-frame"/>
    {area&&<rect data-acceptable-position="true" x={area.mirroredX*width} y={(area.y-area.dy)*height} width={area.width*width} height={area.height*height} className="alignment-acceptable-area"/>}
    {!reference&&initial&&<rect data-initial-position-area="true" x={(1-POSITION_LIMITS.maxCenterX)*width} y={POSITION_LIMITS.minCenterY*height} width={(POSITION_LIMITS.maxCenterX-POSITION_LIMITS.minCenterX)*width} height={(POSITION_LIMITS.maxCenterY-POSITION_LIMITS.minCenterY)*height} className="alignment-acceptable-area"/>}
    <FacialAlignmentMask observation={observation} reference={reference} width={width} height={height} now={performance.now()}/>
    {color==='green'&&<path d={`M${width*.76},${height*.18}l${width*.05},${height*.08} ${width*.11},${-height*.15}`} className="alignment-check"/>}
   </svg>
   <div className="facial-mask-legend"><span>{MASK.reference}</span><span>{MASK.live}</span></div>
   {color!=='green'&&cues.length>0&&<div className="alignment-cue-list" aria-hidden="true">{cues.map((c,i)=><div key={c.axis} className={`alignment-arrows alignment-${c.kind}`} data-correction-axis={c.axis} data-correction-direction={c.direction} style={{gridArea:String(i+1)}}>{c.symbol.repeat(c.amount)}</div>)}</div>}
   <p className="alignment-feedback" role="status">{color==='green'?'✓ ':unavailable?'! ':''}{status}</p>
  </div>
  <progress aria-label={MASK.progress} value={progress} max="1"/>
  {operatingEnvelope?.head&&<div className="alignment-stability-progress"><progress aria-label="Saved geometry stability" value={operatingEnvelope.restored?1:Math.min((operatingEnvelope.geometry?.sampleCount??0)/8,(operatingEnvelope.geometry?.spanMs??0)/500,1)} max="1"/><progress aria-label="Compatible head stability" value={Math.min(operatingEnvelope.head.count/8,operatingEnvelope.head.spanMs/500,1)} max="1"/></div>}
  {operatingEnvelope?.technical&&<details data-positioning-details="true"><summary>{POSITION.details}</summary><p lang="en">{operatingEnvelope.reason}</p><p>{visualMaskFor(reference)?'Reference outline: observed, quantized, display only.':reference?MASK.legacy:MASK.notCaptured}</p><div className="alignment-axis-grid">{(Object.keys(operatingEnvelope.limits) as (keyof TolerancePose)[]).map(axis=><label key={axis} data-position-axis={axis}>{axis==='roll'?POSITION.rollLabel:POSITION[axis]}<span>{operatingEnvelope.reading?.[axis].toFixed(3)??'—'} / ±{operatingEnvelope.limits[axis]}</span></label>)}</div>{operatingEnvelope.geometry&&<pre lang="en">{JSON.stringify(operatingEnvelope.geometry,null,2)}</pre>}</details>}
 </section>
}
