import { readParentSession, readTrialSession } from '@/lib/parent-session'
import { getLiveBridgeSecret, signLiveBridgeToken } from '@/lib/live-bridge-token'
import { isSameOriginRequest } from '@/lib/same-origin'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return new Response(null, { status: 403, headers: noStore })

  const secret = getLiveBridgeSecret()
  if (!secret) return new Response(null, { status: 503, headers: noStore })

  const sub = (await readParentSession()) ? 'parent' : (await readTrialSession()) ? 'trial' : 'anonymous'
  return Response.json(signLiveBridgeToken(secret, sub), { headers: noStore })
}
