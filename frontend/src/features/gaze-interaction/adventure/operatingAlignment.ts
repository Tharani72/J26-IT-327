import type {OperatingReadiness} from '../interaction/headOperatingPolicy'
import type {TolerancePose} from '../validation/toleranceProtocol'
import type {HeadReference} from '../geometry/relativeHead'
import {POSITIONING_SI as T} from '../localisation/positioningSi'
export function operatingAlignmentText(readiness:OperatingReadiness,verified:boolean,stable:boolean){
 const reason=readiness.reason
 if(reason.includes('out-of-frame-landmark:152'))return T.chin
 if(reason.includes('out-of-frame'))return T.faceOutside
 if(/incompatible|conflict/.test(reason))return T.incompatible
 if(/fresh|stale|old|synchronized/.test(reason))return T.fresh
 if(reason.startsWith('headPose:'))return T.pose
 if(!readiness.reading)return T.tracking
 if(readiness.achieved)return stable?T.ready:T.hold
 if(readiness.axis==='roll')return T.roll
 if((readiness.axis==='yaw'||readiness.axis==='pitch')&&!verified)return T.turnBack
 return ({'translate-left':T.left,'translate-right':T.right,'translate-up':T.up,'translate-down':T.down,'yaw-left':T.yawLeft,'yaw-right':T.yawRight,'pitch-up':T.pitchUp,'pitch-down':T.pitchDown,closer:T.closer,farther:T.farther} as Record<string,string>)[readiness.correction]??T.hold
}
/** Native normalized center envelope; the rendered preview mirrors x once. */
export function operatingAlignmentArea(reference:HeadReference,neutral:readonly number[],limits:Readonly<TolerancePose>){
 const g=reference.geometry,x=(g.centerPx.x+(neutral[3]??0)*g.faceWidthPx)/g.imageWidth,y=(g.centerPx.y+(neutral[4]??0)*g.faceHeightPx)/g.imageHeight,dx=limits.horizontal*g.faceWidthPx/g.imageWidth,dy=limits.vertical*g.faceHeightPx/g.imageHeight
 return {x,y,dx,dy,mirroredX:1-x-dx,width:2*dx,height:2*dy,faceScale:neutral[5]??1,minScale:(neutral[5]??1)*(1-limits.scale),maxScale:(neutral[5]??1)*(1+limits.scale)}
}
