import { runtimeMonitor } from '../live/runtimeMonitor'
/** One synchronous inference at a time; process new decoded frames, capped at 15 Hz. */
export function scheduleFrames(video: HTMLVideoElement, process: (timestamp: number) => void,
  fail: (error: unknown) => void, request = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let handle = 0
  let active = true
  let lastDecodedTime = -1
  let lastMediaTime = -1
  let lastTimestamp = -Infinity
  function tick(now: number) {
    if (!active) return
    try {
      if(video.readyState>=2&&video.currentTime!==lastDecodedTime){lastDecodedTime=video.currentTime;runtimeMonitor.beat('camera',now)}
      if (!document.hidden && video.readyState >= 2 && video.currentTime !== lastMediaTime && now - lastTimestamp >= 1000 / 15) {
        const timestamp = Math.max(now, lastTimestamp + 0.001)
        lastMediaTime = video.currentTime
        lastTimestamp = timestamp
        process(timestamp)
      }
      runtimeMonitor.poll(now)
    } catch (error) { runtimeMonitor.capture('inference-or-scheduler-error',now); active = false; fail(error); return }
    if (active) handle = request(tick)
  }
  handle = request(tick)
  return () => { active = false; cancel(handle) }
}
