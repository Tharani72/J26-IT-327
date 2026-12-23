import type {SavedCalibration} from './savedCalibration'
import type {ResearchSession} from '../research/results'
import type {DevelopmentSelection} from '../regression/modelSelection'

/** Reads ORIGINAL development evidence only. Independent checks never enter this
 * review/ranking and missing history is never reconstructed from coefficients. */
export function savedDevelopmentReview(saved:SavedCalibration,sessions:readonly ResearchSession[]){
 const source=sessions.find(row=>row.sessionId===saved.trainingSessionId)
 const selection=source?.reports.filter(row=>row.kind==='model-selection').map(row=>row.data as unknown as DevelopmentSelection).find(row=>!!row&&Array.isArray(row.candidates)&&row.schema==='omnisign.gaze.development-selection.v1'&&row.sessionId===saved.trainingSessionId&&row.independentValidationUsedForSelection===false&&row.identicalDevelopmentFolds===true&&row.selectedProfile===saved.selected)
 const candidates=selection?.candidates.filter(row=>!!row&&['eyeOnly','eyeRotation','full','interaction'].includes(row.profile)&&row.modelId===saved.models[row.profile]?.id).map(row=>({profile:row.profile,eligible:row.eligible,meanErrorCssPx:row.meanErrorCssPx,p90ErrorCssPx:row.p90ErrorCssPx,observations:row.observations,foldCount:row.foldCount,reason:row.reason}))??[]
 return {schema:'omnisign.saved-development-review.v1',trainingSessionId:saved.trainingSessionId,selectedProfile:saved.selected,available:candidates.length>0,candidates,policy:saved.development.policy,independentValidationUsedForSelection:false,reason:candidates.length?'Original grouped-development summary, matched to saved model IDs.':'Original numerical development results are unavailable in the retained history. The saved record contains the selection policy, not recoverable fold scores. No alternative is inferred from independent validation.'}
}
