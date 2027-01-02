export type LivePlanTier = 'free' | 'chat_plus' | 'voice' | 'live'
export type LiveMode = 'chat' | 'voice' | 'live'
export type LiveAddonSku = 'addon_chat_free' | 'addon_chat_plus' | 'addon_voice' | 'addon_live'

export type LivePlan = {
  id: LivePlanTier
  name: string
  priceMxn: number
  mode: LiveMode
  monthlyTasks: number
  monthlyMinutes: number
  addon: LiveAddonSku
  popular: boolean
  summary: string
  exhausted: string
}

export type LiveAddon = {
  sku: LiveAddonSku
  plan: LivePlanTier
  mode: LiveMode
  tasks: number
  minutes: number
  priceMxn: number
  label: string
}

export const LIVE_PLANS: Record<LivePlanTier, LivePlan> = {
  free: {
    id: 'free',
    name: 'Gratis',
    priceMxn: 0,
    mode: 'chat',
    monthlyTasks: 20,
    monthlyMinutes: 0,
    addon: 'addon_chat_free',
    popular: false,
    summary: '20 tareas de chat socrático al mes.',
    exhausted: 'Al agotarse, pausa hasta el siguiente ciclo o upgrade.',
  },
  chat_plus: {
    id: 'chat_plus',
    name: 'Chat Plus',
    priceMxn: 39,
    mode: 'chat',
    monthlyTasks: 40,
    monthlyMinutes: 0,
    addon: 'addon_chat_plus',
    popular: false,
    summary: '40 tareas de chat socrático al mes.',
    exhausted: 'Al agotarse, pausa hasta el siguiente ciclo o recarga.',
  },
  voice: {
    id: 'voice',
    name: 'Voz / Animación',
    priceMxn: 169,
    mode: 'voice',
    monthlyTasks: 20,
    monthlyMinutes: 100,
    addon: 'addon_voice',
    popular: true,
    summary: '20 tareas / máx. 100 min al mes: voz en vivo + boca reactiva + foto puntual "Mostrar cuaderno".',
    exhausted: 'Al agotarse el cap, fallback automático a chat socrático sin costo extra.',
  },
  live: {
    id: 'live',
    name: 'Live "Emma"',
    priceMxn: 599,
    mode: 'live',
    monthlyTasks: 20,
    monthlyMinutes: 100,
    addon: 'addon_live',
    popular: false,
    summary: '20 tareas / máx. 100 min al mes: cámara continua en segundo plano + voz + foto.',
    exhausted: 'Al agotarse el cap, fallback automático a chat socrático sin costo extra.',
  },
}

export const LIVE_PLAN_ORDER: LivePlanTier[] = ['free', 'chat_plus', 'voice', 'live']

export const LIVE_ADDONS: Record<LiveAddonSku, LiveAddon> = {
  addon_chat_free: { sku: 'addon_chat_free', plan: 'free', mode: 'chat', tasks: 20, minutes: 0, priceMxn: 39, label: '+20 tareas de chat' },
  addon_chat_plus: { sku: 'addon_chat_plus', plan: 'chat_plus', mode: 'chat', tasks: 20, minutes: 0, priceMxn: 19, label: '+20 tareas de chat' },
  addon_voice: { sku: 'addon_voice', plan: 'voice', mode: 'voice', tasks: 10, minutes: 50, priceMxn: 89, label: '+10 tareas / 50 min de voz' },
  addon_live: { sku: 'addon_live', plan: 'live', mode: 'live', tasks: 10, minutes: 50, priceMxn: 299, label: '+10 tareas / 50 min de Live' },
}

/** One voice/Live add-on unit = 1 task with up to this many minutes (a pack is 10 units = 10 tasks / 50 min). */
export const ADDON_UNIT_MINUTES = 5

export type LiveBalances = {
  plan_tier: LivePlanTier
  monthly_tasks_remaining: number
  monthly_media_minutes_remaining: number
  addon_chat_tasks: number
  addon_voice_units: number
  addon_live_units: number
  fallback_to_chat: true
}

/** Where the running media task draws its minutes from. */
export type LiveTaskFunding = { source: 'addon' | 'monthly'; addonMinutesLeft: number }

export function freshBalances(tier: LivePlanTier, previous?: LiveBalances): LiveBalances {
  const plan = LIVE_PLANS[tier]
  return {
    plan_tier: tier,
    monthly_tasks_remaining: plan.monthlyTasks,
    monthly_media_minutes_remaining: plan.monthlyMinutes,
    addon_chat_tasks: previous?.addon_chat_tasks ?? 0,
    addon_voice_units: previous?.addon_voice_units ?? 0,
    addon_live_units: previous?.addon_live_units ?? 0,
    fallback_to_chat: true,
  }
}

