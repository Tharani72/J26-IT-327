import {FaceLandmarker} from '@mediapipe/tasks-vision'
import {isFresh,type FaceObservation,type Landmark} from '../contracts'
import type {FaceGeometry} from './faceGeometry'
import type {HeadReference} from './relativeHead'

/** SDK contour topology only; no tessellation, iris texture, depth or images. */
export const MASK_CONNECTIONS={
 face:FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
 leftEye:FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,rightEye:FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
 leftBrow:FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,rightBrow:FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
 mouth:FaceLandmarker.FACE_LANDMARKS_LIPS,
 nose:[{start:168,end:6},{start:6,end:197},{start:197,end:195},{start:195,end:5},{start:5,end:4},{start:4,end:1}],
} as const
export type MaskRegion=keyof typeof MASK_CONNECTIONS
export type MaskSegment=readonly [number,number,number,number]
export const MASK_REGIONS=Object.keys(MASK_CONNECTIONS) as MaskRegion[]
export interface AlignmentMask {
 readonly schema:'omnisign.visual-alignment-mask.v1'
 readonly grid:100
 readonly source:'stable-reference-observation'|'compatible-legacy-reference-observation'
 /** Already-retained aggregate reference geometry; binds the sketch, not a model. */
 readonly basis:readonly number[]
 /** Coarse 1%-of-face local 2D line segments. No landmark IDs, z, samples or timestamps. */
 readonly regions:Readonly<Record<MaskRegion,readonly MaskSegment[]>>
}
export const maskBasis=(g:FaceGeometry)=>[g.imageWidth,g.imageHeight,g.centerPx.x,g.centerPx.y,g.faceWidthPx,g.faceHeightPx,g.nosePx.x,g.nosePx.y]
const pointValid=(p:Landmark|undefined):p is Landmark=>!!p&&[p.x,p.y,p.z].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1
export function liveMaskSegments(observation:FaceObservation|null|undefined,now:number):Partial<Record<MaskRegion,MaskSegment[]>>{
 // Same 250ms freshness used by head operating readiness; display only.
 if(!observation||!isFresh(observation,observation.context,now)||now-observation.timestampMs>250||observation.context.mirroredInference)return {}
 const p=observation.landmarks
 return Object.fromEntries(MASK_REGIONS.map(region=>[region,MASK_CONNECTIONS[region].flatMap(({start,end})=>pointValid(p[start])&&pointValid(p[end])?[[p[start].x,p[start].y,p[end].x,p[end].y] as MaskSegment]:[])]))
}
export function makeAlignmentMask(observation:FaceObservation|null|undefined,geometry:FaceGeometry,now:number,source:AlignmentMask['source']='stable-reference-observation'):AlignmentMask|null{
 if(!observation||observation.context.width!==geometry.imageWidth||observation.context.height!==geometry.imageHeight)return null
 const live=liveMaskSegments(observation,now)
 if(MASK_REGIONS.some(region=>live[region]?.length!==MASK_CONNECTIONS[region].length))return null
 const q=(x:number,axis:'x'|'y')=>Math.round(100*(x*(axis==='x'?geometry.imageWidth:geometry.imageHeight)-geometry.centerPx[axis])/(axis==='x'?geometry.faceWidthPx:geometry.faceHeightPx))
 const regions=Object.fromEntries(MASK_REGIONS.map(region=>[region,live[region]!.map(([x,y,u,v])=>[q(x,'x'),q(y,'y'),q(u,'x'),q(v,'y')])]))
 return checkedAlignmentMask({schema:'omnisign.visual-alignment-mask.v1',grid:100,source,basis:maskBasis(geometry),regions},geometry)
}
/** Optional presentation data must never invalidate an otherwise compatible model. */
export function checkedAlignmentMask(value:unknown,geometry:FaceGeometry):AlignmentMask|null{
 const v=value as AlignmentMask|undefined,basis=maskBasis(geometry)
 if(!v||v.schema!=='omnisign.visual-alignment-mask.v1'||v.grid!==100||!['stable-reference-observation','compatible-legacy-reference-observation'].includes(v.source)||!Array.isArray(v.basis)||v.basis.length!==basis.length||basis.some((n,i)=>!Number.isFinite(n)||v.basis[i]!==n))return null
 const regions={} as Record<MaskRegion,readonly MaskSegment[]>
 for(const region of MASK_REGIONS){const rows=v.regions?.[region];if(!Array.isArray(rows)||rows.length!==MASK_CONNECTIONS[region].length||rows.some(r=>!Array.isArray(r)||r.length!==4||r.some(n=>!Number.isInteger(n)||Math.abs(n)>200)))return null;regions[region]=Object.freeze(rows.map(r=>Object.freeze([...r]) as MaskSegment))}
 return Object.freeze({schema:v.schema,grid:100,source:v.source,basis:Object.freeze([...basis]),regions:Object.freeze(regions)})
}
export function referenceMaskSegments(mask:AlignmentMask,geometry:FaceGeometry):Record<MaskRegion,MaskSegment[]>{
 const x=(n:number)=>(geometry.centerPx.x+n/100*geometry.faceWidthPx)/geometry.imageWidth,y=(n:number)=>(geometry.centerPx.y+n/100*geometry.faceHeightPx)/geometry.imageHeight
 return Object.fromEntries(MASK_REGIONS.map(region=>[region,mask.regions[region].map(([a,b,c,d])=>[x(a),y(b),x(c),y(d)])])) as unknown as Record<MaskRegion,MaskSegment[]>
}
/** One native -> mirrored SVG mapping. Object-fit is shared with the video. */
export const maskPath=(segments:readonly MaskSegment[],width:number,height:number)=>segments.map(([x,y,u,v])=>`M${(1-x)*width},${y*height}L${(1-u)*width},${v*height}`).join(' ')
const supplemental=new WeakMap<HeadReference,AlignmentMask>()
export const visualMaskFor=(reference:HeadReference|null|undefined)=>reference?checkedAlignmentMask(reference.visualMask??supplemental.get(reference),reference.geometry):null
/** Weak association keeps the original reference object/opaque feature ID intact. */
export function rememberVisualMask(reference:HeadReference,mask:AlignmentMask){const valid=checkedAlignmentMask(mask,reference.geometry);if(valid)supplemental.set(reference,valid)}
