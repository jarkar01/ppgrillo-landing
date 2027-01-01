'use client'

import { ArrowLeft, Check, Loader2, MessageCircle, Plus } from 'lucide-react'
import {
  LIVE_ADDONS,
  LIVE_PLANS,
  LIVE_PLAN_ORDER,
  addonMinutesAvailable,
  addonTasksAvailable,
  chatTasksLeft,
  planMode,
  type LiveBalances,
  type LivePlanTier,
} from '@/lib/live-plans'
import type { LiveLanguage } from '@/components/web/live-avatar/types'

const COPY = {
  es: {
    plan: 'Plan',
    tasks: (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'}`,
    minutes: (n: number) => `${n} min`,
    chatTasks: (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'} de chat`,
    addonNote: (t: number, m: number) => (m ? `Incluye recarga: +${t} tareas / ${m} min` : `Incluye recarga: +${t} tareas`),
    topUp: 'Recargar',
    plans: 'Planes',
    back: 'Volver',
    plansTitle: 'Planes PpGrillo',
    perMonth: 'MXN/mes',
    popular: 'Más elegido',
    current: 'Tu plan',
    choose: 'Elegir plan',
    free: 'Gratis',
    topUpLine: (label: string, price: number) => `Recarga: ${label} por $${price} MXN`,
    topUpTitle: 'Recargar saldo',
    topUpPriority: 'La recarga se usa primero, antes de tu cap mensual.',
    pay: (price: number) => `Recargar por $${price} MXN`,
    simulated: 'Pago simulado (demo): no se cobra nada.',
    fallbackTitle: 'Se acabó el saldo de voz y Live',
    fallbackBody: 'Tu hijo nunca se queda sin ayuda; el chat sigue activo.',
    fallbackNote: 'El chat socrático no tiene costo extra.',
    continueChat: 'Seguir en el chat',
    chatPlanTitle: 'Tu plan incluye chat socrático',
    chatPlanBody: 'Mejora a Voz / Animación para platicar en vivo con PpGrillo.',
    chatPaused: 'Chat en pausa hasta el siguiente ciclo o upgrade.',
    seePlans: 'Ver planes',
  },
  en: {
    plan: 'Plan',
    tasks: (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
    minutes: (n: number) => `${n} min`,
    chatTasks: (n: number) => `${n} chat ${n === 1 ? 'task' : 'tasks'}`,
    addonNote: (t: number, m: number) => (m ? `Includes top-up: +${t} tasks / ${m} min` : `Includes top-up: +${t} tasks`),
    topUp: 'Top up',
    plans: 'Plans',
    back: 'Back',
    plansTitle: 'PpGrillo plans',
    perMonth: 'MXN/mo',
    popular: 'Most chosen',
    current: 'Your plan',
    choose: 'Choose plan',
    free: 'Free',
    topUpLine: (label: string, price: number) => `Top-up: ${label} for $${price} MXN`,
    topUpTitle: 'Top up balance',
    topUpPriority: 'Top-ups are used first, before your monthly cap.',
    pay: (price: number) => `Top up for $${price} MXN`,
    simulated: 'Simulated payment (demo): nothing is charged.',
    fallbackTitle: 'Voice and Live balance is used up',
    fallbackBody: 'Your child is never left without help; the chat stays on.',
    fallbackNote: 'Socratic chat has no extra cost.',
    continueChat: 'Continue in chat',
    chatPlanTitle: 'Your plan includes Socratic chat',
    chatPlanBody: 'Upgrade to Voice / Animation to talk live with PpGrillo.',
    chatPaused: 'Chat is paused until the next cycle or an upgrade.',
    seePlans: 'See plans',
  },
} satisfies Record<LiveLanguage, unknown>

const PLAN_TEXT_EN: Record<LivePlanTier, { name: string; summary: string; exhausted: string }> = {
  free: {
    name: 'Free',
    summary: '20 Socratic chat tasks per month.',
    exhausted: 'When used up, pauses until the next cycle or an upgrade.',
  },
  chat_plus: {
    name: 'Chat Plus',
    summary: '40 Socratic chat tasks per month.',
    exhausted: 'When used up, pauses until the next cycle or a top-up.',
  },
  voice: {
    name: 'Voice / Animation',
    summary: '20 tasks / up to 100 min per month: live voice + reactive mouth + one-off "Show notebook" photo.',
    exhausted: 'When the cap is reached, it switches to Socratic chat at no extra cost.',
  },
  live: {
    name: 'Live "Emma"',
    summary: '20 tasks / up to 100 min per month: continuous background camera + voice + photo.',
    exhausted: 'When the cap is reached, it switches to Socratic chat at no extra cost.',
  },
}

const ADDON_LABEL_EN = {
  addon_chat_free: '+20 chat tasks',
  addon_chat_plus: '+20 chat tasks',
  addon_voice: '+10 tasks / 50 voice min',
  addon_live: '+10 tasks / 50 Live min',
} as const

function planText(tier: LivePlanTier, language: LiveLanguage) {
  return language === 'en' ? PLAN_TEXT_EN[tier] : LIVE_PLANS[tier]
}

function addonLabel(tier: LivePlanTier, language: LiveLanguage) {
  const sku = LIVE_PLANS[tier].addon
  return language === 'en' ? ADDON_LABEL_EN[sku] : LIVE_ADDONS[sku].label
}

const chipButton =
  'inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:border-[#25D366] hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]'

const primaryButton =
  'flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white transition-colors hover:bg-[#20bd5a] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]'

const secondaryButton =
  'flex h-11 items-center justify-center gap-2 rounded-full border-2 border-slate-200 px-5 text-sm font-bold text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]'

export function LiveBalanceBar({
  balances,
  language,
  onTopUp,
  onPlans,
}: {
  balances: LiveBalances
  language: LiveLanguage
  onTopUp: () => void
  onPlans: () => void
}) {
  const copy = COPY[language]
  const plan = LIVE_PLANS[balances.plan_tier]
  const media = planMode(balances) !== 'chat'
  const minutesLeft = balances.monthly_media_minutes_remaining + addonMinutesAvailable(balances)
  const minutesTotal = Math.max(plan.monthlyMinutes, minutesLeft)
  const addonTasks = addonTasksAvailable(balances)

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-slate-100 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold text-slate-800">
            {copy.plan} {planText(plan.id, language).name}
          </span>
          <span className="text-xs text-slate-500">
            {media
              ? `${copy.tasks(balances.monthly_tasks_remaining + addonTasks)} · ${copy.minutes(minutesLeft)}`
              : copy.chatTasks(chatTasksLeft(balances))}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={onTopUp} className={chipButton}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.topUp}
          </button>
          <button type="button" onClick={onPlans} className={chipButton}>
            {copy.plans}
          </button>
        </div>
      </div>
      {media ? (
        <div
          role="meter"
          aria-label={copy.minutes(minutesLeft)}
          aria-valuemin={0}
          aria-valuemax={minutesTotal}
          aria-valuenow={minutesLeft}
          className="h-1.5 overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-[#25D366] transition-[width] duration-500"
            style={{ width: `${minutesTotal ? (minutesLeft / minutesTotal) * 100 : 0}%` }}
          />
        </div>
      ) : null}
    </div>
  )
}

export function LivePlansView({
  balances,
  language,
  pendingId,
  error,
  simulated,
  onBack,
  onChoose,
}: {
  balances: LiveBalances
  language: LiveLanguage
  pendingId: string | null
  error: string | null
  simulated: boolean
  onBack: () => void
  onChoose: (tier: LivePlanTier) => void
}) {
  const copy = COPY[language]
  return (
    <section aria-labelledby="live-plans-title" className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className={chipButton}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.back}
        </button>
        <h3 id="live-plans-title" className="font-display text-base font-extrabold text-slate-900">
          {copy.plansTitle}
        </h3>
      </div>
      <ul className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1">
        {LIVE_PLAN_ORDER.map((tier) => {
          const plan = LIVE_PLANS[tier]
          const text = planText(tier, language)
          const addon = LIVE_ADDONS[plan.addon]
          const current = balances.plan_tier === tier
          return (
            <li
              key={tier}
              className={`flex flex-col gap-2 rounded-2xl border-2 p-4 ${
                plan.popular ? 'border-[#25D366] bg-emerald-50/60' : 'border-slate-100'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-extrabold text-slate-900">{text.name}</span>
                  {plan.popular ? (
                    <span className="w-fit rounded-full bg-[#25D366] px-2 py-0.5 text-[11px] font-bold text-white">
                      {copy.popular}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-right">
                  <span className="text-lg font-extrabold text-slate-900">${plan.priceMxn}</span>{' '}
                  <span className="text-xs text-slate-500">{copy.perMonth}</span>
                </span>
              </div>
              <p className="text-sm leading-relaxed text-pretty text-slate-600">{text.summary}</p>
              <p className="text-xs leading-relaxed text-slate-500">{text.exhausted}</p>
              <p className="text-xs font-semibold text-[#128C7E]">
                {copy.topUpLine(addonLabel(tier, language), addon.priceMxn)}
              </p>
              {current ? (
                <span className="mt-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {copy.current}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={pendingId !== null}
                  onClick={() => onChoose(tier)}
                  className={`${plan.popular ? primaryButton : secondaryButton} mt-1 h-10`}
                >
                  {pendingId === tier ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {plan.priceMxn === 0 ? copy.free : copy.choose}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {simulated ? <p className="text-xs text-slate-500">{copy.simulated}</p> : null}
    </section>
  )
}

export function LiveTopUpView({
  balances,
  language,
  pending,
  error,
  simulated,
  onBack,
  onPay,
}: {
  balances: LiveBalances
  language: LiveLanguage
  pending: boolean
  error: string | null
  simulated: boolean
  onBack: () => void
  onPay: () => void
}) {
  const copy = COPY[language]
  const addon = LIVE_ADDONS[LIVE_PLANS[balances.plan_tier].addon]
  return (
    <section aria-labelledby="live-topup-title" className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className={chipButton}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.back}
        </button>
        <h3 id="live-topup-title" className="font-display text-base font-extrabold text-slate-900">
          {copy.topUpTitle}
        </h3>
      </div>
      <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#25D366] bg-emerald-50/60 p-4">
        <span className="text-xs font-semibold text-slate-500">
          {copy.plan} {planText(balances.plan_tier, language).name}
        </span>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-base font-extrabold text-slate-900">{addonLabel(balances.plan_tier, language)}</span>
          <span className="text-lg font-extrabold text-slate-900">${addon.priceMxn} MXN</span>
        </div>
        <p className="text-sm leading-relaxed text-slate-600">{copy.topUpPriority}</p>
      </div>
      <button type="button" onClick={onPay} disabled={pending} className={primaryButton}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {copy.pay(addon.priceMxn)}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {simulated ? <p className="text-xs text-slate-500">{copy.simulated}</p> : null}
    </section>
  )
}

export function ChatModeNotice({
  reason,
  language,
  chatTasks,
  onContinueChat,
  onTopUp,
  onPlans,
}: {
  reason: 'fallback' | 'chat_plan'
  language: LiveLanguage
  chatTasks: number
  onContinueChat: () => void
  onTopUp: () => void
  onPlans: () => void
}) {
  const copy = COPY[language]
  const paused = reason === 'chat_plan' && chatTasks <= 0
  return (
    <div role="status" className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold text-slate-900">
          {reason === 'fallback' ? copy.fallbackTitle : copy.chatPlanTitle}
        </p>
        <p className="text-sm leading-relaxed text-pretty text-slate-700">
          {reason === 'fallback' ? copy.fallbackBody : paused ? copy.chatPaused : copy.chatPlanBody}
        </p>
        {reason === 'fallback' ? <p className="text-xs text-slate-500">{copy.fallbackNote}</p> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {!paused ? (
          <button type="button" onClick={onContinueChat} className={`${primaryButton} flex-1`}>
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {copy.continueChat}
          </button>
        ) : null}
        <button type="button" onClick={reason === 'fallback' || paused ? onTopUp : onPlans} className={`${secondaryButton} flex-1`}>
          {reason === 'fallback' || paused ? copy.topUp : copy.seePlans}
        </button>
      </div>
    </div>
  )
}
