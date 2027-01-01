export const FREE_MONTHLY_TASKS = 20

// The first free tasks need no sign-up; a parent email unlocks the rest of the month.
export const ANONYMOUS_FREE_TASKS = 2
export const EMAIL_UNLOCK_TASKS = FREE_MONTHLY_TASKS - ANONYMOUS_FREE_TASKS

export const FREE_TRIAL_TAGLINE = '20 tareas de chat gratis al mes • Sin tarjeta para empezar'

/** Calendar month (UTC) used to reset the free monthly chat tasks, e.g. "2027-01". */
export function currentTaskPeriod(now = new Date()) {
  return now.toISOString().slice(0, 7)
}

export const MEDIA_FALLBACK_NOTE =
  'Si se agotan los minutos de Voz o Live, tu hijo nunca se queda sin ayuda: el chat socrático sigue activo sin costo extra todo el mes.'

// ~10 tareas o investigaciones por semana del ciclo escolar.
export const STANDARD_MONTHLY_TASKS = 40

// 1 tarea = 1 ejercicio completo, con todo su diálogo socrático. Si el ejercicio en curso
// queda inactivo más de este tiempo, el siguiente mensaje académico cuenta como tarea nueva.
export const TASK_IDLE_RESET_HOURS = 24

export const STANDARD_PRICE_MXN = 39
export const STANDARD_QUARTERLY_PRICE_MXN = 100
export const FAMILY_PRICE_MXN = 119

export const FAMILY_MAX_USERS = 3

export const MERCADOPAGO_STANDARD_URL = 'https://mpago.la/22zK26j'
export const MERCADOPAGO_FAMILY_URL = 'https://mpago.la/1H2S9ET'
export const MERCADOPAGO_STANDARD_QUARTERLY_URL = 'https://mpago.la/2CcTPjG'

export type BillingPeriod = 'monthly' | 'quarterly'

export type PaidPlanId = 'standard' | 'family'
export type PlanId = 'free' | PaidPlanId

export function profileSavedMessage(profile: { name?: string; grade?: string }) {
  const greeting = profile.name ? `¡Mucho gusto, ${profile.name}!` : '¡Perfecto!'
  if (!profile.grade) {
    return `${greeting} ¿En qué grado vas? Así adapto las explicaciones a tu nivel.`
  }
  if (!profile.name) {
    return `${greeting} Ya anoté que vas en ${profile.grade}. ¿Cómo te llamas?`
  }
  return `${greeting} Ya anoté que vas en ${profile.grade}. Envíame el ejercicio de tu tarea y lo resolvemos paso a paso, pensando juntos.`
}

export const LAST_FREE_TASK_NOTICE =
  'Dato importante: esta es tu última tarea gratis del mes. Para seguir aprendiendo, escribe "planes".'

function plansBreakdown() {
  return [
    `*Chat Plus — $${STANDARD_PRICE_MXN} MXN/mes*`,
    `${STANDARD_MONTHLY_TASKS} tareas de chat socrático al mes + reportes semanales para papás por correo electrónico.`,
    MERCADOPAGO_STANDARD_URL,
    '',
    '*Voz / Animación — $169 MXN/mes* y *Live "Emma" — $599 MXN/mes*',
    '20 tareas / máx. 100 min al mes de voz en vivo (y cámara en Live). Actívalos desde "Modo en vivo" en https://ppgrillo.io/app.',
  ].join('\n')
}

export function plansMessage() {
  return [
    'Estos son los planes de PpGrillo (pago seguro con Mercado Pago):',
    plansBreakdown(),
  ].join('\n\n')
}

export function freeExhaustedPaywall() {
  return [
    `Ya completaste tus ${FREE_MONTHLY_TASKS} tareas de chat gratis de este mes. ¡Qué gusto haber aprendido contigo! Se renuevan el día 1.`,
    'Para seguir hoy mismo (pago seguro con Mercado Pago):',
    [
      `- Chat Plus ($${STANDARD_PRICE_MXN} MXN/mes, ${STANDARD_MONTHLY_TASKS} tareas): ${MERCADOPAGO_STANDARD_URL}`,
      '- O recarga +20 tareas de chat por $39 MXN desde https://ppgrillo.io/app',
    ].join('\n'),
    'En cuanto se confirme tu pago, tu acceso se activa en esta misma conversación.',
  ].join('\n\n')
}

export function standardLimitPaywall() {
  return [
    `Llegaste a las ${STANDARD_MONTHLY_TASKS} tareas de tu Chat Plus este mes. Se renuevan el día 1.`,
    'Si necesitas más, recarga +20 tareas de chat por $19 MXN desde https://ppgrillo.io/app.',
  ].join('\n\n')
}
