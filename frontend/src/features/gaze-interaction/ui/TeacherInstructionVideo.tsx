import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { SI } from '../localisation/si'
import { teacherVideo, type AuthorisedTeacherVideo } from '../adventure/teacherVideos'
import { AdventureFriend } from './AdventureArt'
export function TeacherInstructionVideo({ instruction, allowPlayback, clips, onPlaying, illustration }: { instruction: string; allowPlayback: boolean; clips?: readonly AuthorisedTeacherVideo[]; illustration?: ReactNode; onPlaying: (playing: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null), callback = useRef(onPlaying), [failed, setFailed] = useState(false)
  callback.current = onPlaying
  const clip = teacherVideo(instruction, clips)
  useEffect(() => { const video = ref.current; setFailed(false); return () => { video?.pause(); callback.current(false) } }, [instruction, allowPlayback, clip])
  if (!allowPlayback || !clip) return <div className="teacher-placeholder" role="img" aria-label={SI.videoLater}>{illustration ?? <AdventureFriend condition={instruction} label={instruction === 'neutral' ? SI.butterfly : instruction.startsWith('yaw') || instruction.startsWith('pitch') ? SI.bunny : SI.turtle}/>}<p>{SI.videoLater}</p></div>
  return <section aria-label={clip.labelSi}><video ref={ref} src={clip.src} playsInline muted preload="none" aria-label={clip.labelSi}
    onPlay={() => { if (!allowPlayback) ref.current?.pause(); else callback.current(true) }} onPause={() => callback.current(false)} onEnded={() => callback.current(false)} onError={() => { setFailed(true); callback.current(false) }}/>
    {failed ? <p role="alert">{SI.videoError}</p> : <button onClick={() => { void ref.current?.play().catch(() => setFailed(true)) }}>{SI.play}</button>}
    <button onClick={() => { ref.current?.pause(); callback.current(false) }}>{SI.stopVideo}</button></section>
}
