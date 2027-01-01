/** Public Cloud Run bridge to Vertex AI Gemini Live. */
export const DEFAULT_LIVE_BRIDGE_URL = 'wss://ppgrillo-live-396709438641.us-central1.run.app/live'

/**
 * WebSocket URL the live modal connects to. `NEXT_PUBLIC_LIVE_BRIDGE_URL` overrides the default without a code change.
 * The connection is unauthenticated: the bridge is open to anyone who knows this URL.
 */
export const LIVE_BRIDGE_URL: string = process.env.NEXT_PUBLIC_LIVE_BRIDGE_URL?.trim() || DEFAULT_LIVE_BRIDGE_URL

export function isLiveBridgeUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === 'wss:' || (protocol === 'ws:' && (hostname === 'localhost' || hostname === '127.0.0.1'))
  } catch {
    return false
  }
}

/** Gives up on the bridge and falls back to the local demo after this long. */
export const LIVE_BRIDGE_CONNECT_TIMEOUT_MS = 8000
