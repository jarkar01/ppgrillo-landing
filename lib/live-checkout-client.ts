'use client'

import { checkoutPrice, type CheckoutItem } from '@/lib/live-plans'

export type CheckoutProvider = 'mercadopago' | 'stripe'

export type CheckoutPayload = CheckoutItem & {
  user_id: string
  amount_mxn: number
  provider: CheckoutProvider
}

export type CheckoutResult =
  | { status: 'redirect'; url: string }
  | { status: 'simulated' }
  | { status: 'error'; message: string }

/** Local dev and Vercel previews simulate payments so the demo and visual audits never charge. */
export const SIMULATED_CHECKOUT =
  process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview'

const USER_ID_KEY = 'ppgrillo-live-user-id'

export function getLiveUserId(): string {
  try {
    const saved = window.localStorage.getItem(USER_ID_KEY)
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved
    const created = `anon_${crypto.randomUUID().replaceAll('-', '')}`
    window.localStorage.setItem(USER_ID_KEY, created)
    return created
  } catch {
    return `anon_${crypto.randomUUID().replaceAll('-', '')}`
  }
}

export function buildCheckoutPayload(item: CheckoutItem, userId: string, provider: CheckoutProvider = 'mercadopago'): CheckoutPayload {
  return { ...item, user_id: userId, amount_mxn: checkoutPrice(item), provider }
}

export async function startLiveCheckout(payload: CheckoutPayload): Promise<CheckoutResult> {
  if (SIMULATED_CHECKOUT) return { status: 'simulated' }
  const { user_id, amount_mxn, provider, ...item } = payload
  try {
    const res = await fetch('/api/web/live-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item, user_id, amount_mxn, provider }),
    })
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
    if (!res.ok || !data.url) return { status: 'error', message: data.error ?? 'No pudimos abrir el pago.' }
    return { status: 'redirect', url: data.url }
  } catch {
    return { status: 'error', message: 'Sin conexión. Inténtalo de nuevo.' }
  }
}

/** Opens checkout in a new tab inside the v0/iframe preview, otherwise in the same tab. */
export function openCheckout(url: string) {
  if (window.self !== window.top) window.open(url, '_blank', 'noopener,noreferrer')
  else window.location.assign(url)
}
