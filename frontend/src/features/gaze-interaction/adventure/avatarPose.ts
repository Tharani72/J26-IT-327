/** Anatomical movement in a front-facing demonstration; presentation mirroring
 * never changes native feature values or the calibration's direction policy. */
export function avatarPose(condition: string, mirrored: boolean, amount = 1) {
  const k = Math.max(0, Math.min(1, amount)), horizontal = mirrored ? -1 : 1
  return { yaw: (condition === 'yaw-left'||condition==='combined' ? 1 : condition === 'yaw-right' ? -1 : 0) * horizontal * .32 * k || 0,
    pitch: (condition === 'pitch-up' ? -1 : condition === 'pitch-down' ? 1 : 0) * .22 * k,
    horizontal: (condition === 'translate-left'||condition==='combined' ? 1 : condition === 'translate-right' ? -1 : 0) * horizontal * .22 * k || 0,
    vertical: (condition === 'translate-up' ? 1 : condition === 'translate-down' ? -1 : 0) * .16 * k,
    depth: (condition === 'closer' ? 1 : condition === 'farther' ? -1 : 0) * .55 * k,
    ...(/^roll-/.test(condition)?{roll:(condition==='roll-left'?-1:1)*(mirrored?-1:1)*.18*k}:{}),
    celebration: condition === 'complete' ? k : 0 }
}
export function demonstrationAmount(seconds: number) {
  const t = ((seconds % 6) + 6) % 6
  const ease = (n: number) => n * n * (3 - 2 * n)
  return t < 1.2 ? ease(t / 1.2) : t < 3.6 ? 1 : t < 4.8 ? 1 - ease((t - 3.6) / 1.2) : 0
}
