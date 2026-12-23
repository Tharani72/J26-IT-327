import {checkedAlignmentMask,type AlignmentMask} from '../geometry/alignmentMask'
import {sameContext,type CameraDetails,type CaptureContext} from '../contracts'
import type {ViewportContext} from '../coordinates/contracts'
import {compatibleViewportContexts} from '../coordinates/conversions'
import {validationProfiles,type ValidationModels} from '../calibration/independentValidation'
import {reservedForValidation} from '../calibration/motion'
import type {CalibrationSession} from '../calibration/session'
import {adaptiveEvidence} from '../calibration/adaptiveNatural'
import {headCalibrationVector} from '../calibration/headAware'
import {observedHeadCondition,type PoseDirections} from '../calibration/continuousHead'
import type {HeadReference} from '../geometry/relativeHead'
import {HEAD_FEATURE_SCHEMA_VERSION} from '../geometry/headFeatureSchema'
import {GAZE_FEATURE_SCHEMA_VERSION} from '../features/featureSchema'
import {currentComponentSchemas} from '../regression/dataset'
import {REGRESSION_MODEL_SCHEMA,type RegressionModel} from '../regression/contracts'
import {INTERACTION_MODEL_SCHEMA,INTERACTION_TRANSFORM_SCHEMA,regressionDefinition,type RegressionProfile} from '../regression/interactionFeatures'
import type {DevelopmentSelection} from '../regression/modelSelection'
import type {UnifiedFeatures} from '../features/unifiedFeatures'
export const SAVED_CALIBRATION_SCHEMA='omnisign.saved-calibration.v1' as const
// Bump when runtime feature/reference semantics change; this is not a package version.
export const CALIBRATION_RUNTIME_VERSION='c04-native-ridge-reference-v1' as const
export interface SavedCalibration {
 strategy?:CalibrationSession['strategyMetadata'];schema:typeof SAVED_CALIBRATION_SCHEMA;runtimeVersion:typeof CALIBRATION_RUNTIME_VERSION;id:string;trainingSessionId:string;savedAt:string;
 models:ValidationModels;selected:RegressionProfile;reference:HeadReference;
 camera:Pick<CameraDetails,'deviceId'|'width'|'height'|'frameRate'>;
 neutral:readonly number[];directions:PoseDirections;adaptive:boolean;
 development:{policy:string;independentValidationUsedForSelection:false};
 quality:{status:'awaiting-validation'|'completed';p90Fraction:number|null;oobRate:number|null};holdoutReserved:true
}
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value))
const numbers=(values:unknown,size:number)=>Array.isArray(values)&&values.length===size&&values.every(n=>typeof n==='number'&&Number.isFinite(n))
/** Project an allowlisted record: raw observations, samples and arbitrary caller fields never enter storage. */
export function checkedCalibration(value:SavedCalibration):SavedCalibration {
 if(value.schema!==SAVED_CALIBRATION_SCHEMA||value.runtimeVersion!==CALIBRATION_RUNTIME_VERSION)throw Error('saved-model-version-incompatible')
 if(!value.id||!value.trainingSessionId||!Number.isFinite(Date.parse(value.savedAt))||!value.camera?.deviceId||!numbers(value.neutral,6)||value.neutral[5]<=0||value.holdoutReserved!==true)throw Error('saved-calibration-metadata-invalid')
 const anchor=value.models.full
 const models=Object.fromEntries(validationProfiles(value.models).map(profile=>{
  const m=value.models[profile]!,d=regressionDefinition(profile),p=m.parameters
  if(!m||m.profile!==profile||m.fitStatus!=='fitted'||m.featureSchema!==GAZE_FEATURE_SCHEMA_VERSION||!currentComponentSchemas(m.context.componentSchemas)||m.schema!==(profile==='interaction'?INTERACTION_MODEL_SCHEMA:REGRESSION_MODEL_SCHEMA)||m.transformation!==(profile==='interaction'?INTERACTION_TRANSFORM_SCHEMA:undefined)||m.order.join('|')!==d.order.join('|')||!numbers(p.means,d.dimension)||!numbers(p.scales,d.dimension)||p.scales.some(n=>n<=0)||!numbers(p.coefficientsX,d.dimension)||!numbers(p.coefficientsY,d.dimension)||!Array.isArray(p.constant)||p.constant.length!==d.dimension||p.constant.some(n=>typeof n!=='boolean')||![p.interceptX,p.interceptY,m.trainingSamples,m.trainingTargets,m.createdAtMs,m.regularization.lambda].every(Number.isFinite)||m.trainingSamples<d.dimension+2||m.regularization.lambda<=0||m.regularization.objective!=='mean-squared-error-plus-lambda-l2'||m.regularization.interceptPenalized!==false||m.solver!=='augmented-householder-qr'||m.context.calibrationSessionId!==value.trainingSessionId||m.context.referenceId!==anchor.context.referenceId||!sameContext(m.context.capture,anchor.context.capture)||!compatibleViewportContexts(m.context.viewport,anchor.context.viewport))throw Error('saved-model-contract-invalid')
  return [profile,{schema:m.schema,id:m.id,profile,featureSchema:m.featureSchema,order:[...m.order],...(m.transformation?{transformation:m.transformation}:{}),context:{calibrationSessionId:m.context.calibrationSessionId,viewport:viewportOnly(m.context.viewport),capture:captureOnly(m.context.capture),referenceId:m.context.referenceId,componentSchemas:{eye:m.context.componentSchemas.eye,headPosition:m.context.componentSchemas.headPosition,headPose:m.context.componentSchemas.headPose}},trainingSamples:m.trainingSamples,trainingTargets:m.trainingTargets,parameters:{means:[...p.means],scales:[...p.scales],constant:[...p.constant],coefficientsX:[...p.coefficientsX],coefficientsY:[...p.coefficientsY],interceptX:p.interceptX,interceptY:p.interceptY},regularization:{lambda:m.regularization.lambda,objective:'mean-squared-error-plus-lambda-l2',interceptPenalized:false},solver:m.solver,fitStatus:m.fitStatus,failureReason:null,createdAtMs:m.createdAtMs}]
 })) as unknown as ValidationModels
 if(!models[value.selected]||!value.development?.policy||value.development.independentValidationUsedForSelection!==false||![1,-1].includes(value.directions.yawLeft)||![1,-1].includes(value.directions.pitchUp)||typeof value.directions.verified!=='boolean')throw Error('saved-selection-or-reference-invalid')
 const r=value.reference,g=r?.geometry
 if(r?.schema!==HEAD_FEATURE_SCHEMA_VERSION||!sameContext(r.context,anchor.context.capture)||!g||![g.centerPx.x,g.centerPx.y,g.nosePx.x,g.nosePx.y,g.faceWidthPx,g.faceHeightPx,r.capturedAtMs,r.windowStartMs,r.windowEndMs,r.sampleCount].every(Number.isFinite)||g.faceWidthPx<=0||g.faceHeightPx<=0||g.imageWidth!==r.context.width||g.imageHeight!==r.context.height||r.sampleCount<8||r.windowEndMs-r.windowStartMs<500)throw Error('saved-reference-invalid')
 if(value.camera.width!==r.context.width||value.camera.height!==r.context.height||!value.camera.frameRate||!Number.isFinite(value.camera.frameRate)||value.camera.frameRate<=0)throw Error('saved-camera-settings-invalid')
 if(!['awaiting-validation','completed'].includes(value.quality.status)||[value.quality.p90Fraction,value.quality.oobRate].some(n=>n!==null&&(!Number.isFinite(n)||n<0)))throw Error('saved-quality-invalid')
 return copy({...(value.strategy&&value.strategy.schema==='omnisign.calibration-strategy.v1'&&typeof value.strategy.id==='string'&&Number.isSafeInteger(value.strategy.version)?{strategy:{schema:value.strategy.schema,id:value.strategy.id,version:value.strategy.version}}:{}),schema:SAVED_CALIBRATION_SCHEMA,runtimeVersion:CALIBRATION_RUNTIME_VERSION,id:value.id,trainingSessionId:value.trainingSessionId,savedAt:value.savedAt,models,selected:value.selected,reference:{...(checkedAlignmentMask(r.visualMask,g)?{visualMask:checkedAlignmentMask(r.visualMask,g)!}:{}),schema:r.schema,context:captureOnly(r.context),geometry:{imageWidth:g.imageWidth,imageHeight:g.imageHeight,centerPx:{x:g.centerPx.x,y:g.centerPx.y},nosePx:{x:g.nosePx.x,y:g.nosePx.y},faceWidthPx:g.faceWidthPx,faceHeightPx:g.faceHeightPx},capturedAtMs:r.capturedAtMs,windowStartMs:r.windowStartMs,windowEndMs:r.windowEndMs,sampleCount:r.sampleCount},camera:{deviceId:value.camera.deviceId,width:value.camera.width,height:value.camera.height,frameRate:value.camera.frameRate},neutral:[...value.neutral],directions:{yawLeft:value.directions.yawLeft,pitchUp:value.directions.pitchUp,verified:value.directions.verified},adaptive:value.adaptive,development:{policy:value.development.policy,independentValidationUsedForSelection:false},quality:{status:value.quality.status,p90Fraction:value.quality.p90Fraction,oobRate:value.quality.oobRate},holdoutReserved:true})
}
function captureOnly(c:CaptureContext):CaptureContext{return {sessionId:c.sessionId,revision:c.revision,width:c.width,height:c.height,viewportWidth:c.viewportWidth,viewportHeight:c.viewportHeight,mirroredInference:c.mirroredInference,...(c.landmarkModel?{landmarkModel:c.landmarkModel}:{})}}
function viewportOnly(v:ViewportContext):ViewportContext{return {schema:v.schema,convention:v.convention,id:v.id,revision:v.revision,timestampMs:v.timestampMs,valid:v.valid,reason:v.reason,width:v.width,height:v.height,devicePixelRatio:v.devicePixelRatio,fullscreen:v.fullscreen,surfaceFullscreen:v.surfaceFullscreen,orientation:v.orientation,visual:v.visual?{width:v.visual.width,height:v.visual.height,offsetLeft:v.visual.offsetLeft,offsetTop:v.visual.offsetTop,scale:v.visual.scale}:null,surface:{left:v.surface.left,top:v.surface.top,width:v.surface.width,height:v.surface.height}}}
export function makeSavedCalibration(training:CalibrationSession,models:ValidationModels,selected:DevelopmentSelection,reference:HeadReference,camera:CameraDetails,quality:SavedCalibration['quality']):SavedCalibration {
 if(training.phase!=='completed'||!selected.selectedProfile||selected.status!=='selected'||!training.reuseNeutral||training.getCompletedSamples().some(s=>reservedForValidation(s.metadata.targetNormalized)))throw Error('completed-heldout-safe-calibration-required')
 let id=shared.ids.get(training);if(!id){id=`saved-${crypto.randomUUID()}`;shared.ids.set(training,id)}
 return checkedCalibration({...(training.strategyMetadata?{strategy:training.strategyMetadata}:{}),schema:SAVED_CALIBRATION_SCHEMA,runtimeVersion:CALIBRATION_RUNTIME_VERSION,id,trainingSessionId:training.id,savedAt:new Date().toISOString(),models,selected:selected.selectedProfile,reference,camera,neutral:training.reuseNeutral,directions:training.directions,adaptive:training.adaptiveNatural,development:{policy:selected.policy,independentValidationUsedForSelection:false},quality,holdoutReserved:true})
}
/** Runtime IDs change across refresh; physical geometry must not. Never rescale coefficients. */
export function savedCompatibility(saved:SavedCalibration,camera:CameraDetails|null,capture:CaptureContext|null,viewport:ViewportContext):string|null {
 try{checkedCalibration(saved)}catch(e){return e instanceof Error?e.message:'saved-record-invalid'}
 if(!camera||!capture)return 'Start the saved camera and wait for fresh face tracking.'
 if(camera.deviceId!==saved.camera.deviceId)return 'Camera differs. Select the original camera or recalibrate.'
 if(camera.width!==saved.camera.width||camera.height!==saved.camera.height||camera.frameRate!==saved.camera.frameRate)return 'Camera resolution or frame rate differs. Restore saved settings or recalibrate.'
 if(capture.viewportWidth!==viewport.width||capture.viewportHeight!==viewport.height)return 'Waiting for fresh tracking context aligned with the current viewport.'
 const old=saved.models.full.context.capture
 if(capture.width!==old.width||capture.height!==old.height||capture.mirroredInference!==false||capture.landmarkModel!==old.landmarkModel)return 'Camera image or landmark model version differs. Recalibrate.'
 if(!compatibleViewportContexts({...saved.models.full.context.viewport,id:viewport.id,revision:viewport.revision},viewport))return 'Viewport differs. Restore the saved fullscreen, screen size, browser zoom and display; otherwise recalibrate.'
 return null
}
export function savedHeadReadiness(saved:SavedCalibration,features:UnifiedFeatures,now:number,referenceId:string){
 const id=features.metadata.identity
 const reason=!id||now<id.timestampMs||now-id.timestampMs>250?'fresh-full-profile-required':features.metadata.reference.id!==referenceId||!features.metadata.reference.available?'reference-incompatible':!features.profiles.full.provisionalCalibrationSuitable?'valid-full-profile-required':null
 if(reason)return {achieved:false,status:'tracking-unavailable',reason,progress:0}
 return saved.adaptive?adaptiveEvidence('neutral',headCalibrationVector(features),saved.neutral,saved.directions):observedHeadCondition('neutral',headCalibrationVector(features),saved.neutral,saved.directions)
}
export function bindSavedModels(saved:SavedCalibration,camera:CameraDetails,capture:CaptureContext,viewport:ViewportContext,referenceId:string):ValidationModels {
 const reason=savedCompatibility(saved,camera,capture,viewport);if(reason)throw Error(reason)
 if(!referenceId)throw Error('fresh-reference-binding-required')
 return Object.fromEntries(validationProfiles(saved.models).map(profile=>{const m=saved.models[profile]!;return [profile,{...copy(m),context:{...copy(m.context),calibrationSessionId:saved.id,capture:{...capture},viewport:copy(viewport),referenceId}}]})) as unknown as ValidationModels
}
/** Separate sensitive local calibration store, never the summary export database. */
export class SavedCalibrationStorage {
 private db:Promise<IDBDatabase>|null=null
 constructor(private factory?:IDBFactory,private database='omnisign-local-calibrations'){}
 private open(){if(this.db)return this.db;const opening=new Promise<IDBDatabase>((resolve,reject)=>{const factory=this.factory??globalThis.indexedDB;if(!factory){reject(Error('IndexedDB unavailable'));return}const r=factory.open(this.database,1);let blocked=false;r.onupgradeneeded=()=>r.result.createObjectStore('calibrations',{keyPath:'id'});r.onerror=()=>reject(r.error??Error('calibration-storage-open-failed'));r.onblocked=()=>{blocked=true;reject(Error('calibration-storage-blocked'))};r.onsuccess=()=>{if(blocked){r.result.close();return}const db=r.result;db.onversionchange=()=>{db.close();this.db=null};db.onclose=()=>{this.db=null};resolve(db)}});this.db=opening;void opening.catch(()=>{if(this.db===opening)this.db=null});return opening}
 private async transaction<T>(mode:IDBTransactionMode,work:(s:IDBObjectStore)=>IDBRequest<T>){const db=await this.open();return new Promise<T>((resolve,reject)=>{const t=db.transaction('calibrations',mode),r=work(t.objectStore('calibrations'));t.oncomplete=()=>resolve(r.result);t.onabort=t.onerror=()=>reject(t.error??r.error??Error('calibration-storage-transaction-failed'))})}
 async list(){const rows=await this.transaction('readonly',s=>s.getAll());return (rows as SavedCalibration[]).map(checkedCalibration).sort((a,b)=>b.savedAt.localeCompare(a.savedAt))}
 async put(row:SavedCalibration){await this.transaction('readwrite',s=>s.put(checkedCalibration(row)));shared.error=null;notifySaved()}
 /** Atomic optional visual enrichment: never resurrect deleted rows or overwrite models. */
 async addVisualMask(id:string,expected:HeadReference,mask:AlignmentMask){const db=await this.open();return new Promise<void>((resolve,reject)=>{const t=db.transaction('calibrations','readwrite'),store=t.objectStore('calibrations'),read=store.get(id);read.onsuccess=()=>{try{if(!read.result)return;const row=checkedCalibration(read.result),valid=checkedAlignmentMask(mask,row.reference.geometry);if(!valid||!sameContext(row.reference.context,expected.context)||row.reference.capturedAtMs!==expected.capturedAtMs)throw Error('visual-mask-reference-incompatible');if(!row.reference.visualMask)store.put(checkedCalibration({...row,reference:{...row.reference,visualMask:valid}}))}catch(error){t.abort();reject(error)}};t.oncomplete=()=>{notifySaved();resolve()};t.onabort=t.onerror=()=>reject(t.error??Error('visual-mask-storage-failed'))})}
 async remove(id:string){await this.transaction('readwrite',s=>s.delete(id));notifySaved()}
 async clear(){await this.transaction('readwrite',s=>s.clear());notifySaved()}
}
interface SavedServiceState {storage:SavedCalibrationStorage;error:string|null;listeners:Set<()=>void>;ids:WeakMap<CalibrationSession,string>}
const serviceKey=Symbol.for('omnisign.saved-calibration.service.v1')
const registry=globalThis as unknown as Record<symbol,SavedServiceState|undefined>
const shared=registry[serviceKey]??{storage:new SavedCalibrationStorage(),error:null,listeners:new Set<()=>void>(),ids:new WeakMap<CalibrationSession,string>()}
registry[serviceKey]=shared
Object.setPrototypeOf(shared.storage,SavedCalibrationStorage.prototype)
export const savedCalibrationError=()=>shared.error
export function calibrationSaveFailed(error:unknown){shared.error=error instanceof Error?error.message:String(error);notifySaved()}
const notifySaved=()=>shared.listeners.forEach(fn=>fn())
export const subscribeSaved=(fn:()=>void)=>{shared.listeners.add(fn);return()=>{shared.listeners.delete(fn)}}
export const savedCalibrations=shared.storage
