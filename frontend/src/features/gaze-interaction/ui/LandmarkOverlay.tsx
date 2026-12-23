import { useEffect, useRef } from 'react'
import { FaceLandmarker } from '@mediapipe/tasks-vision'
import { overlayPoint, type FaceObservation } from '../contracts'

export function LandmarkOverlay({ observation }: { observation: FaceObservation | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!observation) return
    const points = observation.landmarks
    ctx.fillStyle = '#8ef0cf'
    for (const point of points) {
      const p = overlayPoint(point, canvas.width, canvas.height, false)
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2); ctx.fill()
    }
    // Connection definitions come directly from the Apache-2.0 MediaPipe SDK.
    for (const [connections, color] of [
      [FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, '#ffe066'],
      [FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, '#ffe066'],
      [FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS, '#ff70bc'],
      [FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS, '#ff70bc'],
    ] as const) {
      ctx.strokeStyle = color; ctx.lineWidth = 2
      for (const { start, end } of connections) {
        if (!points[start] || !points[end]) continue
        const a = overlayPoint(points[start], canvas.width, canvas.height, false)
        const b = overlayPoint(points[end], canvas.width, canvas.height, false)
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
    }
  }, [observation])
  return <canvas ref={ref} width={observation?.context.width ?? 640} height={observation?.context.height ?? 480}
    className="gaze-overlay" aria-hidden="true" />
}
