import { isFresh, type CaptureContext, type FaceObservation, type Landmark } from '../contracts'
import { FACE_ANCHORS, measureHead } from '../geometry/faceGeometry'

export type AnchorStatus = 'valid' | 'missing' | 'nonfinite' | 'out-of-frame'
export function classifyAnchor(point: Landmark | undefined): AnchorStatus {
  return !point ? 'missing' : ![point.x, point.y, point.z].every(Number.isFinite) ? 'nonfinite'
    : point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1 ? 'out-of-frame' : 'valid'
}
export function auditHeadLandmarks(observation: FaceObservation | null, context: CaptureContext | null, now: number, nativeWidth: number, nativeHeight: number) {
  const measurement = measureHead(observation, context, now)
  const fresh = !!observation && !!context && isFresh(observation, context, now)
  const nativeMatches = !!context && [nativeWidth, nativeHeight].every(value => Number.isSafeInteger(value) && value > 0) && context.width === nativeWidth && context.height === nativeHeight
  const anchors = Object.entries(FACE_ANCHORS).map(([name, index]) => {
    const point = fresh ? observation?.landmarks[index] : undefined, status = classifyAnchor(point)
    const finite = !!point && [point.x, point.y, point.z].every(Number.isFinite)
    const raw = point ? { x: point.x, y: point.y, z: point.z } : null
    const converted = finite && context ? { x: point.x * context.width, y: point.y * context.height } : null
    const native = converted && [converted.x, converted.y].every(Number.isFinite) ? converted : null
    return { name, index, status, raw, native }
  })
  const chin = anchors.find(anchor => anchor.index === 152)!
  const reason = !nativeMatches && observation ? 'native-video-context-dimension-mismatch' : measurement.reason
  const origin = !fresh || !observation?.landmarks.length ? 'unavailable'
    : !nativeMatches ? 'native-video-context-dimension-mismatch'
      : chin.status === 'out-of-frame' ? 'raw-normalized-out-of-frame'
        : chin.status === 'nonfinite' ? 'raw-nonfinite' : measurement.valid ? 'valid' : 'other-head-validation'
  const pixelOutside = !!chin.native && !!context && (chin.native.x < 0 || chin.native.x > context.width || chin.native.y < 0 || chin.native.y > context.height)
  const direction = chin.raw && chin.status === 'out-of-frame' ? [chin.raw.x < 0 && 'left', chin.raw.x > 1 && 'right', chin.raw.y < 0 && 'above', chin.raw.y > 1 && 'below'].filter(Boolean).join(', ') : null
  return { anchors, chin, fresh, nativeMatches, headValid: measurement.valid && nativeMatches, reason, origin, direction,
    conversionAgrees: chin.native ? pixelOutside === (chin.status === 'out-of-frame') : null,
    sourceModelId: observation?.context.landmarkModel ?? null,
    frame: observation ? { sessionId: observation.context.sessionId, revision: observation.context.revision, frameId: observation.frameId, timestampMs: observation.timestampMs } : null }
}

