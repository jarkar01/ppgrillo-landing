/**
 * WebSocket URL of the Cloud Run bridge to Vertex AI Gemini Live, e.g. `wss://ppgrillo-live-xxxx.run.app/live`.
 * Empty until the service is deployed: the live modal then runs its local demo instead.
 * Can be set without a code change through `NEXT_PUBLIC_LIVE_BRIDGE_URL`.
 */
export const LIVE_BRIDGE_URL: string = process.env.NEXT_PUBLIC_LIVE_BRIDGE_URL?.trim() || ''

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
