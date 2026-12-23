import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { TrackingState } from '../contracts'
import { auditHeadLandmarks, LandmarkAuditCounts, landmarkDebugReport, mapNativeToPreview, previewTransform } from '../diagnostics/headLandmarkAudit'
import './headLandmarkDebug.css'

function readLayout(preview: HTMLDivElement | null, video: HTMLVideoElement | null) {
  if (!preview || !video) return null
  const css = getComputedStyle(video)
  const previewRect = preview.getBoundingClientRect(), videoRect = video.getBoundingClientRect()
  return { width: previewRect.width, height: previewRect.height, videoWidth: videoRect.width, videoHeight: videoRect.height,
    left: video.offsetLeft, top: video.offsetTop, nativeWidth: video.videoWidth, nativeHeight: video.videoHeight,
    fit: css.objectFit, position: css.objectPosition, transform: css.transform, previewTransform: getComputedStyle(preview).transform,
    supportedBox: [css.paddingLeft, css.paddingRight, css.paddingTop, css.paddingBottom, css.borderLeftWidth, css.borderTopWidth, css.borderRightWidth, css.borderBottomWidth].every(value => Number.parseFloat(value) === 0) }
}
export function HeadLandmarkDebug({ state, mirrored, previewRef, videoRef }: {
  state: TrackingState; mirrored: boolean; previewRef: RefObject<HTMLDivElement | null>; videoRef: RefObject<HTMLVideoElement | null>
}) {
  const [layout, setLayout] = useState(() => readLayout(previewRef.current, videoRef.current))
  const [counts] = useState(() => new LandmarkAuditCounts()), [, refresh] = useState(0)
  const [message, setMessage] = useState('')
  const alive = useRef(false)
  const read = () => {
    const next = readLayout(previewRef.current, videoRef.current)
    setLayout(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
  }
  useLayoutEffect(() => {
    const preview = previewRef.current, video = videoRef.current
    if (!preview || !video) return
    const resize = new ResizeObserver(read); resize.observe(preview); resize.observe(video)
    const mutation = new MutationObserver(read); mutation.observe(video, { attributes: true, attributeFilter: ['style', 'class'] })
    video.addEventListener('resize', read); read()
    return () => { resize.disconnect(); mutation.disconnect(); video.removeEventListener('resize', read) }
  }, [previewRef, videoRef])
  useLayoutEffect(read, [state.observation, mirrored])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const active = state.camera === 'on' && state.phase === 'tracking'
  const observation = active ? state.observation : null
  const audit = useMemo(() => auditHeadLandmarks(observation, observation?.context ?? null, performance.now(), layout?.nativeWidth ?? 0, layout?.nativeHeight ?? 0), [observation, layout?.nativeWidth, layout?.nativeHeight])
  useLayoutEffect(() => { if (counts.observe(audit)) refresh(value => value + 1) }, [counts, audit])
  const transform = layout ? previewTransform(layout.nativeWidth, layout.nativeHeight, layout.videoWidth, layout.videoHeight, layout.fit, layout.position, mirrored) : null
  // The preview's existing parent mirror also mirrors its children. Counter-transform
  // this SVG, then explicitly map mirrored positions once, keeping labels readable.
  const alignmentReason = !layout ? 'preview-not-mounted' : !audit.nativeMatches ? 'native-video-context-dimension-mismatch'
    : layout.previewTransform !== (mirrored ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none') ? 'unsupported-preview-transform'
    : layout.transform !== 'none' || !layout.supportedBox ? 'unsupported-video-transform-border-or-padding'
      : !transform?.valid ? transform?.reason ?? 'invalid-preview-layout' : null
  const mapped = audit.anchors.map(anchor => {
    const point = anchor.native && transform ? mapNativeToPreview(anchor.native, transform) : null
    return { ...anchor, point: point && layout ? { ...point, x: point.x + (mirrored ? layout.width - layout.left - layout.videoWidth : layout.left), y: point.y + layout.top } : null }
  })
  const finitePoints = audit.anchors.flatMap(anchor => anchor.native && [anchor.native.x, anchor.native.y].every(Number.isFinite) ? [anchor.native] : [])
  const width = observation?.context.width ?? 0, height = observation?.context.height ?? 0
  const minX = Math.min(0, ...finitePoints.map(point => point.x)), maxX = Math.max(width, ...finitePoints.map(point => point.x))
  const minY = Math.min(0, ...finitePoints.map(point => point.y)), maxY = Math.max(height, ...finitePoints.map(point => point.y))
  const margin = Math.max(maxX - minX, maxY - minY) * .1
  const mapAvailable = width > 0 && height > 0 && Number.isFinite(margin) && margin > 0 && [maxX - minX + 2 * margin, maxY - minY + 2 * margin].every(Number.isFinite)
  const summary = counts.summary(), format = (value: number | undefined) => value === undefined ? 'Unavailable' : Number.isFinite(value) ? value.toPrecision(7) : String(value)
  const boundaryStart = transform?.valid ? mapNativeToPreview({ x: 0, y: 0 }, transform) : null
  const boundaryEnd = transform?.valid ? mapNativeToPreview({ x: layout!.nativeWidth, y: layout!.nativeHeight }, transform) : null
  const overlay = layout && previewRef.current && <svg className="head-landmark-debug-overlay" aria-label="Head anchor overlay" role="img"
    viewBox={`0 0 ${layout.width || 1} ${layout.height || 1}`} preserveAspectRatio="none" style={{ transform: mirrored ? 'scaleX(-1)' : undefined }}>
    {!alignmentReason && boundaryStart && boundaryEnd && <rect data-native-frame-boundary="true" x={Math.min(boundaryStart.x, boundaryEnd.x) + (mirrored ? layout.width - layout.left - layout.videoWidth : layout.left)}
      y={Math.min(boundaryStart.y, boundaryEnd.y) + layout.top} width={Math.abs(boundaryEnd.x - boundaryStart.x)} height={Math.abs(boundaryEnd.y - boundaryStart.y)} fill="none" stroke="white" strokeDasharray="6 4" strokeWidth="2" />}
    {!alignmentReason && mapped.map(anchor => anchor.point && <g key={anchor.index}>
      <circle data-debug-anchor={anchor.index} cx={anchor.point.x} cy={anchor.point.y} r={anchor.index === 152 ? 8 : 4} fill={anchor.status === 'valid' ? anchor.index === 152 ? '#ffef00' : '#00ffff' : '#ff593f'} stroke="#111" strokeWidth="2" />
      <text x={anchor.point.x + 10} y={anchor.point.y - 8} fill="white" stroke="#111" strokeWidth=".4" fontSize="13">{anchor.index}</text>
    </g>)}
    <text x="8" y="20" fill="white" stroke="#111" strokeWidth=".3" fontSize="12">{alignmentReason ? `Overlay unavailable: ${alignmentReason}` : audit.chin.status === 'out-of-frame' ? `152 ${audit.direction} native image; true point is not clamped. See expanded map.` : '152 yellow; other head anchors cyan; native image boundary dashed.'}</text>
  </svg>
  return <section className="head-landmark-debug" aria-label="Head landmark debug">
    <h3>Head Landmark Debug — no calibration required</h3>
    <p>Reference-free head geometry validity: <output aria-label="Landmark debug head validity">{audit.headValid ? 'valid' : 'invalid/unavailable'}</output> · Reason: <output aria-label="Landmark debug reason">{audit.reason ?? 'none'}</output></p>
    <p>This checks the geometry required by head-position features. Relative features still need a compatible reference; this debug panel does not capture, reset or replace one.</p>
    <p>152 status: <output aria-label="Landmark 152 status">{audit.chin.status}</output> · Origin: <output aria-label="Landmark rejection origin">{audit.origin}</output> · Pixel/boundary agreement: {String(audit.conversionAgrees)}</p>
    <p>Raw SDK-copy normalized 152 X,Y,Z: <output aria-label="Raw landmark 152 coordinates">{audit.chin.raw ? `${format(audit.chin.raw.x)}, ${format(audit.chin.raw.y)}, ${format(audit.chin.raw.z)}` : 'Unavailable'}</output></p>
    <p>Native 152 X,Y pixels: <output aria-label="Native landmark 152 coordinates">{audit.chin.native ? `${format(audit.chin.native.x)}, ${format(audit.chin.native.y)}` : 'Unavailable'}</output>. Z is not used for 2D image bounds or physical distance.</p>
    <p>Native video: {layout?.nativeWidth ?? 0} × {layout?.nativeHeight ?? 0}; observation: {width} × {height}; matches {String(audit.nativeMatches)}. Preview: {layout?.width ?? 0} × {layout?.height ?? 0} CSS px; fit {layout?.fit ?? 'Unavailable'}, position {layout?.position ?? 'Unavailable'}, mirror {String(mirrored)}.</p>
    <p>Alignment: <output aria-label="Landmark overlay alignment">{alignmentReason ?? 'available'}</output>. Cropped/off-image markers may be clipped in the preview; the map below expands to show their true position.</p>
    <p>Current run: {summary.observations} distinct fresh dimension-matched observations, head valid {summary.headValid}, invalid {summary.headInvalid}, 152 valid {summary.chinValid}, invalid {summary.chinInvalid}, recoveries {summary.recoveries}. Counts reset on a new tracking session or closing this debug panel.</p>
    {!active && <p>Camera stopped. Current coordinates cleared; counters describe the last observed run.</p>}
    <table aria-label="Head geometry anchor diagnostics"><thead><tr><th>Anchor/index</th><th>Status</th><th>Normalized X,Y</th><th>Native pixels X,Y</th></tr></thead><tbody>
      {audit.anchors.map(anchor => <tr key={anchor.index}><th>{anchor.name}/{anchor.index}</th><td>{anchor.status}</td><td>{anchor.raw ? `${format(anchor.raw.x)}, ${format(anchor.raw.y)}` : 'Unavailable'}</td><td>{anchor.native ? `${format(anchor.native.x)}, ${format(anchor.native.y)}` : 'Unavailable'}</td></tr>)}
    </tbody></table>
    {mapAvailable && <svg className="head-native-map" role="img" aria-label="Expanded native image anchor map" viewBox={`${minX - margin} ${minY - margin} ${maxX - minX + margin * 2} ${maxY - minY + margin * 2}`}>
      <rect x="0" y="0" width={width} height={height} fill="#142c36" stroke="#fff" strokeWidth={Math.max(width, height) / 300} />
      {audit.anchors.map(anchor => anchor.native && [anchor.native.x, anchor.native.y].every(Number.isFinite) && <g key={anchor.index}>
        <circle cx={anchor.native.x} cy={anchor.native.y} r={Math.max(width, height) / 100} fill={anchor.status === 'valid' ? anchor.index === 152 ? '#ffef00' : '#00ffff' : '#ff593f'} />
        <text x={anchor.native.x + width / 80} y={anchor.native.y} fill="white" fontSize={Math.max(width, height) / 35}>{anchor.index}</text>
      </g>)}
    </svg>}
    <p>Temporary numerical diagnostics only. Raw out-of-frame values are not corrected. Visible anatomy does not establish that the estimate lies inside the image. No screenshots, coordinates or landmark arrays are included in the report.</p>
    <button onClick={async () => { try { await navigator.clipboard.writeText(landmarkDebugReport(audit, counts, {
      width: layout?.nativeWidth ?? 0, height: layout?.nativeHeight ?? 0, mirrored, fit: layout?.fit ?? 'Unavailable', position: layout?.position ?? 'Unavailable',
      overlayAvailable: !alignmentReason, overlayReason: alignmentReason })); if (alive.current) setMessage('Landmark debug summary copied; no raw/native/preview landmark coordinates.') }
      catch { if (alive.current) setMessage('Clipboard unavailable.') } }}>Copy Landmark Debug Report</button>
    {message && <p role="status">{message}</p>}
    {overlay && previewRef.current && createPortal(overlay, previewRef.current)}
  </section>
}
