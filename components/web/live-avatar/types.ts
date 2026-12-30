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
}

/** Return a cleanup function to close the socket and release the microphone. */
export type LiveBackendConnector = (
  bridge: LiveBackendBridge,
) => void | (() => void) | Promise<void | (() => void)>
