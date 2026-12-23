import { COORDINATE_SCHEMA_VERSION, type ViewportContext, type ViewportGeometry, type ViewportInvalidation } from './contracts'
let contextSequence = 0
const geometrySignature = (g: ViewportGeometry) => JSON.stringify([g.width, g.height, g.devicePixelRatio, g.fullscreen, g.surfaceFullscreen, g.orientation,
  g.visual ? [g.visual.width, g.visual.height, g.visual.offsetLeft, g.visual.offsetTop, g.visual.scale] : null,
  [g.surface.left, g.surface.top, g.surface.width, g.surface.height]])
function geometryReason(g: ViewportGeometry): string | null {
  if (![g.width, g.height].every(n => Number.isFinite(n) && n > 0)) return 'invalid-viewport-dimensions'
  if (!Number.isFinite(g.devicePixelRatio) || g.devicePixelRatio <= 0) return 'invalid-device-pixel-ratio'
  if (g.visual && (![g.visual.width, g.visual.height, g.visual.scale].every(n => Number.isFinite(n) && n > 0)
    || ![g.visual.offsetLeft, g.visual.offsetTop].every(Number.isFinite))) return 'invalid-visual-viewport'
  if (![g.surface.left, g.surface.top, g.surface.width, g.surface.height].every(Number.isFinite)
    || Math.abs(g.surface.left) > .5 || Math.abs(g.surface.top) > .5
    || Math.abs(g.surface.width - g.width) > 1 || Math.abs(g.surface.height - g.height) > 1) return 'surface-not-aligned-with-client-viewport'
  return null
}
/** Independent context state machine; no automatic remapping of old coordinates. */
export class ViewportContextTracker {
  private snapshot: ViewportContext
  private signature: string
  constructor(geometry: ViewportGeometry, now: number) {
    if (!Number.isFinite(now) || now < 0) throw new RangeError('invalid-context-timestamp')
    this.signature = geometrySignature(geometry)
    this.snapshot = this.make(geometry, `viewport-${++contextSequence}`, 0, now)
  }
  private make(g: ViewportGeometry, id: string, revision: number, timestampMs: number): ViewportContext {
    const reason = geometryReason(g)
    return Object.freeze({ ...g, surface: Object.freeze({ ...g.surface }), visual: g.visual ? Object.freeze({ ...g.visual }) : null,
      schema: COORDINATE_SCHEMA_VERSION, convention: 'layout-client-css', id, revision, timestampMs, valid: reason === null, reason })
  }
  getSnapshot() { return this.snapshot }
  update(geometry: ViewportGeometry, now: number, reason: string, force = false): ViewportInvalidation | null {
    if (!Number.isFinite(now) || now < 0) throw new RangeError('invalid-context-timestamp')
    const signature = geometrySignature(geometry)
    if (signature === this.signature && !force) return null
    const previous = this.snapshot
    this.signature = signature
    this.snapshot = this.make(geometry, previous.id, previous.revision + 1, Math.max(now, previous.timestampMs + .001))
    return Object.freeze({ previous, current: this.snapshot, reason })
  }
  invalidate(now: number, reason: string): ViewportInvalidation {
    if (!Number.isFinite(now) || now < 0) throw new RangeError('invalid-context-timestamp')
    const previous = this.snapshot
    this.snapshot = Object.freeze({ ...previous, revision: previous.revision + 1,
      timestampMs: Math.max(now, previous.timestampMs + .001), valid: false, reason })
    return Object.freeze({ previous, current: this.snapshot, reason })
  }
}
export function createViewportMonitor(surface: HTMLElement, win = window, doc = document) {
  const read = (): ViewportGeometry => {
    const rect = surface.getBoundingClientRect(), visual = win.visualViewport
    return { width: doc.documentElement.clientWidth, height: doc.documentElement.clientHeight,
      devicePixelRatio: win.devicePixelRatio, fullscreen: !!doc.fullscreenElement, surfaceFullscreen: doc.fullscreenElement === surface,
      orientation: `${win.screen.orientation?.type ?? 'unknown'}:${win.screen.orientation?.angle ?? 'unknown'}`,
      visual: visual ? { width: visual.width, height: visual.height, offsetLeft: visual.offsetLeft, offsetTop: visual.offsetTop, scale: visual.scale } : null,
      surface: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } }
  }
  const tracker = new ViewportContextTracker(read(), win.performance.now())
  const listeners = new Set<(context: ViewportContext) => void>()
  const invalidations = new Set<(event: ViewportInvalidation) => void>()
  const removals: (() => void)[] = []
  let disposed = false, query: MediaQueryList | null = null, dpr = win.devicePixelRatio
  const dprChanged = () => refresh('device-pixel-ratio')
  function bindDpr() {
    query?.removeEventListener('change', dprChanged)
    dpr = win.devicePixelRatio
    query = win.matchMedia(`(resolution: ${dpr}dppx)`)
    query.addEventListener('change', dprChanged)
  }
  function refresh(reason: string) {
    if (disposed) return
    const event = tracker.update(read(), win.performance.now(), reason, reason === 'fullscreenchange')
    if (event) { listeners.forEach(listener => listener(event.current)); invalidations.forEach(listener => listener(event)) }
    if (dpr !== win.devicePixelRatio) bindDpr()
  }
  const listen = (target: EventTarget, type: string, reason = type) => {
    const callback = () => refresh(reason)
    target.addEventListener(type, callback)
    removals.push(() => target.removeEventListener(type, callback))
  }
  listen(win, 'resize'); listen(win, 'orientationchange'); listen(doc, 'fullscreenchange')
  if (win.screen.orientation) listen(win.screen.orientation, 'change', 'orientationchange')
  if (win.visualViewport) { listen(win.visualViewport, 'resize', 'visual-viewport-resize'); listen(win.visualViewport, 'scroll', 'visual-viewport-scroll') }
  bindDpr()
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => refresh('surface-resize')) : null
  observer?.observe(surface)
  return {
    getSnapshot: () => tracker.getSnapshot(), refresh,
    subscribe(listener: (context: ViewportContext) => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    subscribeInvalidation(listener: (event: ViewportInvalidation) => void) { invalidations.add(listener); return () => { invalidations.delete(listener) } },
    dispose() {
      if (disposed) return
      disposed = true
      const event = tracker.invalidate(win.performance.now(), 'surface-disposed')
      removals.forEach(remove => remove()); query?.removeEventListener('change', dprChanged); observer?.disconnect()
      const contextListeners = [...listeners], invalidationListeners = [...invalidations]
      listeners.clear(); invalidations.clear()
      contextListeners.forEach(listener => listener(event.current)); invalidationListeners.forEach(listener => listener(event))
    },
  }
}
