import type {FaceObservation} from '../contracts'
import type {HeadReference} from '../geometry/relativeHead'
import {liveMaskSegments,visualMaskFor,referenceMaskSegments,maskPath,MASK_REGIONS} from '../geometry/alignmentMask'

/** No canvas sampling, capture, tracking loop, matching score or action gate. */
export function FacialAlignmentMask({observation,reference,width,height,now}:{observation?:FaceObservation|null;reference?:HeadReference|null;width:number;height:number;now:number}){
 const live=liveMaskSegments(observation,now),mask=visualMaskFor(reference)
 const compatibleReference=reference&&reference.geometry.imageWidth===width&&reference.geometry.imageHeight===height&&(!observation||reference.context.landmarkModel===observation.context.landmarkModel)
 const ref=mask&&compatibleReference?referenceMaskSegments(mask,reference.geometry):null
 const nativePoint=(x:number,y:number)=>({x:width-x,y})
 const referenceNose=compatibleReference?nativePoint(reference.geometry.nosePx.x,reference.geometry.nosePx.y):null
 const p=Object.keys(live).length?observation?.landmarks[1]:null,liveNose=p&&[p.x,p.y,p.z].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?nativePoint(p.x*width,p.y*height):null
 const marker=width*.012
 return <g data-facial-alignment-mask="true" data-reference-mask={ref?'available':referenceNose?'legacy-nose-only':'not-captured'}>
  {ref&&<g className="facial-mask-reference" data-reference-mask-paths="true">{MASK_REGIONS.map(region=><path key={region} data-mask-region={region} d={maskPath(ref[region],width,height)}/>)}</g>}
  <g className="facial-mask-live" data-live-mask-paths="true">{MASK_REGIONS.map(region=>live[region]?.length?<path key={region} data-mask-region={region} d={maskPath(live[region]!,width,height)}/>:null)}</g>
  {referenceNose&&<path className="facial-mask-reference-nose" data-reference-nose="true" data-native-x={reference!.geometry.nosePx.x} d={`M${referenceNose.x-marker},${referenceNose.y}h${marker*2} M${referenceNose.x},${referenceNose.y-marker}v${marker*2}`}/>}
  {liveNose&&<path className="facial-mask-live-nose" data-live-nose="true" data-native-x={p!.x*width} d={`M${liveNose.x},${liveNose.y-marker}l${marker},${marker} ${-marker},${marker} ${-marker},${-marker}Z`}/>}
 </g>
}
