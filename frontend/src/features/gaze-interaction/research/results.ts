import { GAZE_FEATURE_ORDER } from '../features/featureSchema'
import { IndexedReportStorage, type ReportStorage } from './reportStorage'
import type { CalibrationSession } from '../calibration/session'

export type ResultKind = 'cursor-runtime' | 'picture-accuracy' | 'picture-selection' | 'interaction' | 'head-movement-diagnostic' | 'model-selection' | 'quality-check' | 'calibration' | 'training-coverage' | 'training-counts' | 'model-fitting' | 'strategy-comparison' | 'independent-validation' | 'head-validation'
export type ModelValidity = 'not-fitted' | 'compatible-active' | 'fitting' | 'invalidated' | 'cleared' | 'closed'
type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }
export interface ResearchResult { readonly schema: 'omnisign.research.operation.v1'; readonly id: string; readonly kind: ResultKind; readonly capturedAt: string; readonly data: Json }
export type CompletionStatus = 'completed' | 'incomplete' | 'failed' | 'cancelled' | 'interrupted'
export interface ResearchSession { readonly schema: 'omnisign.research.session.v2'; readonly createdAt: string; readonly updatedAt: string; readonly workflowStatus: CompletionStatus; readonly sessionId: string; readonly method: string; readonly completionStatus: CompletionStatus; readonly modelValidity: ModelValidity; readonly validityReason: string; readonly reports: readonly ResearchResult[] }
const empty: readonly ResearchSession[] = Object.freeze([])
/** JSON summaries only. Never give this module collectors, fitted models or input features. */
export function immutableSummary(value: unknown): Json {
  const json = JSON.stringify(value, (key, item) => {
    if (key === 'name' && !(typeof item === 'string' && (GAZE_FEATURE_ORDER as readonly string[]).includes(item))) throw new Error('research-report-private-field:name')
    if (key === 'features' && !(Array.isArray(item) && item.every(row => row && typeof row === 'object' && (GAZE_FEATURE_ORDER as readonly string[]).includes(row.name)))) throw new Error('research-report-private-field:features')
    if (/^(landmarks|frames|cameraFrames|images|vector|vectors|candidateValues|parameters|coefficients.*|eyeFeatures|headReference|faceGeometry|childName|learnerName|email|phone|address|dateOfBirth|image|video|x|y|z|raw|predictions|trajectory|errors|normalizedErrors)$/i.test(key)) throw new Error(`research-report-private-field:${key}`)
    if (['samples', 'observations'].includes(key) && item !== null && typeof item === 'object') throw new Error(`research-report-private-field:${key}`)
    if (typeof item === 'number' && !Number.isFinite(item)) throw new Error('research-report-nonfinite-number')
    if (Array.isArray(item) && item.length && item.every(v => typeof v === 'number') && key !== 'temporalQuartiles') throw new Error(`research-report-numerical-vector:${key}`)
    return item
  })
  if (!json) throw new Error('research-report-empty')
  const freeze = (data: Json): Json => { if (data && typeof data === 'object') { Object.values(data).forEach(freeze); Object.freeze(data) } return data }
  return freeze(JSON.parse(json) as Json)
}
export function calibrationResult(session: CalibrationSession) {
  const s = session.summary()
  if (s.status !== 'completed') throw new Error('research-calibration-not-completed')
  return { strategy:session.strategyMetadata??null,adaptive: s.adaptive, schema: 'omnisign.research.calibration-summary.v1', sessionId: s.sessionId, method: s.method, status: s.status, protocolVariant: s.adaptive?.protocol ?? (session.method === 'continuousHeadAware' ? session.pathVersion : null), timingAudit: s.timingAudit, requiredProfile: s.requiredProfile,
    completedTargets: s.completedTargets, totalTargets: s.totalTargets, elapsedMs: s.elapsedMs,
    acceptedObservations: s.acceptedObservations, rejectedObservations: s.rejectedObservations, profileCounts: s.profileCounts,
    rejectionReasons: s.rejectionReasons, rejectionDetails: s.rejectionDetails, historicalCollection: s.historicalCollection,
    retainedTrainingSamplesAtCompletion: s.retainedTrainingSamples,
    targets: s.targets.map(t => ({ targetId: t.targetId, accepted: t.accepted, rejected: t.rejected, completed: t.completed, retries: t.retries, coverageMs: t.coverageMs })),
    interpretation: 'Immutable historical counts at completion, not currently retained biometric samples or usable models. Intended fixation was not verified.' }
}
export function calibrationProgress(session: CalibrationSession) {
  const s = session.summary()
  return { adaptive: s.adaptive, schema: 'omnisign.research.calibration-progress.v1', sessionId: s.sessionId, method: s.method, status: s.status,
    completedTargets: s.completedTargets, totalTargets: s.totalTargets, elapsedMs: s.elapsedMs,
    historicalCollection: s.historicalCollection, retainedTrainingSampleCount: s.retainedTrainingSamples,
    rejectionReasons: s.rejectionReasons, rejectionDetails: s.rejectionDetails,
    reason: session.reason, interpretation: 'Incomplete historical summary only; no retained training data or usable model is saved.' }
}
export class ResearchResultsStore {
  private rows = empty
  private listeners = new Set<() => void>()
  private deleted = new Set<string>()
  private clearedBeforeRestore = false
  private pending = 0
  private storageState = Object.freeze({ state: 'memory' as 'memory' | 'loading' | 'saving' | 'saved' | 'error', error: null as string | null })
  private queue: Promise<void> = Promise.resolve()
  private failure: string | null = null
  readonly ready: Promise<void>
  constructor(private storage?: ReportStorage) {
    this.ready = storage ? this.restore() : Promise.resolve()
  }
  readonly snapshot = () => this.rows
  readonly storageSnapshot = () => this.storageState
  readonly subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private notify() { this.listeners.forEach(fn => fn()) }
  private state(state: typeof this.storageState.state, error: string | null = null) { this.storageState = Object.freeze({ state, error }); this.notify() }
  private async restore() {
    this.state('loading')
    try {
      const loaded = await this.storage!.load()
      const restored = loaded.map(row => {
        if (row.schema !== 'omnisign.research.session.v2' || typeof row.sessionId !== 'string' || !Array.isArray(row.reports)
          || !['completed', 'incomplete', 'failed', 'cancelled', 'interrupted'].includes(row.completionStatus)
          || typeof row.method !== 'string' || !['completed', 'incomplete', 'failed', 'cancelled', 'interrupted'].includes(row.workflowStatus)
          || !row.reports.every(report => report.schema === 'omnisign.research.operation.v1' && typeof report.id === 'string' && Number.isFinite(Date.parse(report.capturedAt)))
          || !Number.isFinite(Date.parse(row.createdAt)) || !Number.isFinite(Date.parse(row.updatedAt))) throw new Error('saved-report-schema-invalid')
        // Revalidate untrusted stored data. Historical summaries never restore models.
        const safe = immutableSummary(row) as unknown as ResearchSession
        const reports = safe.reports.map(report => {
          const data = report.data && typeof report.data === 'object' && !Array.isArray(report.data) ? report.data as Record<string, Json> : null
          if (!['head-validation', 'independent-validation', 'interaction', 'picture-selection', 'picture-accuracy'].includes(report.kind) || typeof data?.status !== 'string'
            || ['completed', 'failed', 'cancelled', 'invalidated', 'interrupted', 'insufficient-quality'].includes(data.status)) return report
          // Pagehide writes are best-effort. A restored controller cannot resume;
          // retain its actual checkpoint metrics and mark the unfinished operation.
          return Object.freeze({ ...report, data: immutableSummary({ ...data, status: 'interrupted', interruptedFromStatus: data.status,
            reason: data.reason ?? 'browser-session-ended-before-independent-completion' }) })
        })
        return Object.freeze({ ...safe, modelValidity: 'closed' as const, validityReason: 'Historical report restored; no model coefficients or active model were restored.',
          reports: Object.freeze(reports),
          workflowStatus: safe.workflowStatus === 'incomplete' ? 'interrupted' as const : safe.workflowStatus,
          completionStatus: safe.completionStatus === 'incomplete' ? 'interrupted' as const : safe.completionStatus })
      })
      this.publish([...restored.filter(row => !this.clearedBeforeRestore && !this.rows.some(current => current.sessionId === row.sessionId) && !this.deleted.has(row.sessionId)), ...this.rows])
      this.state(this.pending ? 'saving' : 'saved')
    } catch (error) { this.failure = error instanceof Error ? error.message : 'report-storage-read-failed'; this.state('error', this.failure) }
  }
  private publish(rows: readonly ResearchSession[]) { this.rows = Object.freeze([...rows]); this.notify() }
  private persist(operation: () => Promise<void>) {
    if (!this.storage) return
    this.pending++
    if (!this.failure) this.state('saving')
    this.queue = this.queue.then(() => this.ready).then(operation).then(() => { this.pending--; this.state(this.failure ? 'error' : this.pending ? 'saving' : 'saved', this.failure) }, error => { this.pending--; this.failure = error instanceof Error ? error.message : 'report-storage-write-failed'; this.state('error', this.failure) })
  }
  async flush() { for (;;) { const queue = this.queue; await queue; if (queue === this.queue) return } }
  retry() { if (!this.storage) return; this.failure = null; this.state('saving'); this.persist(async () => { await this.restore(); if (this.failure) throw new Error(this.failure); for (const id of this.deleted) await this.storage!.remove(id); for (const row of this.rows) await this.storage!.put(row) }) }
  record(sessionId: string, method: string, kind: ResultKind, operationId: string, payload: unknown) {
    const data = immutableSummary(payload), old = this.rows.find(row => row.sessionId === sessionId)
    const id = `${sessionId}:${kind}:${kind === 'calibration' ? 'summary' : operationId}`, previous = old?.reports.find(row => row.id === id)
    if (previous && JSON.stringify(previous.data) === JSON.stringify(data)) return
    const now = new Date().toISOString(), status = (data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, Json> : {}).status
    const calibrationComplete = ['calibration', 'head-movement-diagnostic', 'interaction', 'picture-selection', 'picture-accuracy'].includes(kind) && status === 'completed' || old?.completionStatus === 'completed'
    const completionStatus: CompletionStatus = calibrationComplete ? 'completed' : status === 'cancelled' ? 'cancelled' : status === 'invalidated' || status === 'interrupted' ? 'interrupted' : status === 'insufficient-quality' || status === 'failed' ? 'failed' : 'incomplete'
    const workflowStatus: CompletionStatus = kind === 'cursor-runtime' ? old?.workflowStatus ?? 'incomplete' : status === 'failed' || status === 'insufficient-quality' ? 'failed' : status === 'cancelled' ? 'cancelled' : status === 'invalidated' || status === 'interrupted' ? 'interrupted' : ['head-validation', 'independent-validation', 'head-movement-diagnostic', 'interaction', 'picture-selection', 'picture-accuracy'].includes(kind) ? status === 'completed' ? 'completed' : 'incomplete' : kind === 'model-fitting' ? 'incomplete' : old?.workflowStatus ?? 'incomplete'
    const row: ResearchSession = Object.freeze({ schema: 'omnisign.research.session.v2', createdAt: old?.createdAt ?? now, updatedAt: now, sessionId, method, completionStatus, workflowStatus,
      modelValidity: old?.modelValidity ?? 'not-fitted', validityReason: old?.validityReason ?? 'No successful fit recorded.',
      reports: Object.freeze([...(old?.reports ?? []).filter(report => report.id !== id), Object.freeze({ schema: 'omnisign.research.operation.v1' as const, id, kind, capturedAt: now, data })]) })
    this.deleted.delete(sessionId); this.publish([...this.rows.filter(item => item.sessionId !== sessionId), row])
    this.persist(() => this.storage!.put(row))
  }
  checkpoint(sessionId: string, method: string, kind: ResultKind, operationId: string, payload: unknown) {
    if (this.deleted.has(sessionId)) return
    const id = `${sessionId}:${kind}:${kind === 'calibration' ? 'summary' : operationId}`
    const previous = this.rows.find(row => row.sessionId === sessionId)?.reports.find(report => report.id === id)?.data
    // Completed research observations are immutable history. Context changes
    // update model validity, never replace those metrics with a cleared window.
    if (previous && typeof previous === 'object' && !Array.isArray(previous) && (previous as { readonly [key: string]: Json }).status === 'completed') return
    this.record(sessionId, method, kind, operationId, payload)
  }
  progress(session: CalibrationSession, closing = false) {
    if (this.deleted.has(session.id)) return
    const old = this.rows.find(row => row.sessionId === session.id)
    if (old?.completionStatus === 'completed') {
      if (closing && old.workflowStatus === 'incomplete') this.update(session.id, { workflowStatus: 'interrupted' })
      return
    }
    const data = calibrationProgress(session)
    this.record(session.id, session.method, 'calibration', 'progress', { ...data, status: closing && !['completed', 'cancelled', 'invalidated', 'insufficient-quality'].includes(data.status) ? 'invalidated' : data.status })
    if (closing) this.validity(session.id, 'closed', 'Surface closed; summary only, no model restored.')
  }
  private update(id: string, patch: Partial<ResearchSession>) {
    const old = this.rows.find(row => row.sessionId === id); if (!old) return
    const row = Object.freeze({ ...old, ...patch, updatedAt: new Date().toISOString() })
    this.publish(this.rows.map(item => item.sessionId === id ? row : item)); this.persist(() => this.storage!.put(row))
  }
  validity(sessionId: string, modelValidity: ModelValidity, validityReason: string) {
    if (!this.rows.some(row => row.sessionId === sessionId && (row.modelValidity !== modelValidity || row.validityReason !== validityReason))) return
    this.update(sessionId, { modelValidity, validityReason })
  }
  remove(id: string) { this.deleted.add(id); this.publish(this.rows.filter(row => row.sessionId !== id)); this.persist(() => this.storage!.remove(id)) }
  clear() { this.clearedBeforeRestore = true; this.rows.forEach(row => this.deleted.add(row.sessionId)); this.publish(empty); this.persist(async () => { await this.storage!.clear(); this.failure = null }) }
  export(sessionId?: string) { return JSON.stringify({ schema: 'omnisign.research-results.v2', storage: 'Local IndexedDB summaries only; no models or raw biometric data.', interpretation: 'Historical results never authorize predictions or restore models. Missing operations are not reconstructed.', sessions: this.rows.filter(row => !sessionId || row.sessionId === sessionId) }, null, 2) }
}
// One summary publisher per document, including Vite's timestamped module URLs.
// This contains reports only and can never restore the live gaze engine.
const storeKey = Symbol.for('omnisign.research-results.v2')
const browserStores = globalThis as unknown as Record<symbol, ResearchResultsStore | undefined>
export const researchResults = typeof window !== 'undefined' && browserStores[storeKey] || new ResearchResultsStore(typeof indexedDB === 'undefined' ? undefined : new IndexedReportStorage())
if (typeof window !== 'undefined') browserStores[storeKey] = researchResults
