import { PointerStabilizer, type ScreenPoint } from '../interaction/stabilization'
/** Presentation state only: never authorizes actions or starts inference. */
export class CursorDelivery {
  private filter = new PointerStabilizer()
  private context = ''
  private at = -Infinity
  point: ScreenPoint | null = null
  update(context: string, point: ScreenPoint | null, at: number, now: number, valid: boolean) {
    if (context !== this.context) { this.clear(); this.context = context }
    if (!valid || !point || ![point.x,point.y,at,now].every(Number.isFinite) || now < at || now-at>250) { this.clear(); return }
    if(at<this.at){this.clear();return}
    if(at===this.at)return
    this.point=this.filter.update(point,at);this.at=at
  }
  clear(){this.point=null;this.at=-Infinity;this.filter.reset()}
  snapshot(now:number){return {point:now>=this.at&&now-this.at<=250?this.point:null,atMs:Number.isFinite(this.at)?this.at:null}}
}
