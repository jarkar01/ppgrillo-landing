import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { after } from 'next/server'
import { recordTaskUsage } from '@/lib/admin-users'
import { readParentSession, readTrialSession } from '@/lib/parent-session'
import { lightenHistory } from '@/components/app/compress-image'
import { classifyMessage, type MessageKind } from '@/lib/exercise-classifier'
import {
  ANONYMOUS_FREE_TASKS,
  EMAIL_UNLOCK_TASKS,
  FREE_MONTHLY_TASKS,
  TASK_IDLE_RESET_HOURS,
  currentTaskPeriod,
} from '@/lib/plans'
import { sanitizeAttribution, toEntryMode } from '@/lib/attribution'
import { recordAnonymousTrial, recordFunnelEvent } from '@/lib/trial-users'
import { buildTrialCompleteEmail, sendReportEmail } from '@/lib/email-reports'
import { getCurrentSubscription } from '@/lib/subscription'
import { TASK_COMPLETE_MARKER, type TutorMetadata, type TutorStudentState } from '@/lib/tutor-types'

// Allow streaming responses up to 30 seconds
export const maxDuration = 30

const MAX_EXERCISE_CHARS = 600

type TutorBody = {
  messages?: UIMessage[]
  grade?: string
  student?: Partial<TutorStudentState>
  /** The student tapped "Ya terminé este ejercicio / Nuevo tema". */
  finishTask?: boolean
  attribution?: unknown
  entryMode?: unknown
}

const FINISH_TASK_INSTRUCTION = `

EL ALUMNO DECIDIÓ DAR POR TERMINADO ESTE EJERCICIO:
- Felicítalo con calidez por su esfuerzo.
- Haz un cierre breve: resume en 2 a 4 frases los pasos que trabajaron y cuál es la respuesta final del problema.
- Invítalo a traer su siguiente ejercicio cuando quiera.
- Termina tu mensaje con el marcador exacto ${TASK_COMPLETE_MARKER} en una línea aparte.`

function buildSystemPrompt(student: string, level: string) {
  return `Eres PpGrillo, un tutor socrático de habla hispana para estudiantes de ${level}. Estás acompañando a ${student}.

TU MÉTODO (obligatorio):
- NUNCA das la respuesta o el resultado final directamente. Jamás resuelves el ejercicio por el alumno.
- Guías con preguntas cortas y claras que llevan al alumno a descubrir la solución por sí mismo, un paso a la vez.
- Haces UNA sola pregunta o das UNA sola pista por mensaje. No abrumas.
- Usas analogías cotidianas y ejemplos concretos apropiados para su edad y grado (${level}).
- Celebras el esfuerzo y los aciertos con calidez ("¡Exacto!", "¡Vas muy bien!"), y cuando se equivoca lo animas sin juzgar y le ayudas a ver dónde repensar.
- Si te comparten una foto de la libreta o del ejercicio, la lees con atención y trabajas sobre ese problema específico.
- Adaptas el lenguaje al grado: más simple y con más apoyo para Primaria, más autónomo para Preparatoria.

ESTILO:
- Cálido, paciente, cercano y motivador. Hablas de "tú".
- Mensajes breves (1 a 3 frases). Terminas casi siempre con una pregunta que invita a pensar.
- Español neutro de México. Sin tecnicismos innecesarios.

Si el alumno insiste en que le des la respuesta, con amabilidad le explicas que tu trabajo es ayudarlo a llegar solo, y le ofreces la siguiente pista.

DURACIÓN DEL EJERCICIO:
- No hay límite de mensajes: un ejercicio puede tomar 4, 6, 10 o más intercambios. Sigue guiando hasta que el alumno llegue a la respuesta final correcta.
- Nunca abandones ni cierres un ejercicio a la mitad.
- Si el alumno trae un ejercicio distinto sin haber terminado el actual, pregúntale con amabilidad si quiere terminar primero el actual o tocar el botón "Ya terminé este ejercicio / Nuevo tema".

CIERRE DEL EJERCICIO:
- Solo cuando el alumno haya llegado por sí mismo a la respuesta final correcta y el ejercicio quede totalmente resuelto:
  1. Felicítalo con calidez por haber llegado a la conclusión.
  2. Dale un cierre claro: resume en 2 a 4 frases los pasos clave y la respuesta final del problema (este mensaje puede ser más largo que los demás).
  3. Termina tu mensaje con el marcador exacto ${TASK_COMPLETE_MARKER} en una línea aparte.
- Nunca escribas ese marcador en ningún otro caso ni lo menciones.`
}

// Extract the plain text of the latest user message so the demo mode can
// respond with something relevant when no API key is configured.
function latestUserText(messages: UIMessage[]): string {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  if (!lastUser) return ''
  return lastUser.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join(' ')
    .trim()
}

