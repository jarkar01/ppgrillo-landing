'use client'

import { LIVE_BRIDGE_CONNECT_TIMEOUT_MS, LIVE_BRIDGE_URL, isLiveBridgeUrl } from '@/lib/live-bridge-config'
import { LiveBridgeError, type LiveBridgeFailure } from '@/components/web/live-avatar/live-bridge-error'
import {
  MIC_SAMPLE_RATE,
  arrayBufferToBase64,
  acquirePcmPlayer,
  base64ToArrayBuffer,
  imageToJpegBase64,
  setCloudVoiceActive,
  startMicrophone,
  type MicrophoneHandle,
} from '@/components/web/live-avatar/live-media'
import {
  LIVE_AVATAR_STATES,
  type LiveAvatarState,
  type LiveBackendConnector,
  type LiveSessionHandle,
} from '@/components/web/live-avatar/types'

/**
 * Wire protocol with the Cloud Run bridge (JSON text frames).
 *
 * Client → bridge:
 *   { type: 'setup', language: 'es' | 'en', languageCode: 'es-US' | 'en-US' }
 *   { type: 'audio', mimeType: 'audio/pcm;rate=16000', data: <base64 PCM16> }
 *   { type: 'image', mimeType: 'image/jpeg', data: <base64> }
 *   { type: 'frame', mimeType: 'image/jpeg', data: <base64> }   passive Live camera context (no turn)
 *   { type: 'text', text: string }
 *   { type: 'end' }
 *
 * Bridge → client:
 *   { type: 'ready' }                                   setup accepted by Gemini Live
 *   { type: 'audio', data: <base64 PCM16 @ 24 kHz> }   tutor speech
 *   { type: 'transcript', text: string }               tutor caption (optional)
 *   { type: 'state', state: LiveAvatarState }          explicit avatar state (optional)
 *   { type: 'interrupted' }                            student barged in: drop queued audio
 *   { type: 'turn_complete' }
 *   { type: 'celebrate' }                              task solved
 */
type BridgeMessage =
  | { type: 'ready' }
  | { type: 'audio'; data: string }
  | { type: 'transcript'; text: string }
  | { type: 'state'; state: LiveAvatarState }
  | { type: 'interrupted' }
  | { type: 'turn_complete' }
  | { type: 'celebrate' }

function openSocket(url: string, signal: AbortSignal) {
  return new Promise<WebSocket>((resolve, reject) => {
    const socket = new WebSocket(url)
    const settle = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      socket.onopen = socket.onerror = socket.onclose = null
    }
    const fail = (error: Error) => {
      settle()
      if (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN) socket.close()
      reject(error)
    }
    const onAbort = () => fail(new Error('Aborted'))
    const timer = setTimeout(() => fail(new LiveBridgeError({ kind: 'timeout' })), LIVE_BRIDGE_CONNECT_TIMEOUT_MS)
    signal.addEventListener('abort', onAbort, { once: true })
    socket.onopen = () => {
      settle()
      resolve(socket)
    }
    // A rejected handshake fires `error` and then `close` (code 1006); wait for `close` to report its code.
    socket.onerror = null
    socket.onclose = (event) => fail(new LiveBridgeError({ kind: 'closed', closeCode: event.code || undefined }))
  })
}

/** Asks the server to repeat the handshake, since browsers hide the HTTP status of a rejected WebSocket upgrade. */
async function diagnoseHandshake(fallback: LiveBridgeFailure): Promise<LiveBridgeFailure> {
  try {
    const response = await fetch('/api/live/diagnose', { method: 'POST', cache: 'no-store' })
    if (!response.ok) return fallback
    const result = (await response.json()) as LiveBridgeFailure | { ok: true }
    return 'kind' in result ? result : fallback
  } catch {
    return fallback
  }
}

function parseMessage(raw: unknown): BridgeMessage | null {
  if (typeof raw !== 'string') return null
  try {
    const message = JSON.parse(raw) as BridgeMessage
    if (message.type === 'state' && !LIVE_AVATAR_STATES.includes(message.state)) return null
    return message
  } catch {
    return null
  }
}

/** A dropped session is reopened this many times before the modal falls back to the local demo. */
const MAX_RECONNECTS = 2
const RECONNECT_DELAY_MS = 600

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })

