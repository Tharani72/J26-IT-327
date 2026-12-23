import type { CalibrationSample } from '../calibration/session'
import type { CaptureContext } from '../contracts'
import type { Point2, ViewportContext } from '../coordinates/contracts'
import type { FeatureProfile } from '../features/featureSchema'
import type { RidgeParameters } from './ridgeMath'
import type { RegressionProfile } from './interactionFeatures'
import { INTERACTION_MODEL_SCHEMA, INTERACTION_TRANSFORM_SCHEMA } from './interactionFeatures'
export const REGRESSION_MODEL_SCHEMA = 'omnisign.gaze.regression.model.v1' as const
export const RIDGE_DEFAULT_LAMBDA = .01
export const REGRESSION_PROFILES = ['eyeOnly', 'eyeRotation', 'full'] as const
export interface RegressionContext {
  readonly calibrationSessionId: string; readonly viewport: ViewportContext; readonly capture: CaptureContext
  readonly referenceId: string; readonly componentSchemas: CalibrationSample['metadata']['componentSchemas']
}
export interface RegressionDataset {
  readonly context: RegressionContext; readonly samples: readonly CalibrationSample[]
  readonly sourceCount: number; readonly excludedCount: number; readonly trainingStrategy?: string
  readonly selectionAudit?: { readonly eligibleBeforeBalancing: number; readonly commonCohortExcluded: number; readonly exclusionReasons: Readonly<Record<string, number>> }
}
export interface RegressionModel {
  readonly schema: typeof REGRESSION_MODEL_SCHEMA | typeof INTERACTION_MODEL_SCHEMA; readonly id: string; readonly profile: RegressionProfile
  readonly transformation?: typeof INTERACTION_TRANSFORM_SCHEMA
  readonly featureSchema: string; readonly order: readonly string[]; readonly context: RegressionContext
  readonly trainingSamples: number; readonly trainingTargets: number; readonly parameters: RidgeParameters
  readonly regularization: { readonly lambda: number; readonly objective: 'mean-squared-error-plus-lambda-l2'; readonly interceptPenalized: false }
  readonly solver: 'augmented-householder-qr'; readonly fitStatus: 'fitted'; readonly failureReason: null; readonly createdAtMs: number
}
export type FitOutcome = { readonly status: 'fitted'; readonly model: RegressionModel; readonly reason: null }
  | { readonly status: 'failed'; readonly model: null; readonly reason: string }
export interface PredictionRow { readonly targetId: string; readonly expected: Point2; readonly predicted: Point2 }
export interface ErrorMetrics {
  readonly sampleCount: number; readonly targetCount: number; readonly meanEuclideanNormalized: number
  readonly rmseXNormalized: number; readonly rmseYNormalized: number
  readonly meanEuclideanCssPx: number; readonly medianEuclideanCssPx: number; readonly p90EuclideanCssPx: number
  readonly outOfBoundsCount: number
}
export interface Evaluation {
  readonly status: 'available' | 'unavailable'; readonly reason: string | null; readonly metrics: ErrorMetrics | null
  readonly perTarget: readonly { readonly targetId: string; readonly expected: Point2; readonly meanPredicted: Point2; readonly metrics: ErrorMetrics }[]
  readonly folds: readonly { readonly heldOutTarget: string; readonly trainingTargets: readonly string[]; readonly trainingSamples: number; readonly validationSamples: number }[]
}
export interface ProfileEvaluation {
  readonly fit: FitOutcome; readonly training: Evaluation; readonly heldOut: Evaluation
  readonly timing?: { readonly fitMs: number; readonly trainingEvaluationMs: number; readonly groupedEvaluationMs: number }
}
export interface ModelComparison {
  readonly status: 'ready' | 'failed'; readonly reason: string | null; readonly sessionId: string
  readonly sourceSamples: number; readonly commonSamples: number; readonly excludedSamples: number; readonly distinctTargets: number
  readonly lambda: number
  readonly profiles: Readonly<Record<FeatureProfile, ProfileEvaluation> & Partial<Record<'interaction', ProfileEvaluation>>> | null
}