type Fit = 'fill' | 'contain' | 'cover' | 'none' | 'scale-down'
/** CSS replaced-element geometry. No landmark clamping or inference-coordinate mutation. */
export function previewTransform(nativeWidth: number, nativeHeight: number, boxWidth: number, boxHeight: number, fit: string, position = '50% 50%', mirrored = false) {
  const fail = (reason: string) => ({ valid: false as const, reason })
  if (![nativeWidth, nativeHeight, boxWidth, boxHeight].every(value => Number.isFinite(value) && value > 0)) return fail('invalid-preview-dimensions')
  if (!['fill', 'contain', 'cover', 'none', 'scale-down'].includes(fit)) return fail('unsupported-object-fit')
  let scaleX = boxWidth / nativeWidth, scaleY = boxHeight / nativeHeight
  if (fit !== 'fill') {
    const contain = Math.min(scaleX, scaleY)
    const scale = (fit as Fit) === 'contain' ? contain : fit === 'cover' ? Math.max(scaleX, scaleY) : fit === 'scale-down' ? Math.min(1, contain) : 1
    scaleX = scaleY = scale
  }
  let tokens = position.trim().split(/\s+/)
  if (tokens.length === 1) tokens = /^(top|bottom)$/.test(tokens[0]) ? ['50%', tokens[0]] : [tokens[0], '50%']
  if (tokens.length !== 2) return fail('unsupported-object-position')
  if (/^(top|bottom)$/.test(tokens[0]) && /^(left|right|center)$/.test(tokens[1])) tokens = [tokens[1], tokens[0]]
  const offset = (token: string, free: number, axis: 'x' | 'y') => {
    if (token === 'center') return free / 2
    if (token === (axis === 'x' ? 'left' : 'top')) return 0
    if (token === (axis === 'x' ? 'right' : 'bottom')) return free
    if (/^-?(?:\d+\.?\d*|\.\d+)%$/.test(token)) return free * Number.parseFloat(token) / 100
    if (/^-?(?:\d+\.?\d*|\.\d+)px$/.test(token) || token === '0') return Number.parseFloat(token)
    return NaN
  }
  const renderedWidth = nativeWidth * scaleX, renderedHeight = nativeHeight * scaleY
  const left = offset(tokens[0], boxWidth - renderedWidth, 'x'), top = offset(tokens[1], boxHeight - renderedHeight, 'y')
  if (![left, top].every(Number.isFinite)) return fail('unsupported-object-position')
  return { valid: true as const, scaleX, scaleY, left, top, renderedWidth, renderedHeight, boxWidth, boxHeight, mirrored }
}
export function mapNativeToPreview(point: { x: number; y: number }, transform: ReturnType<typeof previewTransform>) {
  if (!transform.valid || ![point.x, point.y].every(Number.isFinite)) return null
  const x = transform.left + point.x * transform.scaleX, y = transform.top + point.y * transform.scaleY
  return { x: transform.mirrored ? transform.boxWidth - x : x, y,
    visible: x >= 0 && x <= transform.boxWidth && y >= 0 && y <= transform.boxHeight }
}

export class LandmarkAuditCounts {
  private sessionId: number | null = null
  private seenFrame = -1
  private totals = { observations: 0, headValid: 0, headInvalid: 0, chinValid: 0, chinInvalid: 0, recoveries: 0 }
  private reasons: Record<string, number> = {}
  private previousValid: boolean | null = null
  observe(audit: ReturnType<typeof auditHeadLandmarks>) {
    const frame = audit.frame
    if (!frame || !audit.fresh || !audit.nativeMatches || !Number.isSafeInteger(frame.frameId) || frame.frameId < 0) return false
    if (frame.sessionId !== this.sessionId) { this.sessionId = frame.sessionId; this.seenFrame = -1; this.totals = { observations: 0, headValid: 0, headInvalid: 0, chinValid: 0, chinInvalid: 0, recoveries: 0 }; this.reasons = {}; this.previousValid = null }
    if (frame.frameId <= this.seenFrame) return false
    this.seenFrame = frame.frameId; this.totals.observations++
    this.totals[audit.headValid ? 'headValid' : 'headInvalid']++
    this.totals[audit.chin.status === 'valid' ? 'chinValid' : 'chinInvalid']++
    if (this.previousValid === false && audit.headValid) this.totals.recoveries++
    this.previousValid = audit.headValid
    if (audit.reason) this.reasons[audit.reason] = (this.reasons[audit.reason] ?? 0) + 1
    return true
  }
  summary() { return { sessionId: this.sessionId, ...this.totals, reasons: { ...this.reasons } } }
}
/** Summary allowlist deliberately excludes raw/native/preview coordinate values. */
export function landmarkDebugReport(audit: ReturnType<typeof auditHeadLandmarks>, counts: LandmarkAuditCounts, metadata: {
  width: number; height: number; mirrored: boolean; fit: string; position: string; overlayAvailable: boolean; overlayReason: string | null
}) {
  return JSON.stringify({ schema: 'omnisign.head.landmark-debug.report.v1', counts: counts.summary(), headValid: audit.headValid,
    reason: audit.reason, origin: audit.origin, chinStatus: audit.chin.status, outsideDirection: audit.direction,
    conversionAgrees: audit.conversionAgrees, fresh: audit.fresh, nativeDimensionsMatch: audit.nativeMatches,
    sourceModelId: audit.sourceModelId, sourceFrame: audit.frame,
    anchorStatuses: audit.anchors.map(anchor => ({ index: anchor.index, status: anchor.status })), preview: metadata,
    interpretation: 'Summary only. Coordinates are temporary onscreen values. Physical chin visibility and estimator behavior require direct developer verification.' }, null, 2)
}
