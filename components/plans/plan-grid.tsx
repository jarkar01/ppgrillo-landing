import Link from 'next/link'
import { Check, RefreshCw } from 'lucide-react'
import { CheckoutButton } from '@/components/web/checkout-button'
import { StartFreeButton } from '@/components/web/start-free'
import { LIVE_ADDONS, LIVE_PLANS, LIVE_PLAN_ORDER, type LivePlanTier } from '@/lib/live-plans'
import { WEB_APP_PATH } from '@/components/start-cta'
import { liveModalHref } from '@/lib/live-deep-link'
import { MEDIA_FALLBACK_NOTE } from '@/lib/plans'

const FEATURES: Record<LivePlanTier, string[]> = {
  free: ['20 tareas de chat socrático al mes', 'Sin tarjeta para empezar', 'Fotos de la libreta en el chat'],
  chat_plus: ['40 tareas de chat socrático al mes', 'Reportes semanales para papás por correo', 'Fotos y notas de voz de la libreta'],
  voice: [
    '20 tareas / máx. 100 min al mes',
    'Voz en vivo + avatar reactivo',
    'Foto puntual "Mostrar cuaderno"',
    'Al agotarse, chat socrático sin costo extra',
  ],
  live: [
    '20 tareas / máx. 100 min al mes',
    'Cámara continua en segundo plano + voz + foto',
    'Sin grabación en disco',
    'Al agotarse, chat socrático sin costo extra',
  ],
}

function PlanCta({ tier }: { tier: LivePlanTier }) {
  const plan = LIVE_PLANS[tier]
  if (tier === 'free') return <StartFreeButton variant="secondary">Empezar gratis</StartFreeButton>
  if (tier === 'chat_plus') {
    return (
      <CheckoutButton
        plan="standard"
        planName={plan.name}
        price={`$${plan.priceMxn} MXN / mes`}
        label="Contratar Chat Plus"
        billingOptions
      />
    )
  }
  return (
    <Link
      href={plan.id === 'live' || plan.id === 'voice' ? liveModalHref(plan.id) : WEB_APP_PATH}
      className={`flex min-h-12 items-center justify-center rounded-full px-5 py-3 text-sm font-bold transition-colors ${
        plan.popular
          ? 'bg-[#25D366] text-white hover:bg-[#20bd5a]'
          : 'border-2 border-slate-300 text-slate-800 hover:bg-slate-50'
      }`}
    >
      Activar {plan.name}
    </Link>
  )
}

export function PlanGrid() {
  return (
    <div className="flex w-full flex-col gap-5">
      <ul className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {LIVE_PLAN_ORDER.map((tier) => {
          const plan = LIVE_PLANS[tier]
          const addon = LIVE_ADDONS[plan.addon]
          return (
            <li
              key={tier}
              className={`relative flex flex-col gap-4 rounded-2xl border-2 bg-white p-5 text-left ${
                plan.popular ? 'border-[#25D366] shadow-md shadow-emerald-600/10' : 'border-slate-200'
              }`}
            >
              {plan.popular && (
                <span className="absolute -top-3 left-5 rounded-full bg-[#25D366] px-3 py-0.5 text-xs font-bold text-white">
                  Más elegido
                </span>
              )}
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-lg font-bold text-slate-900">{plan.name}</h3>
                <p className="flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-extrabold text-slate-900">${plan.priceMxn}</span>
                  <span className="text-sm font-medium text-slate-500">MXN / mes</span>
                </p>
              </div>

              <ul className="flex flex-1 flex-col gap-2.5">
                {FEATURES[tier].map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm leading-relaxed text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#128C7E]" aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>

              <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold leading-relaxed text-[#128C7E]">
                <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Recarga: {addon.label} por ${addon.priceMxn} MXN
              </p>

              <PlanCta tier={tier} />
            </li>
          )
        })}
      </ul>

      <p className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-center text-sm font-medium leading-relaxed text-pretty text-slate-700">
        {MEDIA_FALLBACK_NOTE}
      </p>
    </div>
  )
}
