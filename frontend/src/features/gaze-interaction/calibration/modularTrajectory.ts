import {pointInBounds,type CalibrationBounds} from './calibrationSurface'
import type {Point2} from '../coordinates/contracts'
export type HybridPathKind='horizontal'|'vertical'|'diagonal-down'|'diagonal-up'
/** Rounded waypoint hulls + CSS arc length + zero-speed endpoint easing.
 * speed is nominal mean CSS speed, peak <=1.5 times it; not visual degrees/s. */
export function modularTrajectory(kind:HybridPathKind,width:number,height:number,speed:number,margin=.06,bounds?:CalibrationBounds){
 if(![width,height,speed,margin].every(Number.isFinite)||Math.min(width,height)<100||speed<40||speed>600||margin<.04||margin>.15)throw Error('invalid-modular-trajectory')
 const lo=margin,hi=1-margin,rows=[lo,.5,hi],way:Point2[]=kind==='horizontal'?rows.flatMap((y,i)=>[{x:i%2?hi:lo,y},{x:i%2?lo:hi,y}]):kind==='vertical'?rows.flatMap((x,i)=>[{x,y:i%2?hi:lo},{x,y:i%2?lo:hi}]):kind==='diagonal-down'?[{x:lo,y:lo},{x:hi,y:hi}]:[{x:hi,y:lo},{x:lo,y:hi}]
 if(bounds)for(let i=0;i<way.length;i++)way[i]=pointInBounds({x:(way[i].x-lo)/(hi-lo),y:(way[i].y-lo)/(hi-lo)},bounds)
 const mix=(a:Point2,b:Point2,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}),points=[way[0]]
 const line=(end:Point2)=>{const start=points[points.length-1];for(let i=1;i<=80;i++)points.push(mix(start,end,i/80))}
 for(let i=1;i<way.length-1;i++){const enter=mix(way[i],way[i-1],.12),exit=mix(way[i],way[i+1],.12);line(enter);for(let j=1;j<=60;j++){const t=j/60;points.push(mix(mix(enter,way[i],t),mix(way[i],exit,t),t))}}
 line(way[way.length-1]);const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot((points[i].x-points[i-1].x)*width,(points[i].y-points[i-1].y)*height))
 const length=lengths[lengths.length-1],durationMs=length/speed*1000
 return {kind,lengthCssPx:length,durationMs,meanSpeedCssPx:speed,peakSpeedCssPx:1.5*speed,point(progress:number){if(!Number.isFinite(progress)||progress<0||progress>1)throw Error('invalid-trajectory-progress');const distance=(progress*progress*(3-2*progress))*length;let lo=0,hi=lengths.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(lengths[m]<distance)lo=m;else hi=m}return mix(points[lo],points[hi],(distance-lengths[lo])/(lengths[hi]-lengths[lo]))}}
}
