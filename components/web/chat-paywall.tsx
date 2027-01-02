'use client'

import { Lock } from 'lucide-react'
import { CheckoutButton } from '@/components/web/checkout-button'
import { EmailLogin } from '@/components/web/email-login'
import {
  FREE_MONTHLY_TASKS,
  MEDIA_FALLBACK_NOTE,
  STANDARD_MONTHLY_TASKS,
  STANDARD_PRICE_MXN,
  type BillingPeriod,
  type PaidPlanId,
} from '@/lib/plans'

type PaywallOption = {
  plan: PaidPlanId
  period: BillingPeriod
  name: string
  price: string
  detail: string
  bestFor: string
  featured?: boolean
}

const OPTIONS: PaywallOption[] = [
  {
    plan: 'standard',
    period: 'monthly',
    name: 'Chat Plus',
    price: `$${STANDARD_PRICE_MXN} MXN/mes`,
    detail: `${STANDARD_MONTHLY_TASKS} tareas de chat socrático al mes + reportes semanales para papás. Recarga: +20 tareas por $19 MXN.`,
    bestFor: 'Ideal si hay tarea casi todos los días.',
    featured: true,
  },
]

export function ChatPaywall({ firstName }: { firstName: string }) {
  return (
    <section
      ref={(node) => node?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      aria-labelledby="paywall-title"
      className="flex flex-col gap-4 rounded-3xl border-2 border-[#25D366] bg-white p-5"
    >
      <div className="flex flex-col gap-2">
        <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#128C7E]">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Tareas gratis agotadas
        </span>
        <h2 id="paywall-title" className="font-display text-xl font-bold text-balance text-slate-900">
          {firstName}, ya usaste tus {FREE_MONTHLY_TASKS} tareas de chat gratis de este mes
        </h2>
        <p className="text-sm leading-relaxed text-pretty text-slate-600">
          Se renuevan el día 1. Para seguir hoy, recarga +20 tareas por $39 MXN o pásate a Chat Plus. Voz / Animación
          ($169) y Live &quot;Emma&quot; ($599) se activan desde PpGrillo en vivo. {MEDIA_FALLBACK_NOTE}
        </p>
      </div>

      <EmailLogin variant="inline" />

      <ul className="flex flex-col gap-3">
        {OPTIONS.map((option) => (
          <li
            key={`${option.plan}-${option.period}`}
            className={`flex flex-col gap-3 rounded-2xl border p-4 ${
              option.featured ? 'border-[#25D366] bg-emerald-50/60' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="font-display text-base font-bold text-slate-900">{option.name}</h3>
              <span className="text-sm font-semibold text-slate-700">{option.price}</span>
            </div>
            <p className="text-sm leading-relaxed text-pretty text-slate-600">
              <span className="font-semibold text-slate-800">{option.bestFor}</span> {option.detail}
            </p>
            <CheckoutButton
              plan={option.plan}
              defaultPeriod={option.period}
              planName={option.name}
              price={option.price}
              label={`Suscribirme al ${option.name}`}
              featured={option.featured}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
