interface FullscreenDocument { readonly fullscreenElement: Element | null; exitFullscreen?: () => Promise<void> }
type FullscreenTarget = Element & { requestFullscreen?: () => Promise<void> }
/** Owns only this surface's fullscreen request, including late resolution after disposal. */
export class FullscreenSession {
  private disposed = false
  private pending = false
  constructor(private target: FullscreenTarget, private doc: FullscreenDocument = document) {}
  async enter(): Promise<string | null> {
    if (this.disposed) return 'The interaction surface is closed.'
    if (this.pending) return 'A fullscreen request is already pending.'
    if (!this.target.requestFullscreen) return 'Fullscreen is unsupported. Continue using the viewport-sized development surface.'
    if (this.doc.fullscreenElement === this.target) return null
    if (this.doc.fullscreenElement) return 'Another element is fullscreen. Exit it before entering this interaction surface.'
    this.pending = true
    try {
      await this.target.requestFullscreen()
      if (this.disposed) await this.exit()
      return null
    } catch (error) { return `Fullscreen request rejected: ${error instanceof Error ? error.message : 'browser policy or user activation required'}. Development fallback remains available.` }
    finally { this.pending = false }
  }
  async exit(): Promise<string | null> {
    if (this.doc.fullscreenElement !== this.target) return null
    if (!this.doc.exitFullscreen) return 'Fullscreen exit is unavailable; use the browser Escape control.'
    try { await this.doc.exitFullscreen(); return null }
    catch (error) { return this.doc.fullscreenElement !== this.target ? null : `Fullscreen exit failed: ${error instanceof Error ? error.message : 'use Escape'}` }
  }
  dispose() { this.disposed = true; void this.exit() }
}
