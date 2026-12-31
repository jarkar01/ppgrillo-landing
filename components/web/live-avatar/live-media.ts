'use client'

export const MIC_SAMPLE_RATE = 16000
export const SPEAKER_SAMPLE_RATE = 24000

type AudioContextConstructor = typeof AudioContext

function getAudioContextClass(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext ??
    null
  )
}

export function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step))
  }
  return btoa(binary)
}

export function base64ToArrayBuffer(base64: string) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

function downsampleToPcm16(input: Float32Array, inputRate: number, outputRate: number) {
  const ratio = inputRate / outputRate
  const length = Math.floor(input.length / ratio)
  const output = new Int16Array(length)
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    const sample = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)))
    output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return output
}

function rms(samples: Float32Array) {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

export type MicrophoneHandle = { stop: () => void }

/**
 * Captures the microphone and emits 16 kHz mono PCM16 chunks (~85 ms each), the format
 * Gemini Live expects for `realtimeInput.audio`, plus a 0–1 input level for voice activity.
 */
export async function startMicrophone({
  onChunk,
  onLevel,
}: {
  onChunk?: (pcm16: ArrayBuffer) => void
  onLevel?: (level: number) => void
}): Promise<MicrophoneHandle> {
  const AudioContextClass = getAudioContextClass()
  if (!AudioContextClass || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is not supported in this browser')
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const context = new AudioContextClass()
  await context.resume().catch(() => undefined)
  const source = context.createMediaStreamSource(stream)
  // ScriptProcessor keeps this dependency-free (no separate worklet file); chunks are small enough for live audio.
  const processor = context.createScriptProcessor(4096, 1, 1)
  const mute = context.createGain()
  mute.gain.value = 0

  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0)
    onLevel?.(Math.min(1, rms(input) * 4))
    if (onChunk) onChunk(downsampleToPcm16(input, context.sampleRate, MIC_SAMPLE_RATE).buffer)
  }

  source.connect(processor)
  processor.connect(mute)
  mute.connect(context.destination)

  return {
    stop() {
      processor.onaudioprocess = null
      source.disconnect()
      processor.disconnect()
      mute.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      void context.close().catch(() => undefined)
    },
  }
}

export type PcmPlayer = {
  enqueue: (pcm16: ArrayBuffer) => void
  /** Drops queued audio when the student interrupts. */
  clear: () => void
  isPlaying: () => boolean
  close: () => void
}

/** Plays 24 kHz PCM16 output from Gemini Live and reports its amplitude for lip-sync. */
export function createPcmPlayer({
  sampleRate = SPEAKER_SAMPLE_RATE,
  onLevel,
  onDrained,
}: {
  sampleRate?: number
  onLevel?: (level: number | null) => void
  onDrained?: () => void
} = {}): PcmPlayer {
  const AudioContextClass = getAudioContextClass()
  if (!AudioContextClass) throw new Error('Audio playback is not supported in this browser')
  const context = new AudioContextClass()
  void context.resume().catch(() => undefined)
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  analyser.connect(context.destination)
  const levels = new Float32Array(analyser.fftSize)
  const sources = new Set<AudioBufferSourceNode>()
  let nextStart = 0
  let frame = 0

  function tick() {
    analyser.getFloatTimeDomainData(levels)
    onLevel?.(Math.min(1, rms(levels) * 5))
    frame = requestAnimationFrame(tick)
  }

  function stopMeter() {
    cancelAnimationFrame(frame)
    frame = 0
    onLevel?.(null)
  }

  return {
    enqueue(pcm16) {
      const samples = new Int16Array(pcm16)
      if (samples.length === 0) return
      const buffer = context.createBuffer(1, samples.length, sampleRate)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 0x8000
      const node = context.createBufferSource()
      node.buffer = buffer
      node.connect(analyser)
      nextStart = Math.max(nextStart, context.currentTime + 0.05)
      node.start(nextStart)
      nextStart += buffer.duration
      sources.add(node)
      if (!frame) frame = requestAnimationFrame(tick)
      node.onended = () => {
        sources.delete(node)
        if (sources.size === 0) {
          stopMeter()
          onDrained?.()
        }
      }
    },
    clear() {
      sources.forEach((node) => {
        node.onended = null
        node.stop()
      })
      sources.clear()
      nextStart = 0
      stopMeter()
    },
    isPlaying: () => sources.size > 0,
    close() {
      this.clear()
      void context.close().catch(() => undefined)
    },
  }
}

/** Downscales a photo to a JPEG small enough to send over the live socket. */
export async function imageToJpegBase64(image: Blob, maxSide = 1024) {
  const bitmap = await createImageBitmap(image)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new Error('Could not encode the photo')
  return { mimeType: 'image/jpeg' as const, data: arrayBufferToBase64(await blob.arrayBuffer()) }
}
