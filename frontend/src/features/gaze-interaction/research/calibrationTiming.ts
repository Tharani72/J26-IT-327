import type {LiveGazeSnapshot} from '../live/liveGaze'
/** Timing counters only, no gaze points, frame data, samples or predictor. */
export class CalibrationTiming {
 private last:number|null=null
 private count=0
 private totalAge=0
 private maxAge=0
 private processing=0
 private buckets=Array(201).fill(0) as number[]
 observe(state:LiveGazeSnapshot){if(state.phase!=='available'||state.generatedAtMs===null||state.generatedAtMs===this.last||state.observationAgeMs===null)return;this.last=state.generatedAtMs;const age=state.observationAgeMs;if(!Number.isFinite(age)||age<0)return;this.count++;this.totalAge+=age;this.maxAge=Math.max(this.maxAge,age);this.processing+=state.processingDurationMs??0;this.buckets[Math.min(200,Math.floor(age/5))]++}
 summary(){let accumulated=0,p90:number|null=null;for(let i=0;i<this.buckets.length;i++){accumulated+=this.buckets[i];if(this.count&&accumulated>=this.count*.9){p90=(i+1)*5;break}}return {schema:'omnisign.calibration-runtime-timing.v1',count:this.count,meanObservationAgeMs:this.count?this.totalAge/this.count:null,p90ObservationAgeUpperBinMs:p90,maxObservationAgeMs:this.count?this.maxAge:null,meanPredictionCpuMs:this.count?this.processing/this.count:null,resolutionMs:5,interpretation:'Observation-age and prediction CPU timing, not physical eye-to-cursor/photon latency. Raw and stabilized spatial errors remain in independent fixed-target reports.'}}
}
