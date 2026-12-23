import { useEffect } from 'react'
import type { CalibrationSession } from '../calibration/session'
import { researchResults } from './results'

/** Summary checkpoints; never serializes the collector or its samples. */
export function useReportCheckpoint(session: CalibrationSession | null) {
  const phase = session?.phase
  useEffect(() => {
    if (session && session.phase !== 'completed') researchResults.progress(session)
  }, [session, phase])
  useEffect(() => {
    if (!session) return
    const checkpoint = () => { if (session.phase !== 'completed') researchResults.progress(session) }
    const closing = () => researchResults.progress(session, true)
    const timer = window.setInterval(checkpoint, 1000)
    window.addEventListener('pagehide', closing)
    return () => { clearInterval(timer); window.removeEventListener('pagehide', closing); researchResults.progress(session, true) }
  }, [session])
}
