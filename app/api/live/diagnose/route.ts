import { randomBytes } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LiveBridgeFailure } from '@/components/web/live-avatar/live-bridge-error'
import { LIVE_BRIDGE_CONNECT_TIMEOUT_MS, LIVE_BRIDGE_URL, isLiveBridgeUrl } from '@/lib/live-bridge-config'
import { getLiveBridgeSecret, signLiveBridgeToken } from '@/lib/live-bridge-token'
import { isSameOriginRequest } from '@/lib/same-origin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const noStore = { 'Cache-Control': 'no-store' }
/** Body of the 403 page Google Frontend serves when Cloud Run's invoker IAM check rejects a request. */
const CLOUD_RUN_IAM_MARKER = 'does not have permission'

type ProbeResult = { ok: true } | LiveBridgeFailure

/**
 * Browsers hide the HTTP status of a failed WebSocket handshake (they only report close code 1006),
 * so the modal asks this route to repeat the handshake against the configured bridge and report what happened.
 * Only the server-configured `LIVE_BRIDGE_URL` is probed; the client cannot choose the target.
 */
function probeHandshake(target: URL): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const secure = target.protocol === 'wss:'
    const url = new URL(target)
    url.protocol = secure ? 'https:' : 'http:'
    const request = (secure ? httpsRequest : httpRequest)(url, {
      method: 'GET',
      timeout: LIVE_BRIDGE_CONNECT_TIMEOUT_MS,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
      },
    })
    request.on('upgrade', (_response, socket) => {
      socket.destroy()
      resolve({ ok: true })
    })
    request.on('response', (response) => {
      const status = response.statusCode ?? 0
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => {
        if (body.length < 2048) body += chunk
      })
      response.on('end', () => {
        const iam = status === 403 && /google frontend/i.test(String(response.headers.server)) && body.includes(CLOUD_RUN_IAM_MARKER)
        resolve({ kind: 'http', status, iam })
      })
      response.on('error', () => resolve({ kind: 'http', status, iam: false }))
    })
    request.on('timeout', () => {
      request.destroy()
      resolve({ kind: 'timeout' })
    })
    request.on('error', () => resolve({ kind: 'unreachable' }))
    request.end()
  })
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return new Response(null, { status: 403, headers: noStore })
  if (!isLiveBridgeUrl(LIVE_BRIDGE_URL)) return new Response(null, { status: 404, headers: noStore })

  const secret = getLiveBridgeSecret()
  if (!secret) return Response.json({ kind: 'token', status: 503 } satisfies LiveBridgeFailure, { headers: noStore })

  const target = new URL(LIVE_BRIDGE_URL)
  target.searchParams.set('token', signLiveBridgeToken(secret, 'anonymous').token)
  const result = await probeHandshake(target)
  console.warn('[live-bridge] Handshake probe:', result)
  return Response.json(result, { headers: noStore })
}
