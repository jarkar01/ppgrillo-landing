import { after } from 'next/server'
import { z } from 'zod'
import { sanitizeAttribution, toEntryMode } from '@/lib/attribution'
import { readParentSession, readTrialSession } from '@/lib/parent-session'
import { recordFunnelEvent } from '@/lib/trial-users'

/** Only client-observable events are accepted here; the tutor route records the rest server-side. */
const bodySchema = z.object({
  event: z.enum(['paywall_viewed', 'demo_clicked', 'real_task_started', 'save_link_clicked', 'live_avatar_opened']),
  taskNumber: z.number().int().min(0).max(100),
  attribution: z.unknown().optional(),
  entryMode: z.unknown().optional(),
})

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return new Response(null, { status: 400 })

  const hasParentEmail = Boolean((await readParentSession()) ?? (await readTrialSession()))
  const userAgent = req.headers.get('user-agent')
  const { event, taskNumber, attribution, entryMode } = parsed.data
  after(() =>
    recordFunnelEvent({
      event,
      taskNumber,
      hasImage: false,
      userAgent,
      attribution: sanitizeAttribution(attribution),
      entryMode: toEntryMode(entryMode),
      hasParentEmail,
    }),
  )
  return new Response(null, { status: 204 })
}
