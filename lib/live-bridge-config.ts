/** Public Cloud Run bridge to Vertex AI Gemini Live. */
export const DEFAULT_LIVE_BRIDGE_URL = 'wss://ppgrillo-live-76wjgbygva-uc.a.run.app/live'

/**
 * WebSocket URL the live modal connects to. The connection is unauthenticated: the bridge is open to anyone who
 * knows this URL. `NEXT_PUBLIC_LIVE_BRIDGE_URL` is intentionally ignored because it still points at the previous
 * Cloud Run hostname; set `NEXT_PUBLIC_LIVE_BRIDGE_URL_OVERRIDE` to point at a different bridge (e.g. local dev).
 */
export const LIVE_BRIDGE_URL: string =
  process.env.NEXT_PUBLIC_LIVE_BRIDGE_URL_OVERRIDE?.trim() || DEFAULT_LIVE_BRIDGE_URL

export const LIVE_BRIDGE_HOST = (() => {
  try {
    return new URL(LIVE_BRIDGE_URL).host
  } catch {
    return LIVE_BRIDGE_URL
  }
})()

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
