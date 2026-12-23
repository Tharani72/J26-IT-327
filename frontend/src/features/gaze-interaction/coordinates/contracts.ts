export const COORDINATE_SCHEMA_VERSION = 'omnisign.gaze.coordinates.v1' as const
export interface Point2 { readonly x: number; readonly y: number }
export interface Bounds { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
export interface VisualViewportGeometry {
  readonly width: number; readonly height: number; readonly offsetLeft: number; readonly offsetTop: number; readonly scale: number
}
export interface ViewportGeometry {
  readonly width: number; readonly height: number; readonly devicePixelRatio: number
  readonly fullscreen: boolean; readonly surfaceFullscreen: boolean
  readonly orientation: string; readonly visual: VisualViewportGeometry | null; readonly surface: Bounds
}
export interface ViewportContext extends ViewportGeometry {
  readonly schema: typeof COORDINATE_SCHEMA_VERSION
  readonly convention: 'layout-client-css'
  readonly id: string; readonly revision: number; readonly timestampMs: number
  readonly valid: boolean; readonly reason: string | null
}
export interface ViewportInvalidation { readonly previous: ViewportContext; readonly current: ViewportContext; readonly reason: string }
export type CoordinateResult<T> = { readonly valid: true; readonly value: T } | { readonly valid: false; readonly reason: string }
