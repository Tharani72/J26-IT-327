import { useEffect, useId, useRef, useState } from 'react'
import { avatarPose } from '../adventure/avatarPose'
import type { RenderSummary, SceneKind } from '../adventure/sceneRenderer'
import { SI } from '../localisation/si'
import './sceneVisual.css'
export type VisualPreference = 'auto' | 'svg'
/** Visual-only lazy renderer. Fixation coordinates belong to the outer target,
 * not the WebGL camera, animation clock, pixel ratio or fallback state. */
export function SceneVisual({ kind, condition = 'neutral', mirrored = true, hold = false, preference = 'auto', onReport }: {
  kind: SceneKind; condition?: string; mirrored?: boolean; hold?: boolean; preference?: VisualPreference; onReport?: (s: RenderSummary) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null), latest = useRef({ condition, mirrored, hold, onReport })
  latest.current = { condition, mirrored, hold, onReport }
  const [fallback, setFallback] = useState<string | null>(null), [ready, setReady] = useState(false)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => { const query = matchMedia('(prefers-reduced-motion: reduce)'), update = () => setReduced(query.matches); query.addEventListener('change', update); return () => query.removeEventListener('change', update) }, [])
  useEffect(() => {
    let alive = true, renderer: { dispose: () => void } | null = null
    setReady(false)
    const reason = preference === 'svg' ? 'researcher-selected-lightweight' : reduced ? 'reduced-motion' : fallback
    if (reason) { latest.current.onReport?.({ renderer: 'svg', frames: 0, meanSubmitMs: 0, p90SubmitMs: 0, drawCalls: 0, triangles: 0, pixelRatio: 1, reason }); return }
    void import('../adventure/sceneRenderer').then(module => {
      if (!alive || !canvas.current) return
      try {
        renderer = module.createScene(canvas.current, kind, () => latest.current, stats => { if (alive) latest.current.onReport?.(stats) }, reason => { if (alive) setFallback(reason) })
        if (alive) setReady(true); else renderer.dispose()
      } catch (error) { if (alive) setFallback(error instanceof Error ? error.message : 'renderer-unavailable') }
    }).catch(() => { if (alive) setFallback('renderer-load-unavailable') })
    return () => { alive = false; renderer?.dispose() }
  }, [kind, preference, reduced, fallback])
  const label = kind === 'avatar' ? SI.childAvatar : kind === 'flower' ? SI.flowerTarget : SI.butterfly
  return <div className={`scene-visual scene-${kind}`} role={kind === 'avatar' ? 'img' : undefined} aria-label={kind === 'avatar' ? label : undefined}
    data-scene-kind={kind} data-renderer={ready ? 'webgl' : 'svg'} data-avatar-condition={kind === 'avatar' ? condition : undefined}>
    {!ready && <SceneFallback kind={kind} condition={condition} mirrored={mirrored}/>}
    <canvas ref={canvas} aria-hidden="true" data-scene-canvas={kind} style={{ visibility: ready ? 'visible' : 'hidden' }}/>
    {kind !== 'avatar' && <svg className="scene-fixation" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="32" fill="none" stroke="#fffdf3" strokeWidth="3" opacity=".6"/><circle cx="50" cy="50" r="10" fill="#fffef8" stroke="#173d46" strokeWidth="2"/><circle cx="50" cy="50" r="4" fill="#173d46"/></svg>}
  </div>
}
function SceneFallback({ kind, condition, mirrored }: { kind: SceneKind; condition: string; mirrored: boolean }) {
  const id = useId().replace(/:/g, ''), pose = avatarPose(condition, mirrored)
  return <svg viewBox={kind === 'avatar' ? '0 0 220 240' : '0 0 100 100'} className="scene-fallback" aria-hidden="true">
    <defs><radialGradient id={`${id}-skin`} cx="35%" cy="25%"><stop stopColor="#e8b789"/><stop offset="1" stopColor="#ac6748"/></radialGradient><radialGradient id={`${id}-wing`} cx="30%" cy="20%"><stop stopColor="#ead6ff"/><stop offset="1" stopColor="#8d62be"/></radialGradient></defs>
    {kind === 'avatar' ? <g transform={`translate(${pose.horizontal * 70} ${-pose.vertical * 70}) translate(110 120) scale(${1 + pose.depth * .2}) translate(-110 -120)`}>
      <ellipse cx="110" cy="222" rx="55" ry="7" fill="#bdcdb5"/>
      <path d="M71 169 H149 M78 169 V216 M142 169 V216" stroke="#a9815a" strokeWidth="8" fill="none"/>
      <path d="M88 166 V194 H77 M132 166 V194 H143" stroke="#bd8158" strokeWidth="15" strokeLinecap="round" fill="none"/>
      <path d="M83 160 H137" stroke="#344769" strokeWidth="28" strokeLinecap="round"/>
      <path d={pose.celebration ? 'M80 128 L53 93 M140 128 L167 93' : 'M80 128 L66 166 M140 128 L154 166'} stroke="#bf8156" strokeWidth="15" strokeLinecap="round" fill="none"/>
      <path d="M84 111 Q110 100 136 111 L143 157 Q110 175 77 157Z" fill="#229b94" stroke="#1e706c" strokeWidth="2"/>
      <circle cx="110" cy="132" r="6" fill="#ffda7d"/>
      <g style={{ transformOrigin: '110px 76px', transform: `perspective(200px) rotateY(${pose.yaw * 180 / Math.PI}deg) rotateX(${pose.pitch * 180 / Math.PI}deg) rotateZ(${-(pose.roll??0)*180/Math.PI}deg)` }}>
        <ellipse cx="110" cy="77" rx="41" ry="44" fill={`url(#${id}-skin)`}/><circle cx="69" cy="80" r="7" fill="#bc7e54"/><circle cx="151" cy="80" r="7" fill="#bc7e54"/>
        <path d="M69 68 Q59 24 105 27 Q152 18 152 69 L136 52 Q113 69 92 48Z" fill="#2d2028"/>
        <ellipse cx="94" cy="77" rx="8" ry="10" fill="#fff9ee"/><ellipse cx="126" cy="77" rx="8" ry="10" fill="#fff9ee"/><ellipse cx="95" cy="78" rx="4" ry="6" fill="#291d26"/><ellipse cx="125" cy="78" rx="4" ry="6" fill="#291d26"/>
        <path d="M99 98 Q110 109 121 98" fill="none" stroke="#673a31" strokeWidth="3" strokeLinecap="round"/><ellipse cx="110" cy="89" rx="5" ry="4" fill="#a56749"/>
      </g>
    </g> : kind === 'flower' ? <><g fill={`url(#${id}-wing)`} stroke="#785196" strokeWidth="1.5">{[0, 51.4, 102.8, 154.2, 205.6, 257, 308.4].map(angle => <ellipse key={angle} cx="50" cy="29" rx="12" ry="22" transform={`rotate(${angle} 50 50)`}/>)}</g><circle cx="50" cy="50" r="19" fill="#ffd274"/></>
      : <><g fill={`url(#${id}-wing)`} stroke="#674b83" strokeWidth="2"><path d="M47 49 C4 -1 -1 25 17 49 C-2 79 29 92 47 54Z"/><path d="M53 49 C96 -1 101 25 83 49 C102 79 71 92 53 54Z"/></g><path d="M47 24 Q50 17 53 24 L54 77 Q50 84 46 77Z" fill="#2c2435"/><circle cx="24" cy="34" r="5" fill="#ffe1a0"/><circle cx="76" cy="34" r="5" fill="#ffe1a0"/></>}
  </svg>
}
