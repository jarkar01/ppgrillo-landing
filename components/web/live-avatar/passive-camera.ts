'use client'

export type PassiveCameraStatus = 'active' | 'paused'

export type PassiveCameraHandle = {
  stop: () => void
  /** Voice or other student activity: resumes sending after an idle pause. */
  noteActivity: () => void
  /** Stops sending until new motion or voice (e.g. after `interrupted`). */
  pause: () => void
}

const SAMPLE_WIDTH = 48
const SAMPLE_HEIGHT = 36
const SAMPLE_EVERY_MS = 1000
const MOTION_THRESHOLD = 0.035
const SCENE_CHANGE_THRESHOLD = 0.07
const MIN_SEND_GAP_MS = 4000
const IDLE_PAUSE_MS = 45_000
const FRAME_MAX_SIDE = 768

function meanDifference(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let total = 0
  for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i])
  return total / (a.length * 255)
}

/**
 * Watches the camera in the background and hands over a JPEG only when the scene changes.
 * Frames stay in memory; nothing is recorded to disk. Sending pauses after inactivity and
 * resumes on motion or voice, so the student never has to operate the camera.
 */
export async function startPassiveCamera({
  onFrame,
  onStatusChange,
}: {
  onFrame: (frame: Blob) => void
  onStatusChange: (status: PassiveCameraStatus) => void
}): Promise<PassiveCameraHandle> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not supported')
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  })

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  await video.play().catch(() => undefined)

  const sampler = document.createElement('canvas')
  sampler.width = SAMPLE_WIDTH
  sampler.height = SAMPLE_HEIGHT
  const sampleContext = sampler.getContext('2d', { willReadFrequently: true })

  let previous: Uint8ClampedArray | null = null
  let lastSent: Uint8ClampedArray | null = null
  let lastSentAt = 0
  let lastActivityAt = Date.now()
  let status: PassiveCameraStatus = 'active'
  let stopped = false
  let encoding = false

  const setStatus = (next: PassiveCameraStatus) => {
    if (status === next) return
    status = next
    onStatusChange(next)
  }

  function sample(): Uint8ClampedArray | null {
    if (!sampleContext || video.readyState < 2) return null
    sampleContext.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT)
    const rgba = sampleContext.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data
    const gray = new Uint8ClampedArray(SAMPLE_WIDTH * SAMPLE_HEIGHT)
    for (let i = 0; i < gray.length; i++) {
      gray[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000
    }
    return gray
  }

  async function sendFrame(gray: Uint8ClampedArray) {
    encoding = true
    try {
      const scale = Math.min(1, FRAME_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.75))
      if (blob && !stopped) {
        lastSent = gray
        lastSentAt = Date.now()
        onFrame(blob)
      }
    } finally {
      encoding = false
    }
  }

  const timer = window.setInterval(() => {
    if (stopped) return
    const gray = sample()
    if (!gray) return
    const now = Date.now()
    if (previous && meanDifference(gray, previous) > MOTION_THRESHOLD) lastActivityAt = now
    previous = gray

    if (now - lastActivityAt > IDLE_PAUSE_MS) {
      setStatus('paused')
      return
    }
    setStatus('active')
    const changed = !lastSent || meanDifference(gray, lastSent) > SCENE_CHANGE_THRESHOLD
    if (changed && !encoding && now - lastSentAt >= MIN_SEND_GAP_MS) void sendFrame(gray)
  }, SAMPLE_EVERY_MS)

  return {
    stop() {
      if (stopped) return
      stopped = true
      window.clearInterval(timer)
      stream.getTracks().forEach((track) => track.stop())
      video.pause()
      video.srcObject = null
    },
    noteActivity() {
      lastActivityAt = Date.now()
      if (!stopped) setStatus('active')
    },
    pause() {
      lastActivityAt = 0
      lastSent = null
      if (!stopped) setStatus('paused')
    },
  }
}
