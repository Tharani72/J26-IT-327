import {makeAlignmentMask} from './alignmentMask'
import { sameContext, type CaptureContext, type FaceObservation } from '../contracts'
import { measureHead, type FaceGeometry, type HeadMeasurement } from './faceGeometry'
import { HEAD_FEATURE_SCHEMA_VERSION } from './headFeatureSchema'
import { relativeHead, type HeadReference } from './relativeHead'

// Provisional acquisition criteria, not an accuracy or prediction-eligibility policy.
export const HEAD_REFERENCE_WINDOW = Object.freeze({ minSamples: 8, minSpanMs: 500, maxAgeMs: 800, maxGapMs: 250, maxSpread: .02 })
type Sample = { geometry: FaceGeometry; timestampMs: number; frameId: number }
export type ReferenceSpread = Record<'centerX'|'centerY'|'noseX'|'noseY'|'width'|'height',number>
export interface ReferenceAcquisition {
  readonly ready: boolean; readonly reason: string; readonly sampleCount: number; readonly spanMs: number
  readonly frameId: number | null; readonly timestampMs: number | null; readonly latestAgeMs: number | null
  readonly geometryValid: boolean; readonly resetReason: string | null
  readonly spread?: ReferenceSpread | null; readonly spreadLimit?: number
}
export interface SavedReferenceRestoration { readonly restored:boolean;readonly reason:string;readonly acquisition:ReferenceAcquisition }
export interface ReferenceCaptureResult {
  readonly status: 'captured' | 'already-set' | 'waiting' | 'failed'
  readonly reason: string; readonly progress: ReferenceAcquisition
}
export class HeadReferenceTracker {
  private reference: HeadReference | null = null
  private context: CaptureContext | null = null
  private samples: Sample[] = []
  private reason = 'no-head-reference'
  private latest: HeadMeasurement | null = null
  private ready = false
  private resetReason: string | null = null
  getReference() { return this.reference }
  reset() { this.reference = null; this.samples = []; this.ready = false; this.reason = 'reference-reset'; this.resetReason = 'reference-reset' }
  update(observation: FaceObservation | null, context: CaptureContext | null, now: number, tracking: boolean, computed?: HeadMeasurement) {
    if (!tracking) {
      if (this.reference || this.context) this.reason = 'tracking-context-ended'
      this.reference = null; this.context = null; this.samples = []
      this.resetReason = 'tracking-context-ended'
    } else if (context && this.context && !sameContext(context, this.context)) {
      this.reference = null; this.samples = []; this.reason = 'tracking-context-changed'
      this.resetReason = 'tracking-context-changed'
    }
    if (tracking && context) this.context = Object.freeze({ ...context })
    const measurement = computed ?? measureHead(tracking ? observation : null, tracking ? context : null, now)
    this.latest = measurement
    if (!measurement.valid) { this.samples = []; this.resetReason = measurement.reason }
    if (!this.reference && measurement.valid && measurement.frame) {
      const last = this.samples[this.samples.length - 1], frame = measurement.frame
      if (last && (frame.timestampMs < last.timestampMs || frame.frameId < last.frameId
        || frame.timestampMs - last.timestampMs > HEAD_REFERENCE_WINDOW.maxGapMs)) {
        this.resetReason = frame.timestampMs < last.timestampMs || frame.frameId < last.frameId ? 'frame-identity-regressed' : 'frame-gap-exceeded'
        this.samples = []
      }
      const previous = this.samples[this.samples.length - 1]
      if (!previous || (frame.frameId > previous.frameId && frame.timestampMs > previous.timestampMs)) {
        this.samples.push({ geometry: measurement.geometry, timestampMs: frame.timestampMs, frameId: frame.frameId })
      }
      this.samples = this.samples.filter(sample => now - sample.timestampMs <= HEAD_REFERENCE_WINDOW.maxAgeMs)
      // Retain a genuinely stable recent suffix, rather than making a valid
      // 500ms window wait for older movement to age out of the 800ms cache.
      while(this.samples.length>1&&Object.values(this.spread()!).some(n=>n>HEAD_REFERENCE_WINDOW.maxSpread)){
        this.samples.shift();this.resetReason='head-motion-spread-exceeded'
      }
    }
    this.ready = !this.reference && this.stable(now)
    return { measurement, reference: this.reference, relative: relativeHead(measurement, this.reference),
      ready: this.ready, sampleCount: this.samples.length,
      referenceStatus: this.reference ? 'set' : this.ready ? 'ready' : this.reason,
      acquisition: this.acquisition(now),
      reason: this.reference ? null : !measurement.valid ? measurement.reason : this.ready ? null : 'awaiting-stable-observations' }
  }
  acquisition(now: number): ReferenceAcquisition {
    const first = this.samples[0], last = this.samples[this.samples.length - 1]
    const spanMs = first && last ? last.timestampMs - first.timestampMs : 0
    const latestAgeMs = this.latest?.frame ? now - this.latest.frame.timestampMs : null
    let reason = 'ready'
    if (this.reference) reason = 'reference-already-set'
    else if (!this.latest?.valid) reason = this.latest?.reason ?? 'no-current-observation'
    else if (!Number.isFinite(now) || latestAgeMs === null || latestAgeMs < 0) reason = 'invalid-acquisition-time'
    else if (latestAgeMs > HEAD_REFERENCE_WINDOW.maxGapMs) reason = 'latest-frame-too-old'
    else if (this.samples.length < HEAD_REFERENCE_WINDOW.minSamples) reason = this.resetReason==='head-motion-spread-exceeded'?'head-motion-spread-exceeded':'insufficient-distinct-frames'
    else if (spanMs < HEAD_REFERENCE_WINDOW.minSpanMs) reason = 'insufficient-stable-time-span'
    else if (!this.stable(now)) reason = 'head-motion-spread-exceeded'
    return Object.freeze({ ready: !this.reference && this.stable(now), reason, sampleCount: this.samples.length, spanMs,
      frameId: this.latest?.frame?.frameId ?? null, timestampMs: this.latest?.frame?.timestampMs ?? null,
      latestAgeMs, geometryValid: !!this.latest?.valid, resetReason: this.resetReason,spread:this.spread(),spreadLimit:HEAD_REFERENCE_WINDOW.maxSpread })
  }
  captureWithStatus(observation: FaceObservation | null, context: CaptureContext | null, now: number, tracking: boolean): ReferenceCaptureResult {
    const before = this.reference
    const captured = this.capture(observation, context, now, tracking), progress = this.acquisition(now)
    return Object.freeze({ status: captured ? 'captured' : this.reference && this.reference === before ? 'already-set' : !tracking || !this.latest?.valid ? 'failed' : 'waiting',
      reason: captured ? 'reference-successfully-captured' : progress.reason, progress })
  }
  capture(observation: FaceObservation | null, context: CaptureContext | null, now: number, tracking: boolean): boolean {
    this.update(observation, context, now, tracking)
    if (this.reference || !this.ready || !this.context || !this.latest?.valid) return false
    const mean = (value: (geometry: FaceGeometry) => number) => {
      const origin = value(this.samples[0].geometry)
      return origin + this.samples.reduce((sum, sample) => sum + (value(sample.geometry) - origin) / this.samples.length, 0)
    }
    const geometry: FaceGeometry = Object.freeze({ imageWidth: this.context.width, imageHeight: this.context.height,
      centerPx: Object.freeze({ x: mean(g => g.centerPx.x), y: mean(g => g.centerPx.y) }),
      nosePx: Object.freeze({ x: mean(g => g.nosePx.x), y: mean(g => g.nosePx.y) }),
      faceWidthPx: mean(g => g.faceWidthPx), faceHeightPx: mean(g => g.faceHeightPx) })
    const visualMask=makeAlignmentMask(observation,geometry,now)
    this.reference = Object.freeze({ ...(visualMask?{visualMask}:{}), schema: HEAD_FEATURE_SCHEMA_VERSION, context: Object.freeze({ ...this.context }), geometry,
      capturedAtMs: now, windowStartMs: this.samples[0].timestampMs,
      windowEndMs: this.samples[this.samples.length - 1].timestampMs, sampleCount: this.samples.length })
    this.samples = []; this.ready = false
    return true
  }
  /** Explicit saved-reference adoption only after the existing fresh stable window.
   * The aggregate geometry is preserved exactly; only the new live identity/time binds. */
  restoreSaved(saved: HeadReference, observation: FaceObservation | null, context: CaptureContext | null, now: number, tracking: boolean): boolean {
    return this.restoreSavedWithStatus(saved,observation,context,now,tracking).restored
  }
  restoreSavedWithStatus(saved: HeadReference, observation: FaceObservation | null, context: CaptureContext | null, now: number, tracking: boolean):SavedReferenceRestoration {
    this.update(observation, context, now, tracking)
    const result=(restored:boolean,reason:string)=>({restored,reason,acquisition:this.acquisition(now)})
    if(this.reference){const a=this.reference.geometry,b=saved.geometry;const compatible=this.reference.schema===saved.schema&&this.reference.context.landmarkModel===saved.context.landmarkModel&&saved.context.mirroredInference===false&&a.imageWidth===b.imageWidth&&a.imageHeight===b.imageHeight&&a.faceWidthPx===b.faceWidthPx&&a.faceHeightPx===b.faceHeightPx&&a.centerPx.x===b.centerPx.x&&a.centerPx.y===b.centerPx.y&&a.nosePx.x===b.nosePx.x&&a.nosePx.y===b.nosePx.y;return result(compatible,compatible?'saved-reference-already-restored':'existing-head-reference-conflicts-with-saved-geometry')}
    if(!this.ready||!this.context||!this.latest?.valid)return result(false,this.acquisition(now).reason)
    if(saved.schema!==HEAD_FEATURE_SCHEMA_VERSION
      ||saved.context.width!==this.context.width||saved.context.height!==this.context.height
      ||saved.context.landmarkModel!==this.context.landmarkModel||saved.context.mirroredInference!==false
      ||saved.geometry.imageWidth!==this.context.width||saved.geometry.imageHeight!==this.context.height)return result(false,'saved-reference-image-or-model-incompatible')
    this.reference=Object.freeze({...saved,context:Object.freeze({...this.context}),geometry:Object.freeze({...saved.geometry,centerPx:Object.freeze({...saved.geometry.centerPx}),nosePx:Object.freeze({...saved.geometry.nosePx})}),capturedAtMs:now,windowStartMs:this.samples[0].timestampMs,windowEndMs:this.samples[this.samples.length-1].timestampMs,sampleCount:this.samples.length})
    this.samples=[];this.ready=false;return result(true,'saved-reference-restored-original-geometry')
  }
  private spread():ReferenceSpread|null {
    if(!this.samples.length)return null
    const meanWidth=this.samples.reduce((sum,s)=>sum+s.geometry.faceWidthPx/this.samples.length,0),meanHeight=this.samples.reduce((sum,s)=>sum+s.geometry.faceHeightPx/this.samples.length,0)
    const range=(read:(g:FaceGeometry)=>number,denominator:number)=>{const v=this.samples.map(s=>read(s.geometry));return (Math.max(...v)-Math.min(...v))/denominator}
    return {centerX:range(g=>g.centerPx.x,meanWidth),centerY:range(g=>g.centerPx.y,meanHeight),noseX:range(g=>g.nosePx.x,meanWidth),noseY:range(g=>g.nosePx.y,meanHeight),width:range(g=>g.faceWidthPx,meanWidth),height:range(g=>g.faceHeightPx,meanHeight)}
  }
  private stable(now: number): boolean {
    const samples = this.samples, first = samples[0], last = samples[samples.length - 1]
    if (samples.length < HEAD_REFERENCE_WINDOW.minSamples || !first || !last || !Number.isFinite(now)
      || last.timestampMs - first.timestampMs < HEAD_REFERENCE_WINDOW.minSpanMs
      || now - last.timestampMs > HEAD_REFERENCE_WINDOW.maxGapMs) return false
    const meanWidth = samples.reduce((sum, s) => sum + s.geometry.faceWidthPx / samples.length, 0)
    const meanHeight = samples.reduce((sum, s) => sum + s.geometry.faceHeightPx / samples.length, 0)
    const spread = (value: (g: FaceGeometry) => number, denominator: number) => {
      const values = samples.map(s => value(s.geometry))
      return (Math.max(...values) - Math.min(...values)) / denominator <= HEAD_REFERENCE_WINDOW.maxSpread
    }
    return spread(g => g.centerPx.x, meanWidth) && spread(g => g.centerPx.y, meanHeight)
      && spread(g => g.nosePx.x, meanWidth) && spread(g => g.nosePx.y, meanHeight)
      && spread(g => g.faceWidthPx, meanWidth) && spread(g => g.faceHeightPx, meanHeight)
  }
}
