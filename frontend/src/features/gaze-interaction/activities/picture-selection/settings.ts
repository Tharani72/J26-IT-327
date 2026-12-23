import { DEFAULT_PICTURE_SETTINGS, type PictureSettings } from './session'
let value = DEFAULT_PICTURE_SETTINGS
const listeners = new Set<() => void>()
export const pictureSettings = {
  snapshot: () => value,
  subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  update(settings: Partial<PictureSettings>) { value = Object.freeze({ choices: [2, 3, 4].includes(settings.choices ?? 0) ? settings.choices! : value.choices, mode: settings.mode === 'free' || settings.mode === 'assessment' || settings.mode === 'practice' ? settings.mode : value.mode, confirmation: settings.confirmation === 'blink' || settings.confirmation === 'dwell-only' ? settings.confirmation : value.confirmation, feedback: typeof settings.feedback === 'boolean' ? settings.feedback : value.feedback }); listeners.forEach(fn => fn()) },
}
