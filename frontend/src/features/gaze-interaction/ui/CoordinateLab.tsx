import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FullscreenSession } from '../browser/fullscreenSession'
import { createViewportMonitor } from '../coordinates/viewportContext'
import { boundsToNormalized, cssToNormalized, normalizedToCss, pointInBounds, pointInViewport, validateNormalized } from '../coordinates/conversions'
import type { Bounds, Point2, ViewportContext } from '../coordinates/contracts'
import './coordinateLab.css'

interface ManualMarker { point: Point2; contextId: string; revision: number; timestampMs: number; source: 'manual-pointer' | 'manual-controls' }
/** Independent browser surface; deliberately has no tracking/SDK dependency. */
export function CoordinateLab({ onClose }: { onClose: () => void }) {
  const surfaceRef = useRef<HTMLDivElement>(null), targetRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef(document.activeElement)
  const sessionRef = useRef<FullscreenSession | null>(null), alive = useRef(false)
  const [context, setContext] = useState<ViewportContext | null>(null)
  const [invalidation, setInvalidation] = useState('initial context')
  const [error, setError] = useState<string | null>(null), [requesting, setRequesting] = useState(false)
  const [marker, setMarker] = useState<ManualMarker | null>(null)
  const [bounds, setBounds] = useState<Bounds | null>(null)
  useEffect(() => {
    alive.current = true
    const surface = surfaceRef.current!, previousFocus = previousFocusRef.current, oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const session = new FullscreenSession(surface)
    const monitor = createViewportMonitor(surface)
    sessionRef.current = session
    setContext(monitor.getSnapshot())
    const unsubscribe = monitor.subscribe(setContext)
    const unlisten = monitor.subscribeInvalidation(event => setInvalidation(event.reason))
    const fullscreenError = () => setError('The browser rejected fullscreen. Continue with the development fallback or retry from the button.')
    const escapeFullscreen = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && document.fullscreenElement === surface) {
        void session.exit().then(message => { if (alive.current) setError(message) })
      }
    }
    document.addEventListener('fullscreenerror', fullscreenError)
    document.addEventListener('keydown', escapeFullscreen, true)
    surface.focus()
    return () => {
      alive.current = false; unsubscribe(); unlisten(); monitor.dispose(); session.dispose(); sessionRef.current = null
      document.removeEventListener('fullscreenerror', fullscreenError)
      document.removeEventListener('keydown', escapeFullscreen, true)
      document.body.style.overflow = oldOverflow
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])
  useLayoutEffect(() => { setMarker(null) }, [context?.id, context?.revision])
  useLayoutEffect(() => {
    const rect = targetRef.current?.getBoundingClientRect()
    setBounds(rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null)
  }, [context])
  const currentMarker = context?.valid && marker?.contextId === context.id && marker.revision === context.revision ? marker : null
  const css = currentMarker && context ? normalizedToCss(currentMarker.point, context.width, context.height) : null
  const normalizedBounds = context?.valid && bounds ? boundsToNormalized(bounds, context.width, context.height) : null
  const contained = css?.valid && bounds ? pointInBounds(css.value, bounds) : null
  const viewportContained = css?.valid && context ? pointInViewport(css.value, context.width, context.height) : null
  const hit = css?.valid ? document.elementFromPoint(css.value.x, css.value.y) : null
  const setPoint = (point: Point2, source: ManualMarker['source']) => {
    if (!context?.valid) return
    const checked = validateNormalized(point)
    if (!checked.valid) { setError(checked.reason); return }
    setMarker({ point: checked.value, source, contextId: context.id, revision: context.revision, timestampMs: performance.now() })
  }
  const enter = async () => {
    if (!sessionRef.current) return
    setRequesting(true); setError(null)
    const message = await sessionRef.current.enter()
    if (alive.current) { setError(message); setRequesting(false); surfaceRef.current?.focus() }
  }
  const exit = async () => {
    const message = await sessionRef.current?.exit()
    if (alive.current) setError(message ?? null)
  }
  const formatPoint = (p: Point2) => `${p.x.toFixed(4)}, ${p.y.toFixed(4)}`
  return createPortal(<div ref={surfaceRef} className="coordinate-surface" role="dialog" aria-modal="true" aria-labelledby="coordinate-title" tabIndex={-1}
    onPointerMove={event => {
      if ((event.target as Element).closest('[data-coordinate-controls]') || !context?.valid) return
      const point = cssToNormalized({ x: event.clientX, y: event.clientY }, context.width, context.height)
      if (point.valid) setPoint(point.value, 'manual-pointer')
    }} onKeyDown={event => {
      if (event.key === 'Tab') {
        const controls = Array.from(surfaceRef.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'))
        const first = controls[0], last = controls[controls.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === surfaceRef.current)) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }}>
    <div className="coordinate-controls" data-coordinate-controls>
      <h2 id="coordinate-title">Developer Coordinate Lab</h2>
      <p>Manual/simulated coordinates only — not gaze predictions. No camera required.</p>
      <div className="gaze-controls">
        <button onClick={() => void enter()} disabled={requesting || context?.surfaceFullscreen}>Enter Fullscreen</button>
        <button onClick={() => void exit()} disabled={!context?.surfaceFullscreen}>Exit Fullscreen</button>
        <button onClick={onClose}>Close Coordinate Lab</button>
      </div>
      <p>Fullscreen: {context?.surfaceFullscreen ? 'active' : context?.fullscreen ? 'another element' : 'inactive — development fallback'}. Escape exits native fullscreen.</p>
      <p>Viewport CSS dimensions: {context ? `${context.width} × ${context.height}` : 'Unavailable'}; DPR: {context?.devicePixelRatio ?? 'Unavailable'}</p>
      <p>Context: {context?.id ?? 'Unavailable'}; revision: <output aria-label="Viewport revision">{context?.revision ?? 'Unavailable'}</output>; reason: {invalidation}</p>
      <p>Convention: layout-client-css. Origin top-left; x right, y down. DPR is metadata, not a physical screen coordinate conversion.</p>
      {!context?.valid && <p role="status">Coordinates unavailable: {context?.reason ?? 'initializing'}</p>}
      {context?.visual && <p>Visual viewport: {context.visual.width.toFixed(1)} × {context.visual.height.toFixed(1)}, offset {context.visual.offsetLeft.toFixed(1)}, {context.visual.offsetTop.toFixed(1)}, scale {context.visual.scale.toFixed(3)}. Used for invalidation, not mixed with client coordinates.</p>}
      <label>Manual normalized X <input type="range" min="0" max="1" step="0.001" value={currentMarker?.point.x ?? .5} disabled={!context?.valid}
        onChange={event => setPoint({ x: Number(event.target.value), y: currentMarker?.point.y ?? .5 }, 'manual-controls')} /></label>
      <label>Manual normalized Y <input type="range" min="0" max="1" step="0.001" value={currentMarker?.point.y ?? .5} disabled={!context?.valid}
        onChange={event => setPoint({ x: currentMarker?.point.x ?? .5, y: Number(event.target.value) }, 'manual-controls')} /></label>
      <button disabled={!context?.valid} onClick={() => setPoint({ x: .5, y: .5 }, 'manual-controls')}>Place simulated center marker</button>
      <p>Normalized X,Y: <output aria-label="Normalized marker coordinates">{currentMarker ? formatPoint(currentMarker.point) : 'Unavailable — move pointer or use controls'}</output></p>
      <p>CSS pixel X,Y: <output aria-label="CSS marker coordinates">{css?.valid ? formatPoint(css.value) : 'Unavailable'}</output>; source: {currentMarker?.source ?? 'none'}</p>
      <p>In viewport: {viewportContained?.valid ? String(viewportContained.value) : 'Unavailable'}; in example target: <output aria-label="Target containment">{contained?.valid ? String(contained.value) : 'Unavailable'}</output>; DOM hit target: {hit ? String(!!targetRef.current?.contains(hit)) : 'Unavailable'}</p>
      <details><summary>Example target bounds and boundaries</summary>
        <p>Viewport CSS bounds: {bounds ? `${bounds.left.toFixed(2)}, ${bounds.top.toFixed(2)}, ${bounds.width.toFixed(2)}, ${bounds.height.toFixed(2)}` : 'Unavailable'}</p>
        <p>Normalized bounds: {normalizedBounds?.valid ? `${normalizedBounds.value.left.toFixed(4)}, ${normalizedBounds.value.top.toFixed(4)}, ${normalizedBounds.value.width.toFixed(4)}, ${normalizedBounds.value.height.toFixed(4)}` : normalizedBounds && !normalizedBounds.valid ? normalizedBounds.reason : 'Unavailable'}</p>
        <p>Conversion boundaries are continuous, including normalized 1. Element containment excludes right/bottom edges. At the viewport boundary a DOM hit may be unavailable; no pixel-index rounding is applied.</p>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
    <div ref={targetRef} className="coordinate-example-target" role="region" aria-label="Example coordinate target">Example target</div>
    {css?.valid && <div className="coordinate-marker" aria-label="Manual demonstration marker" style={{ left: css.value.x, top: css.value.y }} />}
  </div>, document.body)
}
