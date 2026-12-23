import { GazeHeadValidation } from './gazeHeadValidation'
import type { CalibrationSession } from '../calibration/session'
import type { ValidationModels } from '../calibration/independentValidation'
import type { ViewportContext } from '../coordinates/contracts'
import type { CaptureContext } from '../contracts'
import type { UnifiedFeatures } from '../features/unifiedFeatures'
import type { ChinStatus, HeadProtocol } from './gazeHeadProtocol'
import type { TrainingStrategy } from '../calibration/trainingStrategies'
import { FeatureShiftAudit } from '../diagnostics/featureShiftAudit'
import { completedRegressionData } from '../regression/dataset'

export class StrategyValidation extends GazeHeadValidation {
  private others: { strategy: string; controller: GazeHeadValidation; audit: FeatureShiftAudit }[] = []
  private primaryAudit: FeatureShiftAudit
  constructor(training: CalibrationSession, models: ValidationModels, viewport: ViewportContext, protocol: HeadProtocol, now: number,
    private primary: TrainingStrategy, sets: Partial<Record<TrainingStrategy, ValidationModels>>) {
    const audit = new FeatureShiftAudit(completedRegressionData(training, viewport, primary).samples, models)
    super(training, models, viewport, protocol, now, {}, (features, predictions) => audit.observe(features, { eyeOnly: !!predictions.eyeOnly, eyeRotation: !!predictions.eyeRotation, full: !!predictions.full, ...(models.interaction ? { interaction: !!predictions.interaction } : {}) }, predictions))
    this.primaryAudit = audit
    for (const [strategy, other] of Object.entries(sets)) if (strategy !== primary && other) {
      const monitor = new FeatureShiftAudit(completedRegressionData(training, viewport, strategy as TrainingStrategy).samples, other)
      const controller = new GazeHeadValidation(training, other, viewport, protocol, now, {}, (features, predictions) => monitor.observe(features, { eyeOnly: !!predictions.eyeOnly, eyeRotation: !!predictions.eyeRotation, full: !!predictions.full, ...(other.interaction ? { interaction: !!predictions.interaction } : {}) }, predictions))
      this.others.push({ strategy, controller, audit: monitor })
    }
  }
  override checkContext(viewport: ViewportContext, context: CaptureContext | null, referenceId: string | null, running: boolean, now: number) { this.others?.forEach(row => row.controller.checkContext(viewport, context, referenceId, running, now)); super.checkContext(viewport, context, referenceId, running, now); if (this.phase === 'invalidated') this.clearAudits() }
  override confirmAction(now: number, confirmed: boolean) { const result = super.confirmAction(now, confirmed); this.others.forEach(row => row.controller.confirmAction(now, confirmed)); return result }
  override confirmObservedAction(features: UnifiedFeatures, now: number) { const result = super.confirmObservedAction(features, now); this.others.forEach(row => row.controller.confirmObservedAction(features, now)); return result }
  override painted(now: number, token = this.presentationToken) { super.painted(now, token); this.others.forEach(row => row.controller.painted(now, token)) }
  override tick(now: number) { super.tick(now); this.others.forEach(row => row.controller.tick(now)) }
  override observe(features: UnifiedFeatures, chin: ChinStatus, now: number, conditionEligible = true) { super.observe(features, chin, now, conditionEligible); this.others.forEach(row => row.controller.observe(features, chin, now, conditionEligible)); if (this.phase === 'invalidated') this.clearAudits() }
  override next(now: number) { super.next(now); this.others.forEach(row => row.controller.next(now)) }
  override retry(now: number) { super.retry(now); this.others.forEach(row => row.controller.retry(now)) }
  override pause(now: number) { super.pause(now); this.others.forEach(row => row.controller.pause(now)) }
  override resume(now: number) { super.resume(now); this.others.forEach(row => row.controller.resume(now)) }
  private clearAudits() { this.primaryAudit?.clear(); this.others?.forEach(row => row.audit.clear()) }
  override cancel(now: number) { this.others?.forEach(row => row.controller.cancel(now)); super.cancel(now); this.clearAudits() }
  override fail(now: number, reason: string) { this.others?.forEach(row => row.controller.fail(now, reason)); super.fail(now, reason); this.clearAudits() }
  override report() {
    const base = super.report(), primary = { strategy: this.primary, metrics: base.profiles, perCondition: base.perCondition, featureShift: this.primaryAudit.report() }
    const strategies = [primary, ...this.others.map(row => { const report = row.controller.summaryReport(); return { strategy: row.strategy, metrics: report.profiles, perCondition: report.perCondition, featureShift: row.audit.report() } })]
    return { ...base, trainingStrategyComparison: strategies,
      sharedComparisonStatus: this.others.every(row => this.primaryAudit.sameCommonFrames(row.audit)) && strategies.every(row => row.metrics.length === primary.metrics.length && row.metrics.every((model, i) => model.commonFrameMetrics?.observations === primary.metrics[i]?.commonFrameMetrics?.observations)) ? 'identical-common-frame-identities-across-strategies' : 'inconclusive-strategy-availability-mismatch',
      researchInterpretation: 'All fitted strategies were frozen before the same validation frames. Each strategy compares its declared frozen A/B/C and optional D models on its exact common cohort; numerical failures can make cross-strategy cohorts differ, so mismatched counts are inconclusive. Feature-shift audits include all measured attempts, not only retained windows. These summaries never tune weights, lambda, timing or corrections.' }
  }
}
