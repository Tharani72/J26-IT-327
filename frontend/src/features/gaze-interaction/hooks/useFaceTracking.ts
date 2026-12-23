import { useEffect, useRef, useState } from 'react'
import { initialState, type CameraDevice } from '../contracts'
import { TrackingSession } from '../browser/trackingSession'
import { watchCameraDevices } from '../browser/cameraDevices'

export function useFaceTracking() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const sessionRef = useRef<TrackingSession | null>(null)
  const [state, setState] = useState(initialState)
  const [devices, setDevices] = useState<CameraDevice[]>([])
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const devicesRef = useRef<ReturnType<typeof watchCameraDevices> | null>(null)
  useEffect(() => {
    const session = new TrackingSession(videoRef.current!, setState)
    sessionRef.current = session
    const discovery = watchCameraDevices(next => { setDevices(next); session.checkCameraDevices(next) }, setDeviceError)
    devicesRef.current = discovery
    const timer = window.setInterval(() => session.checkFreshness(), 200)
    const invalidate = () => session.checkFreshness()
    window.addEventListener('resize', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      session.dispose()
      discovery.dispose()
      devicesRef.current = null
      sessionRef.current = null
    }
  }, [])
  useEffect(() => {
    if (state.camera === 'on') void devicesRef.current?.refresh()
  }, [state.camera])
  return { configureBlinkComparison:(enabled:boolean)=>sessionRef.current?.configureBlinkComparison(enabled)??false, state, videoRef, devices, deviceError, selectedDeviceId,
    selectCamera: (id: string) => { setSelectedDeviceId(id); void sessionRef.current?.switchCamera(id || undefined) },
    refreshDevices: () => void devicesRef.current?.refresh(),
    startSavedCamera:async(id:string)=>{setSelectedDeviceId(id);await sessionRef.current?.requestDevice(id)},
    start: async () => { await sessionRef.current?.start(selectedDeviceId || undefined) }, stop: () => sessionRef.current?.stop() }
}
