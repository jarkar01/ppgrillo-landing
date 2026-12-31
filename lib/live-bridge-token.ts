import { createHmac, randomBytes } from 'node:crypto'

/** Short enough that a leaked URL is useless, long enough to cover the WebSocket handshake. */
export const LIVE_BRIDGE_TOKEN_TTL_SECONDS = 60

export type LiveBridgeTokenPayload = {
  v: 1
  /** Audience: the bridge must reject tokens minted for anything else. */
  aud: 'ppgrillo-live'
  iat: number
  exp: number
  /** Single-use nonce; the bridge may remember it until `exp` to block replays. */
  jti: string
  /** Who asked for the token, as far as this app knows. Informational only. */
  sub: 'parent' | 'trial' | 'anonymous'
}

export function getLiveBridgeSecret() {
  const secret = process.env.LIVE_BRIDGE_SECRET?.trim()
  return secret && secret.length >= 32 ? secret : null
}

/**
 * Token format: `<base64url(JSON payload)>.<base64url(HMAC-SHA256(payload part, LIVE_BRIDGE_SECRET))>`.
 * The Cloud Run bridge verifies it with the same secret before opening a Gemini Live session.
 */
export function signLiveBridgeToken(secret: string, sub: LiveBridgeTokenPayload['sub']) {
  const now = Math.floor(Date.now() / 1000)
  const payload: LiveBridgeTokenPayload = {
    v: 1,
    aud: 'ppgrillo-live',
    iat: now,
    exp: now + LIVE_BRIDGE_TOKEN_TTL_SECONDS,
    jti: randomBytes(16).toString('base64url'),
    sub,
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = createHmac('sha256', secret).update(body).digest('base64url')
  return { token: `${body}.${signature}`, expiresAt: payload.exp }
}
