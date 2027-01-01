import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  LIVE_ORDER_REFERENCE_PREFIX,
  checkoutPrice,
  checkoutTitle,
  type CheckoutItem,
} from '@/lib/live-plans'

export const runtime = 'nodejs'

const itemSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('plan'), plan_id: z.enum(['chat_plus', 'voice', 'live']) }),
  z.object({
    kind: z.literal('addon'),
    addon_sku: z.enum(['addon_chat_free', 'addon_chat_plus', 'addon_voice', 'addon_live']),
  }),
])

const bodySchema = z.object({
  item: itemSchema,
  user_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  amount_mxn: z.number().int().positive().max(10_000),
  provider: z.enum(['mercadopago', 'stripe']).default('mercadopago'),
})

async function createMercadoPagoPreference(item: CheckoutItem, userId: string, amount: number, origin: string) {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN
  if (!token) return null
  const id = item.kind === 'plan' ? item.plan_id : item.addon_sku
  const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify({
      items: [{ title: checkoutTitle(item), quantity: 1, unit_price: amount, currency_id: 'MXN' }],
      external_reference: `${LIVE_ORDER_REFERENCE_PREFIX}${item.kind}:${id}:${userId}:${randomUUID()}`,
      back_urls: { success: `${origin}/app`, pending: `${origin}/app`, failure: `${origin}/app` },
      auto_return: 'approved',
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) {
    console.error('[live-checkout] Mercado Pago preference failed:', res.status, await res.text())
    return null
  }
  const data = (await res.json()) as { init_point?: string }
  return data.init_point ?? null
}

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return Response.json({ error: 'Solicitud de pago inválida.' }, { status: 400 })
  }
  const { item, user_id, amount_mxn, provider } = parsed.data

  // The price always comes from the server catalog; a mismatch means a stale or tampered client.
  const amount = checkoutPrice(item)
  if (amount !== amount_mxn) {
    return Response.json({ error: 'El precio cambió. Actualiza la página e inténtalo de nuevo.' }, { status: 409 })
  }

  if (provider === 'stripe') {
    return Response.json({ error: 'El pago con tarjeta internacional aún no está disponible.' }, { status: 501 })
  }

  const url = await createMercadoPagoPreference(item, user_id, amount, new URL(req.url).origin)
  if (!url) {
    return Response.json({ error: 'No pudimos abrir el pago. Inténtalo de nuevo en un momento.' }, { status: 502 })
  }
  return Response.json({ provider: 'mercadopago', url, amount_mxn: amount })
}
