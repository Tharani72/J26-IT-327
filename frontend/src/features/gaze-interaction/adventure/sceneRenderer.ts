import * as T from 'three'
import { avatarPose, demonstrationAmount } from './avatarPose'
export type SceneKind = 'avatar' | 'butterfly' | 'flower'
export interface RenderSummary { renderer: string; frames: number; meanSubmitMs: number; p90SubmitMs: number; drawCalls: number; triangles: number; pixelRatio: number; reason: string | null }
const resources = { active: 0, created: 0, disposed: 0 }
export const sceneResourceSnapshot = () => ({ ...resources })
export interface SceneInput { condition: string; mirrored: boolean; hold: boolean }
/** Original generated geometry; no models, textures, camera streams or inference.
 * CPU submit timings do not measure GPU completion or physical tracking impact. */
export function createScene(canvas: HTMLCanvasElement, kind: SceneKind, input: () => SceneInput, report: (s: RenderSummary) => void, failed: (reason: string) => void) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) throw new Error('webgl2-unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' })
  const pixelRatio = Math.min(devicePixelRatio || 1, 1.25)
  renderer.setPixelRatio(pixelRatio); renderer.setClearColor(0, 0); renderer.outputColorSpace = T.SRGBColorSpace
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(kind === 'avatar' ? 35 : 32, 1, .1, 30)
  camera.position.set(0, kind === 'avatar' ? .3 : 0, kind === 'avatar' ? 5.5 : 5)
  camera.lookAt(0, kind === 'avatar' ? .3 : 0, 0)
  scene.add(new T.HemisphereLight(0xfff8e9, 0x47615d, 2))
  const light = new T.DirectionalLight(0xffffff, 2.5); light.position.set(-2, 4, 5); scene.add(light)
  const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>()
  const sphere = new T.SphereGeometry(1, 18, 12); geometries.add(sphere)
  const material = (color: number, roughness = .65) => { const m = new T.MeshStandardMaterial({ color, roughness, metalness: .03 }); materials.add(m); return m }
  const skin = material(0xba7950), hair = material(0x241b21), shirt = material(0x239c96), navy = material(0x344769), white = material(0xfffcf0), gold = material(0xffd16e), rose = material(0xe97eaf), purple = material(0x9b7ede)
  const ellipsoid = (parent: T.Object3D, mat: T.Material, pos: number[], scale: number[]) => {
    const mesh = new T.Mesh(sphere, mat); mesh.position.set(pos[0], pos[1], pos[2]); mesh.scale.set(scale[0], scale[1], scale[2]); parent.add(mesh); return mesh
  }
  const root = new T.Group(), head = new T.Group(), leftArm = new T.Group(), rightArm = new T.Group(), leftWing = new T.Group(), rightWing = new T.Group()
  scene.add(root)
  if (kind === 'avatar') {
    // A seated child with warm brown skin, dark hair, a teal shirt and bent legs.
    ellipsoid(root, shirt, [0, .05, 0], [.37, .53, .25])
    ellipsoid(root, navy, [0, -.42, .05], [.36, .22, .28])
    for (const sign of [-1, 1]) {
      ellipsoid(root, navy, [sign * .20, -.53, .28], [.16, .15, .32])
      ellipsoid(root, skin, [sign * .20, -.83, .48], [.12, .27, .12])
      ellipsoid(root, white, [sign * .20, -1.08, .57], [.17, .11, .25])
    }
    for (const [arm, sign] of [[leftArm, -1], [rightArm, 1]] as const) {
      arm.position.set(sign * .34, .30, 0); root.add(arm)
      ellipsoid(arm, shirt, [sign * .08, -.14, 0], [.16, .25, .18])
      ellipsoid(arm, skin, [sign * .13, -.44, .03], [.11, .27, .11])
      ellipsoid(arm, skin, [sign * .13, -.65, .07], [.13, .13, .12])
    }
    head.position.y = .72; root.add(head)
    ellipsoid(head, skin, [0, .37, 0], [.48, .54, .43])
    ellipsoid(head, skin, [0, -.03, 0], [.16, .22, .17])
    for (const sign of [-1, 1]) {
      ellipsoid(head, skin, [sign * .47, .32, 0], [.10, .16, .08])
      ellipsoid(head, white, [sign * .18, .42, .385], [.105, .12, .055])
      ellipsoid(head, hair, [sign * .18, .42, .435], [.055, .072, .025])
      ellipsoid(head, white, [sign * .17, .445, .458], [.016, .020, .012])
      ellipsoid(head, hair, [sign * .18, .58, .38], [.12, .025, .025])
    }
    ellipsoid(head, skin, [0, .28, .43], [.085, .09, .10])
    const capGeometry = new T.SphereGeometry(.51, 20, 12, 0, Math.PI * 2, 0, Math.PI * .40); geometries.add(capGeometry)
    const cap = new T.Mesh(capGeometry, hair); cap.position.y = .43; head.add(cap)
    for (const [x, y] of [[-.30, .77], [-.09, .87], [.14, .84], [.32, .74]]) ellipsoid(head, hair, [x, y, .16], [.19, .17, .26])
    const smileGeometry = new T.TorusGeometry(.13, .018, 5, 20, Math.PI); geometries.add(smileGeometry)
    const smile = new T.Mesh(smileGeometry, hair); smile.position.set(0, .19, .414); smile.rotation.z = Math.PI; head.add(smile)
    ellipsoid(root, gold, [0, .21, .25], [.075, .075, .025])
    const seatMat = material(0xd8b589)
    ellipsoid(scene, seatMat, [0, -.55, -.09], [.54, .075, .45])
    for (const sign of [-1, 1]) ellipsoid(scene, seatMat, [sign * .35, -.91, -.23], [.05, .36, .05])
  } else if (kind === 'butterfly') {
    root.add(leftWing, rightWing); leftWing.position.x = -.05; rightWing.position.x = .05
    for (const [wing, sign] of [[leftWing, -1], [rightWing, 1]] as const) {
      const upper = ellipsoid(wing, sign === -1 ? purple : rose, [sign * .54, .27, -.02], [.57, .65, .13]); upper.rotation.z = sign * -.4
      const lower = ellipsoid(wing, sign === -1 ? rose : purple, [sign * .43, -.43, -.03], [.40, .40, .12]); lower.rotation.z = sign * .2
      ellipsoid(wing, gold, [sign * .64, .37, .12], [.12, .15, .025])
      ellipsoid(wing, white, [sign * .45, -.42, .10], [.07, .08, .025])
    }
    ellipsoid(root, hair, [0, 0, .08], [.10, .73, .12])
    ellipsoid(root, hair, [0, .69, .08], [.14, .15, .13])
  } else {
    for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; const petal = ellipsoid(root, i % 2 ? rose : purple, [Math.sin(a) * .52, Math.cos(a) * .52, -.04], [.31, .49, .14]); petal.rotation.z = -a }
    ellipsoid(root, gold, [0, 0, .16], [.35, .35, .18])
  }
  let disposed = false, stopped = false, raf = 0, last = -Infinity, frames = 0, total = 0, nextReport = 0
  let staticSignature = '', lastCondition = '', demonstrationStarted = performance.now()
  const costs: number[] = [], gaps: number[] = [], started = performance.now()
  const summary = (reason: string | null = null): RenderSummary => {
    const sorted = [...costs].sort((a, b) => a - b)
    return { renderer: 'webgl', frames, meanSubmitMs: frames ? total / frames : 0, p90SubmitMs: sorted[Math.floor((sorted.length - 1) * .9)] ?? 0,
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, pixelRatio, reason }
  }
  const render = (now: number) => {
    if (disposed || stopped || document.hidden) return
    if (kind !== 'flower') raf = requestAnimationFrame(render)
    if (now - last < 1000 / 24) return
    if (last !== -Infinity) { gaps.push(now - last); if (gaps.length > 60) gaps.shift() }
    last = now
    const value = input()
    if (value.condition !== lastCondition) { lastCondition = value.condition; demonstrationStarted = now }
    const signature = `${value.condition}:${value.mirrored}:${value.hold}`
    if (kind === 'avatar' && (value.hold || value.condition === 'neutral')) { if (signature === staticSignature) return; staticSignature = signature } else staticSignature = ''
    const amount = value.hold ? 1 : demonstrationAmount((now - demonstrationStarted) / 1000)
    if (kind === 'avatar') {
      const pose = value.condition === 'return-neutral' && !value.hold ? avatarPose('closer', value.mirrored, 1 - amount) : avatarPose(value.condition, value.mirrored, amount)
      root.position.set(pose.horizontal, pose.vertical, pose.depth); head.rotation.set(pose.pitch, pose.yaw, pose.roll??0)
      leftArm.rotation.z = -pose.celebration * 2.4; rightArm.rotation.z = pose.celebration * 2.4
    } else if (kind === 'butterfly') { const flap = Math.sin((now - started) / 1000 * 4) * .22; leftWing.rotation.y = flap; rightWing.rotation.y = -flap }
    const before = performance.now()
    try { renderer.render(scene, camera) } catch { stopped = true; cancelAnimationFrame(raf); failed('render-unavailable'); return }
    const cost = performance.now() - before
    frames++; total += cost; costs.push(cost); if (costs.length > 120) costs.shift()
    if (now >= nextReport || kind === 'flower') { nextReport = now + 1000; report(summary()) }
    if (frames >= 40 && (summary().p90SubmitMs > 12 || gaps.length === 60 && gaps.filter(g => g > 85).length > 20)) { stopped = true; cancelAnimationFrame(raf); report(summary('render-budget-exceeded')); failed('render-budget-exceeded') }
  }
  const resize = () => {
    if (disposed) return
    staticSignature = ''
    const box = canvas.getBoundingClientRect(); renderer.setSize(Math.max(1, box.width), Math.max(1, box.height), false)
    camera.aspect = Math.max(1, box.width) / Math.max(1, box.height); camera.updateProjectionMatrix()
    if (kind === 'flower') render(performance.now())
  }
  const lost = (event: Event) => { event.preventDefault(); stopped = true; cancelAnimationFrame(raf); failed('webgl-context-lost') }
  const visibility = () => { cancelAnimationFrame(raf); if (!document.hidden && !disposed) { last = -Infinity; raf = requestAnimationFrame(render) } }
  canvas.addEventListener('webglcontextlost', lost); document.addEventListener('visibilitychange', visibility)
  const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
  if (kind !== 'flower') raf = requestAnimationFrame(render)
  resources.active++; resources.created++
  return { dispose() {
    if (disposed) return
    disposed = true; resources.active--; resources.disposed++; cancelAnimationFrame(raf); observer.disconnect(); canvas.removeEventListener('webglcontextlost', lost); document.removeEventListener('visibilitychange', visibility)
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); renderer.dispose(); renderer.forceContextLoss()
  } }
}
