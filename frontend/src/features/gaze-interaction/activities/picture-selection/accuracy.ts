/** Temporary numerical observations never leave this accumulator. Exports contain summaries only. */
export interface Point { x: number; y: number }
export interface AccuracyTarget { id: string; point: Point; bounds: { left: number; top: number; width: number; height: number }; interactionId: string | null }
const quantile = (values: number[], fraction: number) => { const sorted = [...values].sort((a,b) => a-b); return !sorted.length ? null : fraction === .5 && sorted.length % 2 === 0 ? (sorted[sorted.length/2-1]+sorted[sorted.length/2])/2 : sorted[Math.ceil(fraction * sorted.length)-1] }
export function contains(t: AccuracyTarget, p: Point) { const b=t.bounds; return p.x >= b.left && p.x < b.left+b.width && p.y >= b.top && p.y < b.top+b.height }
export class AccuracyWindow {
  private seen = new Set<string>(); private rawErrors: number[]=[]; private stableErrors: number[]=[]
  private rawPoints: Point[]=[]; private stablePoints: Point[]=[]
  private rejected=0; private hits=0; private stableHits=0; private tracked=0; private checks=0; private trackedChecks=0
  private reasons: Record<string,number>={}; private focusAt: number|null=null; private armed=false
  constructor(readonly target: AccuracyTarget, readonly started: number, readonly presentedAt = started) {}
  observe(input: { now:number; identity:string|null; raw:Point|null; stable:Point|null; tracking:boolean; eligible:boolean; reason:string; focus:string|null; pending:string|null; details?:string[]; rawHitIds?:string[] }) {
    const expectedTarget=this.target.interactionId
    if(expectedTarget && (input.focus===expectedTarget || input.pending===expectedTarget) && this.focusAt===null)this.focusAt=input.now-this.presentedAt
    if(input.now<this.started)return
    this.checks++; if(input.tracking)this.trackedChecks++
    if(!input.identity || this.seen.has(input.identity))return
    this.seen.add(input.identity); if(input.tracking)this.tracked++
    if(!input.eligible)this.rejected++
    const rawHit=input.raw && contains(this.target,input.raw), stableHit=input.stable && contains(this.target,input.stable)
    const expected=this.target.interactionId
    for(const detail of input.details??[]) {const key=`pipeline:${detail}`;this.reasons[key]=(this.reasons[key]??0)+1}
    const code=!input.raw ? 'no-fresh-prediction' : !rawHit ? 'prediction-outside-instructed-target' : !input.eligible ? `inside-target-rejected:${input.reason}` : !stableHit ? 'raw-inside-stabilized-outside' : expected && input.rawHitIds && !input.rawHitIds.includes(expected) ? 'hit-test-rejected:occluded-or-unregistered' : expected && input.focus!==expected && input.pending!==expected ? 'eligible-hit-awaiting-focus-or-recovery' : input.pending===expected ? 'armed-awaiting-blink' : 'focus-established-not-armed'
    this.reasons[code]=(this.reasons[code]??0)+1
    if(input.raw) {this.rawErrors.push(Math.hypot(input.raw.x-this.target.point.x,input.raw.y-this.target.point.y));this.rawPoints.push(input.raw);if(rawHit)this.hits++}
    if(input.stable) {this.stableErrors.push(Math.hypot(input.stable.x-this.target.point.x,input.stable.y-this.target.point.y));this.stablePoints.push(input.stable);if(stableHit)this.stableHits++}
    if(expected && (input.focus===expected || input.pending===expected) && this.focusAt===null)this.focusAt=input.now-this.presentedAt
    if(expected && input.pending===expected)this.armed=true
  }
  summary() {
    const metrics=(errors:number[],points:Point[],hits:number)=>{const mean=errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null; const centre=points.length?{x:points.reduce((a,p)=>a+p.x,0)/points.length,y:points.reduce((a,p)=>a+p.y,0)/points.length}:null;return {observations:errors.length,meanPixelError:mean,medianPixelError:quantile(errors,.5),p90PixelError:quantile(errors,.9),jitterRmsPx:centre?Math.sqrt(points.reduce((a,p)=>a+(p.x-centre.x)**2+(p.y-centre.y)**2,0)/points.length):null,hitRate:errors.length?hits/errors.length:null}}
    return {targetId:this.target.id,expectedHorizontalCssPx:this.target.point.x,expectedVerticalCssPx:this.target.point.y,targetWidthCssPx:this.target.bounds.width,targetHeightCssPx:this.target.bounds.height,status:this.rawErrors.length>=10?'measured':'inconclusive',rawPredictionMetrics:metrics(this.rawErrors,this.rawPoints,this.hits),stabilizedConditionalOnEligibility:metrics(this.stableErrors,this.stablePoints,this.stableHits),distinctObservations:this.seen.size,trackingAvailability:this.checks?this.trackedChecks/this.checks:0,reliabilityRejectionRate:this.seen.size?this.rejected/this.seen.size:null,armingSuccess:this.target.interactionId?this.armed:null,focusLatencyMs:this.focusAt,reasons:{...this.reasons}}
  }
}
export function screenTargets(width:number,height:number):AccuracyTarget[] {
 return [[.5,.5],[0,0],[1,0],[0,1],[1,1],[.5,0],[.5,1],[0,.5],[1,.5]].map(([horizontal,vertical],i)=>{const point={x:32+horizontal*(width-64),y:32+vertical*(height-64)};return {id:`screen-${i+1}`,point,bounds:{left:point.x-24,top:point.y-24,width:48,height:48},interactionId:null}})
}
