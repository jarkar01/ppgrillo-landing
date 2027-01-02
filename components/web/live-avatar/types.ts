export const LIVE_AVATAR_STATES = ['idle', 'listening', 'thinking', 'speaking', 'celebrate'] as const
export type LiveAvatarState = (typeof LIVE_AVATAR_STATES)[number]

export type LiveLanguage = 'es' | 'en'

/** BCP-47 codes accepted by Gemini Live `speechConfig.languageCode`. */
export const LIVE_LANGUAGE_CODES: Record<LiveLanguage, 'es-US' | 'en-US'> = {
  es: 'es-US',
  en: 'en-US',
}

/**
 * Handed to `onConnectLiveBackend` so a Cloud Run / Vertex AI Gemini Live WebSocket
 * can drive the avatar without knowing anything about its UI.
 */
export type LiveBackendBridge = {
  language: LiveLanguage
  languageCode: (typeof LIVE_LANGUAGE_CODES)[LiveLanguage]
  setAvatarState: (state: LiveAvatarState) => void
  /** Output audio amplitude (0–1) for lip-sync; pass `null` to fall back to the simulated mouth. */
  setMouthLevel: (level: number | null) => void
  /** Aborted when the student ends the session, switches language, or closes the modal. */
  signal: AbortSignal
  /** Call when the backend drops mid-session; the modal falls back to the local demo and shows `failure`. */
  onDisconnect: (failure?: import('@/components/web/live-avatar/live-bridge-error').LiveBridgeFailure) => void
  /** Optional tutor caption (transcript of what PpGrillo is saying). */
  setCaption: (text: string | null) => void
  /** The student barged in: queued audio was dropped; the UI pauses passive camera frames. */
  onInterrupted?: () => void
}

/** Live session controls returned by a connector (WebSocket bridge or the local demo). */
export type LiveSessionHandle = {
  close: () => void
  /** Whether the microphone is streaming. When false, the student can still type or send a photo. */
  microphone: boolean
  sendImage: (image: Blob) => void | Promise<void>
  /** Passive Live camera frame: context only, never starts a tutor turn by itself. */
  sendFrame?: (frame: Blob) => void | Promise<void>
  sendText: (text: string) => void
}

/** Return a session handle, or a cleanup function, to close the socket and release the microphone. */
export type LiveBackendConnector = (
  bridge: LiveBackendBridge,
) => void | (() => void) | LiveSessionHandle | Promise<void | (() => void) | LiveSessionHandle>