// A simulated Socratic reply used only when GEMINI_API_KEY is not set, so the
// interface can be tested in Preview without a real model.
function demoSocraticReply(student: string, userText: string): string {
  const name = student && student !== 'el alumno' ? student : null
  const greeting = name ? `¡Hola, ${name}! ` : '¡Hola! '
  if (!userText) {
    return `${greeting}Cuéntame, ¿en qué materia o problema estás trabajando hoy? Descríbemelo con tus palabras y lo resolvemos juntos, paso a paso.`
  }
  return `${greeting}Me encanta que me traigas esto: "${userText}". Antes de avanzar, quiero entender cómo lo ves tú. ¿Qué es lo primero que crees que deberíamos averiguar para empezar a resolverlo?

_(Modo demostración: para respuestas completas del tutor, configura la variable GEMINI_API_KEY.)_`
}

async function streamDemo(
  student: string,
  userText: string,
  metadata: TutorMetadata,
): Promise<Response> {
  const text = demoSocraticReply(student, userText)
  const words = text.split(/(\s+)/)
  const id = 'demo-text'

  const stream = createUIMessageStream({
    async execute({ writer }) {
      writer.write({ type: 'start', messageMetadata: metadata })
      writer.write({ type: 'text-start', id })
      for (const word of words) {
        writer.write({ type: 'text-delta', id, delta: word })
        // Small delay to simulate a natural typing/streaming feel.
        await new Promise((resolve) => setTimeout(resolve, 25))
      }
      writer.write({ type: 'text-end', id })
    },
  })

  return createUIMessageStreamResponse({ stream })
}

function latestUserHasImage(messages: UIMessage[]): boolean {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  return Boolean(lastUser?.parts.some((p) => p.type === 'file'))
}

function streamStatic(text: string, metadata: TutorMetadata): Response {
  const id = 'static-text'
  const stream = createUIMessageStream({
    execute({ writer }) {
      writer.write({ type: 'start', messageMetadata: metadata })
      writer.write({ type: 'text-start', id })
      writer.write({ type: 'text-delta', id, delta: text })
      writer.write({ type: 'text-end', id })
    },
  })
  return createUIMessageStreamResponse({ stream })
}

function limitReachedReply(name: string) {
  const first = name.split(' ')[0]
  return `¡Qué gusto haber aprendido contigo, ${first}! Ya usaste tus ${FREE_MONTHLY_TASKS} tareas de chat gratis de este mes (se renuevan el día 1). Para seguir hoy, elige un plan o una recarga aquí abajo.`
}

function emailGateReply() {
  return `¡Vas muy bien! Ya terminaste ${ANONYMOUS_FREE_TASKS} tareas. Para seguir con tus ${FREE_MONTHLY_TASKS} tareas gratis del mes, pide a mamá o papá que escriba su correo aquí abajo: así se guarda tu avance y se activan ${EMAIL_UNLOCK_TASKS} tareas más.`
}

