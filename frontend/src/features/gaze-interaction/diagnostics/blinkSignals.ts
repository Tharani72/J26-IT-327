import type {FaceObservation} from '../contracts'
import {eyelidEvidence} from '../interaction/blink'
/** Anatomical contours from pinned MediaPipe topology, native image pixels.
 * EAR=(|p2-p6|+|p3-p5|)/(2|p1-p4|). Comparison only, no new action threshold. */
export const EAR_POINTS={left:[362,385,387,263,373,380],right:[33,160,158,133,153,144]} as const
export function blinkSignals(o:FaceObservation|null,now:number){
 const fresh=!!o&&now>=o.timestampMs&&now-o.timestampMs<=250
 const dimensions=!!o&&[o.context.width,o.context.height].every(n=>Number.isFinite(n)&&n>0)
 const signed=(side:'left'|'right')=>{if(!o||!fresh||!dimensions||o.landmarks.length!==478)return null;const c=side==='left'?{a:362,b:263,u:386,l:374}:{a:33,b:133,u:159,l:145};const q=[c.a,c.b,c.u,c.l].map(i=>o.landmarks[i]);if(q.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite)||p.x<0||p.x>1||p.y<0||p.y>1))return null;const [a,z,u,l]=q;const dx=(z.x-a.x)*o.context.width,dy=(z.y-a.y)*o.context.height,w=dx*dx+dy*dy;return w>=1?((l.x-u.x)*o.context.width*-dy+(l.y-u.y)*o.context.height*dx)/w:null}
 const ear=(side:keyof typeof EAR_POINTS)=>{
  if(!o||!fresh||!dimensions||o.landmarks.length!==478)return null
  const indices=EAR_POINTS[side]
  if(indices.some(i=>{const p=o.landmarks[i];return !p||![p.x,p.y,p.z].every(Number.isFinite)||p.x<0||p.x>1||p.y<0||p.y>1}))return null
  const points=indices.map(i=>({x:o.landmarks[i].x*o.context.width,y:o.landmarks[i].y*o.context.height}))
  const d=(a:number,b:number)=>Math.hypot(points[a].x-points[b].x,points[a].y-points[b].y)
  const width=d(0,3);return width>=1?(d(1,5)+d(2,4))/(2*width):null
 }
 const lids=eyelidEvidence(o)
 const score=(n:number|null|undefined)=>fresh&&typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1?n:null
 return {fresh,measured:{left:signed('left'),right:signed('right')},lids:fresh?lids:null,reason:!o?'no-camera-observation':!fresh?'stale-or-future-eye-observation':o.landmarks.length!==478?'face-not-detected':!lids?.valid?lids?.reason??'missing-eyelids':null,
   ear:{left:ear('left'),right:ear('right')},blendshapes:{left:score(o?.blinkBlendshapes?.left),right:score(o?.blinkBlendshapes?.right)}}
}