function addonUnitsKey(mode: LiveMode) {
  return mode === 'live' ? 'addon_live_units' : mode === 'voice' ? 'addon_voice_units' : 'addon_chat_tasks'
}

export function applyAddon(balances: LiveBalances, sku: LiveAddonSku): LiveBalances {
  const addon = LIVE_ADDONS[sku]
  const key = addonUnitsKey(addon.mode)
  return { ...balances, [key]: balances[key] + addon.tasks }
}

export function planMode(balances: LiveBalances): LiveMode {
  return LIVE_PLANS[balances.plan_tier].mode
}

/** True when the plan's media mode (voice/Live) still has a task and minutes to spend. */
export function canStartMediaTask(balances: LiveBalances): boolean {
  const mode = planMode(balances)
  if (mode === 'chat') return false
  if (balances[addonUnitsKey(mode)] > 0) return true
  return balances.monthly_tasks_remaining > 0 && balances.monthly_media_minutes_remaining > 0
}

export function chatTasksLeft(balances: LiveBalances): number {
  return balances.addon_chat_tasks + balances.monthly_tasks_remaining
}

/** Starts a voice/Live task: add-on units of the active mode first, then the monthly cap. */
export function startMediaTask(balances: LiveBalances): { balances: LiveBalances; funding: LiveTaskFunding } | null {
  const mode = planMode(balances)
  if (mode === 'chat') return null
  const key = addonUnitsKey(mode)
  if (balances[key] > 0) {
    return {
      balances: { ...balances, [key]: balances[key] - 1 },
      funding: { source: 'addon', addonMinutesLeft: ADDON_UNIT_MINUTES },
    }
  }
  if (balances.monthly_tasks_remaining > 0 && balances.monthly_media_minutes_remaining > 0) {
    return {
      balances: { ...balances, monthly_tasks_remaining: balances.monthly_tasks_remaining - 1 },
      funding: { source: 'monthly', addonMinutesLeft: 0 },
    }
  }
  return null
}

/**
 * Charges one elapsed minute of a running voice/Live task. Add-on minutes go first, then the
 * monthly cap, then another add-on unit. Returns null when nothing is left (switch to chat).
 */
export function consumeMediaMinute(
  balances: LiveBalances,
  funding: LiveTaskFunding,
): { balances: LiveBalances; funding: LiveTaskFunding } | null {
  if (funding.addonMinutesLeft > 0) {
    return { balances, funding: { ...funding, addonMinutesLeft: funding.addonMinutesLeft - 1 } }
  }
  if (balances.monthly_media_minutes_remaining > 0) {
    return {
      balances: { ...balances, monthly_media_minutes_remaining: balances.monthly_media_minutes_remaining - 1 },
      funding,
    }
  }
  const key = addonUnitsKey(planMode(balances))
  if (balances[key] > 0) {
    return {
      balances: { ...balances, [key]: balances[key] - 1 },
      funding: { source: 'addon', addonMinutesLeft: ADDON_UNIT_MINUTES - 1 },
    }
  }
  return null
}

export function addonMinutesAvailable(balances: LiveBalances): number {
  const mode = planMode(balances)
  return mode === 'chat' ? 0 : balances[addonUnitsKey(mode)] * ADDON_UNIT_MINUTES
}

export function addonTasksAvailable(balances: LiveBalances): number {
  return balances[addonUnitsKey(planMode(balances))]
}

export type CheckoutItem = { kind: 'plan'; plan_id: Exclude<LivePlanTier, 'free'> } | { kind: 'addon'; addon_sku: LiveAddonSku }

export function checkoutPrice(item: CheckoutItem): number {
  return item.kind === 'plan' ? LIVE_PLANS[item.plan_id].priceMxn : LIVE_ADDONS[item.addon_sku].priceMxn
}

export function checkoutTitle(item: CheckoutItem): string {
  return item.kind === 'plan'
    ? `PpGrillo ${LIVE_PLANS[item.plan_id].name} (mensual)`
    : `PpGrillo recarga ${LIVE_ADDONS[item.addon_sku].label}`
}

/** Prefix on Mercado Pago `external_reference` for live plan/top-up orders (kept out of the legacy plan activation). */
export const LIVE_ORDER_REFERENCE_PREFIX = 'live:'
