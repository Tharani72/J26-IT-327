import {acceptedCoverage} from './adaptiveCoverage'
import {CalibrationSession} from './session'
import {ModularCalibrationSession,type ModularStrategyId} from './modularSession'
import type {PoseDirections} from './continuousHead'
export const CALIBRATION_STRATEGIES=Object.freeze([
 {id:'moving-butterfly-v2' as const,label:'A — Existing moving butterfly',enabled:true,productionDefault:true},
 {id:'stationary-grid16-v1' as const,label:'B — Stationary 16-point baseline',enabled:true,productionDefault:false},
 {id:'attention-hybrid-v1' as const,label:'C — Attention-aware adaptive hybrid (experimental)',enabled:true,productionDefault:false},
])
export function createCalibrationStrategy(id:ModularStrategyId,options:{speed:number;delay:number;directions:PoseDirections;grid?:number},enabled:readonly ModularStrategyId[]=CALIBRATION_STRATEGIES.filter(s=>s.enabled).map(s=>s.id)){
 if(!enabled.includes(id))throw Error('calibration-strategy-disabled')
 if(id==='moving-butterfly-v2')return new CalibrationSession({strategyMetadata:{schema:'omnisign.calibration-strategy.v1',id,version:2},method:'continuousHeadAware',adaptiveNatural:true,profile:'full',speedPxPerSecond:options.speed,pursuitDelayMs:options.delay,directions:options.directions,pathVersion:'m01a-efficient'})
 return new ModularCalibrationSession(id,options.speed,options.delay,options.directions,options.grid??5)
}
export const automaticCalibration=(s:CalibrationSession)=>s.adaptiveNatural||!!s.strategyMetadata
export function calibrationStrategyDetails(s:CalibrationSession){if(!s.strategyMetadata)throw Error('comparison-strategy-metadata-required');return s instanceof ModularCalibrationSession?s.strategySummary():{schema:'omnisign.modular-calibration.summary.v1',strategy:{schema:'omnisign.calibration-strategy.v1',id:'moving-butterfly-v2',version:2},status:s.phase,coverage:acceptedCoverage(s.getCompletedSamples(),s.reuseNeutral),timing:{elapsedMs:s.summary().elapsedMs,nominalSpeedCssPx:s.motionSpeed,pursuitDelayMs:s.pursuitDelayMs},interpretation:'Unchanged existing moving protocol; no physical superiority implied.'}}
