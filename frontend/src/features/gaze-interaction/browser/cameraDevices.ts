import type { CameraDevice } from '../contracts'

export function videoDevices(devices: readonly MediaDeviceInfo[]): CameraDevice[] {
  const seen = new Set<string>()
  return devices.filter(device => device.kind === 'videoinput').flatMap((device, index) => {
    if (device.deviceId && seen.has(device.deviceId)) return []
    seen.add(device.deviceId)
    return [{ deviceId: device.deviceId, label: device.label || `Camera ${index + 1} (name available after permission)` }]
  })
}

/** No permission request or stream acquisition; labels refresh after explicit Start. */
export function watchCameraDevices(changed: (devices: CameraDevice[]) => void, failed: (message: string | null) => void,
  mediaDevices = navigator.mediaDevices) {
  let disposed = false
  let revision = 0
  async function refresh() {
    const request = ++revision
    try {
      if (!mediaDevices?.enumerateDevices) throw new Error('Camera discovery requires HTTPS or localhost and a supported browser.')
      const devices = videoDevices(await mediaDevices.enumerateDevices())
      if (!disposed && request === revision) { failed(null); changed(devices) }
    } catch (error) {
      if (!disposed && request === revision) failed(error instanceof Error ? error.message : 'Unable to list cameras. Check browser permissions.')
    }
  }
  const deviceChange = () => { void refresh() }
  mediaDevices?.addEventListener('devicechange', deviceChange)
  void refresh()
  return { refresh, dispose() { disposed = true; ++revision; mediaDevices?.removeEventListener('devicechange', deviceChange) } }
}
