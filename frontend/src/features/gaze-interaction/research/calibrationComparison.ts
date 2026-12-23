const cameraKeys=new Map<string,string>()
export function comparisonCameraKey(device:string){let key=cameraKeys.get(device);if(!key){key=crypto.randomUUID();cameraKeys.set(device,key)}return key}
import type {ResearchSession} from './results'
/** Compare independently collected runs; never tune/rank models from final tests. */
export function calibrationComparison(sessions:readonly ResearchSession[]){
 const rows=sessions.flatMap(session=>{const protocol=(session.reports.find(r=>(r.data as any)?.schema==='omnisign.modular-calibration.summary.v1')??session.reports.find(r=>(r.data as any)?.strategy?.id))?.data as any
  const selection=[...session.reports].reverse().find(r=>r.kind==='model-selection')?.data as any
  const validation=[...session.reports].reverse().find(r=>r.kind==='head-validation'&&(r.data as any)?.schema==='omnisign.gaze.head-movement-validation.v1'&&(r.data as any)?.status==='completed')?.data as any
  const quality=[...session.reports].reverse().find(r=>r.kind==='quality-check'&&typeof (r.data as any)?.activationAllowed==='boolean')?.data as any
  const metrics=validation?.profiles?.find((r:any)=>r.profile===selection?.selectedProfile)?.commonFrameMetrics
  if(!protocol)return []
  return [{sessionId:session.sessionId,strategyId:protocol.strategy?.id??'moving-butterfly-v2',status:session.workflowStatus,recordedConditions:protocol.conditions??null,calibrationRevision:!!protocol.parentTrainingSessionId,selectedModel:selection?.selectedProfile??null,elapsedMs:protocol.timing?.elapsedMs??null,accepted:protocol.coverage?.cells?.reduce((n:number,c:any)=>n+c.acceptedCount,0)??null,meanErrorCssPx:metrics?.meanErrorCssPx??null,medianErrorCssPx:metrics?.medianErrorCssPx??null,p90ErrorCssPx:metrics?.p90ErrorCssPx??null,outOfBoundsRate:metrics?.outOfBoundsRate??null,accuracyActivationAllowed:quality?.activationAllowed??false,finalEvaluationAvailable:!!metrics}]
 })
 return {schema:'omnisign.calibration-method-comparison.v1',rows,comparability:rows.length<2?'insufficient-method-runs':rows.some(r=>!r.recordedConditions)?'inconclusive-missing-settings':new Set(rows.map(r=>JSON.stringify(r.recordedConditions))).size===1?'same-recorded-configuration; order/fatigue still require study control':'inconclusive-settings-differ; do not infer superiority',interpretation:'Separate frozen-model runs, not identical physical observations. Counterbalance A/B/C order, record rest/fatigue/practice, keep camera/viewport/model rules fixed. No automated superiority claim or default switch. Missing independent results remain unavailable.'}
}