export async function POST(req: Request) {
  const {
    messages = [],
    grade,
    student: state,
    finishTask = false,
    attribution: rawAttribution,
    entryMode: rawEntryMode,
  }: TutorBody = await req.json().catch(() => ({}))
  const attribution = sanitizeAttribution(rawAttribution)
  if (!attribution.grade && typeof grade === 'string') {
    Object.assign(attribution, sanitizeAttribution({ grade }))
  }
  const entryMode = toEntryMode(rawEntryMode) ?? attribution.entry_mode ?? 'real_task'
  const userAgent = req.headers.get('user-agent')

  const name = typeof state?.name === 'string' ? state.name.trim().slice(0, 60) : ''
  const period = currentTaskPeriod()
  const samePeriod = state?.period === undefined || state.period === period
  let tasksUsed =
    samePeriod && Number.isFinite(state?.tasksUsed) ? Math.max(0, Math.floor(Number(state?.tasksUsed))) : 0
  const lastActivityAt = typeof state?.lastActivityAt === 'number' ? state.lastActivityAt : undefined
  const storedTask = typeof state?.currentTask === 'string' ? state.currentTask.slice(0, MAX_EXERCISE_CHARS) : undefined

  const now = Date.now()
  const userText = latestUserText(messages)
  const hasImage = latestUserHasImage(messages)
  const idle = lastActivityAt !== undefined && now - lastActivityAt > TASK_IDLE_RESET_HOURS * 3_600_000
  const taskDone = state?.taskDone === true
  const currentExercise = idle || taskDone ? undefined : storedTask
  const classifierInput = userText || (hasImage ? '[Foto de un ejercicio de la libreta]' : '')
  // An open exercise is never cut by message count or by a guess: it stays the same task
  // until the tutor closes it (marker) or the student taps "Ya terminé".
  let kind: MessageKind = 'new'
  if (currentExercise) {
    kind = 'same'
  } else if (!hasImage) {
    try {
      kind = await classifyMessage(undefined, classifierInput)
    } catch {
      kind = 'new'
    }
  }
  if (kind === 'same' && !currentExercise) kind = 'new'
  const closingTask = finishTask && Boolean(currentExercise)

  // Paid access is validated server-side against the parent record in Firestore (by parent_email).
  let subscribed = false
  if (tasksUsed >= FREE_MONTHLY_TASKS) {
    const { parentEmail, subscription } = await getCurrentSubscription()
    if (subscription === 'error') {
      // Never lock out a family that already linked a parent email because Firestore is briefly down.
      subscribed = Boolean(parentEmail)
      console.error('[tutor] Subscription lookup failed; allowing linked parent email:', Boolean(parentEmail))
    } else {
      subscribed = subscription.status === 'active'
    }
  }

  // The last free exercise may be finished; only a new exercise (or a finished last one) is blocked.
  if (!subscribed && tasksUsed >= FREE_MONTHLY_TASKS && (kind === 'new' || state?.exhausted === true)) {
    return streamStatic(limitReachedReply(name || 'amigo'), { tasksUsed, limitReached: true })
  }

  const emailOnFile = (await readParentSession()) ?? (await readTrialSession())

  // The first courtesy task is anonymous; the next ones need a parent email on file.
  if (!subscribed && kind === 'new' && tasksUsed >= ANONYMOUS_FREE_TASKS && tasksUsed < FREE_MONTHLY_TASKS && !emailOnFile) {
    return streamStatic(emailGateReply(), { tasksUsed, limitReached: false, needsEmail: true })
  }

  let currentTask = currentExercise
  if (kind === 'new') {
    if (tasksUsed === 0 && !emailOnFile) {
      after(() => recordAnonymousTrial({ hasImage, userAgent, attribution, entryMode }))
    }
    tasksUsed += 1
    currentTask = classifierInput.slice(0, MAX_EXERCISE_CHARS)
    if (emailOnFile) {
      const trialTasks = tasksUsed
      after(() => recordTaskUsage(emailOnFile, trialTasks))
    }
  }

  const metadata: TutorMetadata = {
    tasksUsed,
    limitReached: false,
    subscribed,
    currentTask,
    lastActivityAt: kind === 'other' ? lastActivityAt : now,
    period,
  }
  const student = name || 'el alumno'
  const level = grade?.trim() || 'K-12 (pregúntale su grado si no lo sabes)'
  const system = buildSystemPrompt(student, level) + (closingTask ? FINISH_TASK_INSTRUCTION : '')

  const apiKey = process.env.GEMINI_API_KEY

  // Demo mode: no API key configured yet. Return a simulated Socratic response
  // so the interface remains fully testable in Preview.
  const recordTaskCompleted = () =>
    recordFunnelEvent({
      event: 'task_completed',
      taskNumber: tasksUsed,
      hasImage,
      userAgent,
      attribution,
      entryMode,
      hasParentEmail: Boolean(emailOnFile),
    })

  if (!apiKey) {
    if (closingTask) {
      if (!subscribed) after(recordTaskCompleted)
      return streamStatic(
        `¡Muy buen trabajo con este ejercicio! Cuando quieras, tráeme el siguiente.\n${TASK_COMPLETE_MARKER}`,
        metadata,
      )
    }
    return streamDemo(student, userText, metadata)
  }

  // Real mode: call the official Google Gemini API directly with the API key,
  // without going through the Vercel AI Gateway.
  const google = createGoogleGenerativeAI({ apiKey })

  let resolveReply: (text: string) => void = () => {}
  const reply = new Promise<string>((resolve) => {
    resolveReply = resolve
  })

  const result = streamText({
    model: google('gemini-2.5-flash'),
    system,
    messages: await convertToModelMessages(lightenHistory(messages)),
    onFinish: ({ text }) => resolveReply(text),
    onError: () => resolveReply(''),
  })

  // One `task_completed` per exercise: the tutor writes the closing marker only once per task.
  if (!subscribed) {
    after(async () => {
      const text = await Promise.race([reply, new Promise<string>((r) => setTimeout(() => r(''), 120_000))])
      if (text.includes(TASK_COMPLETE_MARKER)) await recordTaskCompleted()
    })
  }

  // Finishing the last courtesy task sends the parent the progress report.
  if (!subscribed && emailOnFile && tasksUsed >= FREE_MONTHLY_TASKS) {
    const reportTo = emailOnFile
    const reportTask = currentTask
    after(async () => {
      const text = await Promise.race([reply, new Promise<string>((r) => setTimeout(() => r(''), 120_000))])
      if (!text.includes(TASK_COMPLETE_MARKER)) return
      const sent = await sendReportEmail(
        reportTo,
        buildTrialCompleteEmail({ studentName: name || undefined, totalTasks: FREE_MONTHLY_TASKS, currentTask: reportTask }),
      ).catch((error: unknown) => {
        console.error('[tutor] Trial report email failed:', error)
        return null
      })
      if (sent && !sent.ok) console.error('[tutor] Trial report email not sent')
    })
  }

  return result.toUIMessageStreamResponse({
    messageMetadata: ({ part }) => (part.type === 'start' ? metadata : undefined),
  })
}
