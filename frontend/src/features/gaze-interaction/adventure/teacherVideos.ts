export interface AuthorisedTeacherVideo {
  instruction: string; src: string; labelSi: string; verifiedBy: string; permissionReference: string; authorised: true
}
/** Add only reviewed, permission-cleared teacher-recorded SLSL assets. No clips supplied yet. */
export const AUTHORISED_TEACHER_VIDEOS: readonly AuthorisedTeacherVideo[] = Object.freeze([])
export function teacherVideo(instruction: string, clips = AUTHORISED_TEACHER_VIDEOS) {
  return clips.find(clip => clip.instruction === instruction && clip.authorised === true && clip.verifiedBy.trim() && clip.permissionReference.trim()
    && /^\/(?!\/)[^?#]+$/.test(clip.src) && /[\u0D80-\u0DFF]/.test(clip.labelSi) && !/[A-Za-z]/.test(clip.labelSi)) ?? null
}
