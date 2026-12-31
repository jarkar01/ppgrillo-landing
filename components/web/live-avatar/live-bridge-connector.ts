'use client'

import { LIVE_BRIDGE_CONNECT_TIMEOUT_MS, LIVE_BRIDGE_URL, isLiveBridgeUrl } from '@/lib/live-bridge-config'
import { LiveBridgeError, type LiveBridgeFailure } from '@/components/web/live-avatar/live-bridge-error'
import {
  MIC_SAMPLE_RATE,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  createPcmPlayer,
  imageToJpegBase64,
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

/** Fetches a short-lived signed token and appends it as `?token=`; throws so the modal falls back to the demo. */
async function withBridgeToken(url: string, signal: AbortSignal) {
  const response = await fetch('/api/live/token', { method: 'POST', cache: 'no-store', signal })
  if (!response.ok) throw new LiveBridgeError({ kind: 'token', status: response.status })
  const { token } = (await response.json()) as { token?: unknown }
  if (typeof token !== 'string' || !token) throw new LiveBridgeError({ kind: 'token', status: response.status })
  const signedUrl = new URL(url)
  signedUrl.searchParams.set('token', token)
  return signedUrl.toString()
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

export function createLiveBridgeConnector(url: string): LiveBackendConnector {
  return async (bridge) => {
    // Created before the first await so browsers treat playback as part of the student's tap.
    let turnComplete = false
    let micActive = false
    const player = createPcmPlayer({
      onLevel: bridge.setMouthLevel,
      onDrained: () => {
        if (turnComplete) bridge.setAvatarState(micActive ? 'listening' : 'idle')
      },
    })

    let socket: WebSocket
    try {
      socket = await openSocket(await withBridgeToken(url, bridge.signal), bridge.signal)
    } catch (error) {
      player.close()
      if (error instanceof LiveBridgeError && error.failure.kind === 'closed' && !bridge.signal.aborted) {
        throw new LiveBridgeError(await diagnoseHandshake(error.failure))
      }
      throw error
    }

    const send = (payload: object) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload))
    }

    let closed = false
    let microphone: MicrophoneHandle | null = null

    const close = () => {
      if (closed) return
      closed = true
      microphone?.stop()
      player.close()
      socket.onmessage = socket.onclose = socket.onerror = null
      send({ type: 'end' })
      socket.close()
    }

    socket.onmessage = (event) => {
      const message = parseMessage(event.data)
      if (!message) return
      switch (message.type) {
        case 'ready':
          bridge.setAvatarState(micActive ? 'listening' : 'idle')
          break
        case 'audio':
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
          break
        case 'turn_complete':
          turnComplete = true
          if (!player.isPlaying()) bridge.setAvatarState(micActive ? 'listening' : 'idle')
          break
        case 'celebrate':
          bridge.setAvatarState('celebrate')
          break
      }
    }
    socket.onclose = socket.onerror = () => {
      if (closed) return
      close()
      bridge.onDisconnect()
    }

    send({ type: 'setup', language: bridge.language, languageCode: bridge.languageCode })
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
      throw new Error('Live session ended while starting')
    }

    const handle: LiveSessionHandle = {
      close,
      microphone: micActive,
      async sendImage(image) {
        bridge.setAvatarState('thinking')
        send({ type: 'image', ...(await imageToJpegBase64(image)) })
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