export function createLiveBridgeConnector(url: string): LiveBackendConnector {
  return async (bridge) => {
    let turnComplete = false
    let micActive = false
    const resting = () => (micActive ? 'listening' : 'idle')
    // Acquired before the first await so browsers treat playback as part of the student's tap.
    const player = acquirePcmPlayer({
      onLevel: bridge.setMouthLevel,
      onDrained: () => {
        if (turnComplete) bridge.setAvatarState(resting())
      },
    })

    let socket: WebSocket
    try {
      socket = await openSocket(url, bridge.signal)
    } catch (error) {
      player.close()
      if (error instanceof LiveBridgeError && error.failure.kind === 'closed' && !bridge.signal.aborted) {
        throw new LiveBridgeError(await diagnoseHandshake(error.failure))
      }
      throw error
    }
    setCloudVoiceActive(true)

    const send = (payload: object) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload))
    }
    const sendSetup = () => send({ type: 'setup', language: bridge.language, languageCode: bridge.languageCode })

    let closed = false
    let started = false
    let dropped: LiveBridgeFailure | null = null
    let reconnectsLeft = MAX_RECONNECTS
    let microphone: MicrophoneHandle | null = null

    const detach = (target: WebSocket) => {
      target.onmessage = target.onclose = target.onerror = null
    }

    const close = () => {
      if (closed) return
      closed = true
      microphone?.stop()
      player.close()
      setCloudVoiceActive(false)
      detach(socket)
      send({ type: 'end' })
      socket.close()
    }

    const handleMessage = (event: MessageEvent) => {
      const message = parseMessage(event.data)
      if (!message) return
      switch (message.type) {
        case 'ready':
          reconnectsLeft = MAX_RECONNECTS
          bridge.setAvatarState(resting())
          break
        case 'audio':
          reconnectsLeft = MAX_RECONNECTS
          turnComplete = false
          bridge.setAvatarState('speaking')
          player.enqueue(base64ToArrayBuffer(message.data))
          break
        case 'transcript':
          bridge.setCaption(message.text)
          break
        case 'state':
          bridge.setAvatarState(message.state)
          break
        case 'interrupted':
          player.clear()
          bridge.setAvatarState('listening')
          bridge.onInterrupted?.()
          break
        case 'turn_complete':
          turnComplete = true
          if (!player.isPlaying()) bridge.setAvatarState(resting())
          break
        case 'celebrate':
          bridge.setAvatarState('celebrate')
          break
      }
    }

    /** Reopens the socket after a brief drop; only a drop that survives every retry ends the cloud session. */
    async function recover(failure: LiveBridgeFailure) {
      player.clear()
      turnComplete = true
      bridge.setAvatarState('thinking')
      while (reconnectsLeft > 0) {
        reconnectsLeft--
        await wait(RECONNECT_DELAY_MS * (MAX_RECONNECTS - reconnectsLeft), bridge.signal)
        if (closed || bridge.signal.aborted) return
        try {
          const next = await openSocket(url, bridge.signal)
          if (closed || bridge.signal.aborted) {
            next.close()
            return
          }
          attach(next)
          sendSetup()
          return
        } catch (error) {
          if (bridge.signal.aborted) return
          if (error instanceof LiveBridgeError) failure = error.failure
        }
      }
      close()
      bridge.onDisconnect(failure)
    }

    function attach(next: WebSocket) {
      socket = next
      next.onmessage = handleMessage
      // `error` is always followed by `close`, which carries the code and reason the bridge sent.
      next.onerror = null
      next.onclose = (event) => {
        if (closed || socket !== next) return
        detach(next)
        const failure: LiveBridgeFailure = {
          kind: 'dropped',
          closeCode: event.code || undefined,
          reason: event.reason || undefined,
        }
        if (!started) {
          dropped = failure
          close()
          return
        }
        void recover(failure)
      }
    }

    attach(socket)
    sendSetup()
    bridge.setAvatarState('thinking')

    try {
      microphone = await startMicrophone({
        onChunk: (pcm16) =>
          send({ type: 'audio', mimeType: `audio/pcm;rate=${MIC_SAMPLE_RATE}`, data: arrayBufferToBase64(pcm16) }),
      })
      micActive = true
    } catch (error) {
      console.warn('[live-avatar] Microphone unavailable; text and photos still work.', error)
    }
    if (closed || bridge.signal.aborted) {
      microphone?.stop()
      close()
      if (dropped && !bridge.signal.aborted) throw new LiveBridgeError(dropped)
      throw new Error('Live session ended while starting')
    }
    started = true

    const handle: LiveSessionHandle = {
      close,
      microphone: micActive,
      async sendImage(image) {
        bridge.setAvatarState('thinking')
        send({ type: 'image', ...(await imageToJpegBase64(image)) })
      },
      async sendFrame(frame) {
        if (closed) return
        send({ type: 'frame', ...(await imageToJpegBase64(frame, 768)) })
      },
      sendText(text) {
        bridge.setAvatarState('thinking')
        send({ type: 'text', text })
      },
    }
    return handle
  }
}

/** Uses the Cloud Run bridge when `LIVE_BRIDGE_URL` is a valid WebSocket URL; otherwise the modal runs its local demo. */
export const liveBackendConnector: LiveBackendConnector | undefined = isLiveBridgeUrl(LIVE_BRIDGE_URL)
  ? createLiveBridgeConnector(LIVE_BRIDGE_URL)
  : undefined
