import type {Point2} from '../coordinates/contracts'
/** CSS pixels shared with the Strategy C fullscreen control band. Labels remain
 * in fullscreen coordinates; only coverage binning uses this usable rectangle. */
export const HYBRID_CONTROL_HEIGHT=128
export const HYBRID_TARGET_CLEARANCE=52
export interface CalibrationBounds {left:number;right:number;top:number;bottom:number}
export function hybridBounds(width:number,height:number):CalibrationBounds {
 const margin=Math.max(.06,HYBRID_TARGET_CLEARANCE/Math.min(width,height))
 const bounds={left:margin,right:1-margin,top:margin,bottom:1-(HYBRID_CONTROL_HEIGHT+HYBRID_TARGET_CLEARANCE)/height}
 if(bounds.bottom-bounds.top<.4||bounds.right-bounds.left<.4)throw Error('viewport-too-small-for-visible-butterfly-anchor')
 return bounds
}
export const pointInBounds=(p:Point2,b:CalibrationBounds):Point2=>({x:b.left+p.x*(b.right-b.left),y:b.top+p.y*(b.bottom-b.top)})
export const pointWithinBounds=(p:Point2,b:CalibrationBounds):Point2=>({x:(p.x-b.left)/(b.right-b.left),y:(p.y-b.top)/(b.bottom-b.top)})
