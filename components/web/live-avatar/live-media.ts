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

type PlayerOwner = {
  onLevel?: (level: number | null) => void
  onDrained?: () => void
}

type SharedOutput = {
  context: AudioContext
  analyser: AnalyserNode
  levels: Float32Array<ArrayBuffer>
  sources: Set<AudioBufferSourceNode>
  nextStart: number
  frame: number
  owner: PlayerOwner | null
}

/** One AudioContext and one queue for the whole page, so only one PpGrillo voice can ever play. */
let sharedOutput: SharedOutput | null = null
let cloudVoiceActive = false

function getSharedOutput(): SharedOutput {
  if (sharedOutput && sharedOutput.context.state !== 'closed') return sharedOutput
  const AudioContextClass = getAudioContextClass()
  if (!AudioContextClass) throw new Error('Audio playback is not supported in this browser')
  const context = new AudioContextClass()
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  analyser.connect(context.destination)
  sharedOutput = {
    context,
    analyser,
    levels: new Float32Array(analyser.fftSize),
    sources: new Set(),
    nextStart: 0,
    frame: 0,
    owner: null,
  }
  return sharedOutput
}

function stopMeter(output: SharedOutput) {
  cancelAnimationFrame(output.frame)
  output.frame = 0
  output.owner?.onLevel?.(null)
}

function clearQueue(output: SharedOutput) {
  output.sources.forEach((node) => {
    node.onended = null
    try {
      node.stop()
    } catch {}
  })
  output.sources.clear()
  output.nextStart = 0
  stopMeter(output)
}

function cancelBrowserSpeech() {
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
}

/** Stops every PpGrillo voice: the queued Gemini PCM audio and any browser text-to-speech. */
export function stopAllLiveAudio() {
  if (sharedOutput) clearQueue(sharedOutput)
  cancelBrowserSpeech()
}

/**
 * Stops all voices, the level meter loop, and tears down the AnalyserNode and its AudioContext.
 * The next player acquisition builds a fresh output graph.
 */
export function releaseLiveAudioOutput() {
  cancelBrowserSpeech()
  const output = sharedOutput
  if (!output) return
  sharedOutput = null
  clearQueue(output)
  output.owner = null
  output.analyser.disconnect()
  void output.context.close().catch(() => undefined)
}

/** While the Cloud Run socket is open, browser text-to-speech stays off so Gemini is the only voice. */
export function setCloudVoiceActive(active: boolean) {
  cloudVoiceActive = active
  if (active) cancelBrowserSpeech()
}

export function isCloudVoiceActive() {
  return cloudVoiceActive
}

/**
 * Takes over the shared 24 kHz PCM16 queue for Gemini Live output and reports its amplitude for
 * lip-sync. Acquiring it stops whatever the previous owner was still playing.
 */
export function acquirePcmPlayer(owner: PlayerOwner = {}, sampleRate = SPEAKER_SAMPLE_RATE): PcmPlayer {
  const output = getSharedOutput()
  stopAllLiveAudio()
  output.owner = owner
  void output.context.resume().catch(() => undefined)
  const owns = () => output.owner === owner

  function tick() {
    if (!owns()) return
    output.analyser.getFloatTimeDomainData(output.levels)
    owner.onLevel?.(Math.min(1, rms(output.levels) * 5))
    output.frame = requestAnimationFrame(tick)
  }

  return {
    enqueue(pcm16) {
      if (!owns()) return
      const samples = new Int16Array(pcm16)
      if (samples.length === 0) return
      const { context } = output
      const buffer = context.createBuffer(1, samples.length, sampleRate)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 0x8000
      const node = context.createBufferSource()
      node.buffer = buffer
      node.connect(output.analyser)
      output.nextStart = Math.max(output.nextStart, context.currentTime + 0.05)
      node.start(output.nextStart)
      output.nextStart += buffer.duration
      output.sources.add(node)
      if (!output.frame) output.frame = requestAnimationFrame(tick)
      node.onended = () => {
        output.sources.delete(node)
        if (output.sources.size === 0 && owns()) {
          stopMeter(output)
          owner.onDrained?.()
        }
      }
    },
    clear() {
      if (owns()) clearQueue(output)
    },
    isPlaying: () => owns() && output.sources.size > 0,
    close() {
      if (!owns()) return
      clearQueue(output)
      output.owner = null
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
