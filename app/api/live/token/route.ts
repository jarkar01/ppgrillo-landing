import { readParentSession, readTrialSession } from '@/lib/parent-session'
import { getLiveBridgeSecret, signLiveBridgeToken } from '@/lib/live-bridge-token'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

function isSameOrigin(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site'
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get('host')
  } catch {
    return false
  }
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response(null, { status: 403, headers: noStore })

  const secret = getLiveBridgeSecret()
  if (!secret) return new Response(null, { status: 503, headers: noStore })

  const sub = (await readParentSession()) ? 'parent' : (await readTrialSession()) ? 'trial' : 'anonymous'
  return Response.json(signLiveBridgeToken(secret, sub), { headers: noStore })
}
