import type {Point2} from '../coordinates/contracts'
/** Extra experimental filtering, not a cognitive-attention or fixation detector. */
export const ATTENTION_RULE=Object.freeze({windowMs:1200,maxWindowMs:3000,minFrames:12,minSpanMs:600,maxGapMs:250,correlation:.6,targetSd:.018,eyeMotionSd:.0005,stationaryEyeSd:.015})
type Row={at:number;frame:number;eye:readonly number[];target:Point2}
const sd=(a:readonly number[])=>{const m=a.reduce((s,n)=>s+n/a.length,0);return Math.sqrt(a.reduce((s,n)=>s+(n-m)**2/a.length,0))}
export function pearson(a:readonly number[],b:readonly number[]){if(a.length<2||a.length!==b.length)return null;const ma=a.reduce((s,n)=>s+n/a.length,0),mb=b.reduce((s,n)=>s+n/b.length,0);let aa=0,bb=0,ab=0;for(let i=0;i<a.length;i++){aa+=(a[i]-ma)**2;bb+=(b[i]-mb)**2;ab+=(a[i]-ma)*(b[i]-mb)}return aa>1e-14&&bb>1e-14?ab/Math.sqrt(aa*bb):null}
export class AttentionEvidence {
 private rows:Row[]=[]
 private signs:[number|null,number|null]=[null,null]
 private seed=new Map<string,{target:Point2;horizontal:number[];vertical:number[]}>()
 get temporaryCount(){return this.rows.length+[...this.seed.values()].reduce((n,r)=>n+r.horizontal.length,0)}
 clear(){this.rows=[];this.seed.clear();this.signs=[null,null]}
 resetWindow(){this.rows=[]}
 seedFixation(key:string,target:Point2,eye:readonly number[]){const row=this.seed.get(key)??{target,horizontal:[],vertical:[]};row.horizontal.push((eye[0]+eye[5])/2);row.vertical.push((eye[1]+eye[6])/2);this.seed.set(key,row)}
 freezeSigns(){const rows=[...this.seed.values()].filter(r=>r.horizontal.length>=5),mean=(v:number[])=>v.reduce((s,n)=>s+n/v.length,0);if(rows.length<5)return;for(const axis of [0,1] as const){const r=pearson(rows.map(v=>axis?v.target.y:v.target.x),rows.map(v=>mean(axis?v.vertical:v.horizontal)));this.signs[axis]=r!==null&&Math.abs(r)>=ATTENTION_RULE.correlation?Math.sign(r):null}this.seed.clear()}
 observe(frame:number,at:number,eye:readonly number[]|null,target:Point2|null,moving:boolean){
  const no=(reason:string)=>({eligible:false,reason,windowCount:this.rows.length,correlation:null as number|null})
  if(!eye||eye.length!==10||!eye.every(Number.isFinite)||!target||!Number.isFinite(at)){this.resetWindow();return no('attention-valid-open-eye-and-label-required')}
  const last=this.rows[this.rows.length-1];if(last?.frame===frame)return no('attention-duplicate-frame');if(last&&(at<=last.at||at-last.at>ATTENTION_RULE.maxGapMs))this.rows=[]
  // Keep the original preferred horizon when cadence permits; retain the same
  // frame/span/freshness gates at lower cadence, within a bounded horizon.
  const candidates=[...this.rows.filter(r=>at-r.at<=ATTENTION_RULE.maxWindowMs),{frame,at,eye:[...eye],target:{...target}}]
  const preferred=candidates.filter(r=>at-r.at<=ATTENTION_RULE.windowMs)
  this.rows=preferred.length>=ATTENTION_RULE.minFrames?preferred:candidates
  if(this.rows.length<ATTENTION_RULE.minFrames||at-this.rows[0].at<ATTENTION_RULE.minSpanMs)return no('attention-evidence-warming')
  if(!moving){const stable=[0,1,5,6].every(k=>sd(this.rows.map(r=>r.eye[k]))<=ATTENTION_RULE.stationaryEyeSd);return {eligible:stable,reason:stable?'stable-eye-evidence-not-proof-of-fixation':'attention-eye-instability',windowCount:this.rows.length,correlation:null}}
  const correlations:number[]=[]
  for(const axis of [0,1] as const){const targets=this.rows.map(r=>axis?r.target.y:r.target.x);if(sd(targets)<ATTENTION_RULE.targetSd)continue
   const left=this.rows.map(r=>r.eye[axis]),right=this.rows.map(r=>r.eye[5+axis]),mean=left.map((n,i)=>(n+right[i])/2),conjugacy=pearson(left,right),correlation=pearson(mean,targets)
   if(sd(mean)<ATTENTION_RULE.eyeMotionSd||conjugacy===null||conjugacy<ATTENTION_RULE.correlation||correlation===null)return no('attention-insufficient-conjugate-eye-motion')
   if(this.signs[axis]===null)return no('attention-direction-not-established-from-stationary-seeds')
   const signed=correlation*this.signs[axis]!
   if(signed<ATTENTION_RULE.correlation)return {...no('attention-eye-target-correlation-inconsistent'),correlation:signed};correlations.push(signed)
  }
  return correlations.length?{eligible:true,reason:this.signs.every(s=>s!==null)?'eye-target-consistency-with-seed-signs':'unsigned-eye-target-consistency-not-proof-of-attention',windowCount:this.rows.length,correlation:Math.min(...correlations)}:no('attention-target-motion-not-observable')
 }
 summary(){return {schema:'omnisign.attention-evidence.v1',rules:ATTENTION_RULE,horizontalSeedSign:this.signs[0],verticalSeedSign:this.signs[1],interpretation:'Provisional motion-consistency/stability evidence, not measured cognitive attention or verified intended fixation.'}}
}
