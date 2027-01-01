import { sendGmail, type EmailSendResult, type OutgoingEmail } from '@/lib/gmail'
import { firestoreContext, patchDocument, type FirestoreFields } from '@/lib/parent-users'

const USERS = 'users'
const REQUEST_TIMEOUT_MS = 10_000

export type EmailReportRecipient = {
  docId: string
  email: string
  studentName?: string
  plan: string
  totalTasks: number
  currentTask?: string
}

export type ReportEmail = OutgoingEmail

export type { EmailSendResult }

/** Delivery adapter for weekly reports; unsent weeks stay unmarked so the next run retries. */
export async function sendReportEmail(to: string, email: ReportEmail): Promise<EmailSendResult> {
  return sendGmail(to, email)
}

function str(fields: FirestoreFields, key: string): string | undefined {
  const value = fields[key]
  return value && 'stringValue' in value && value.stringValue ? value.stringValue : undefined
}

function int(fields: FirestoreFields, key: string): number {
  const value = fields[key]
  return value && 'integerValue' in value ? Number(value.integerValue) || 0 : 0
}

type RunQueryRow = { document?: { name: string; fields?: FirestoreFields } }

/** Parents with a confirmed paid plan who have not received the report for `week` yet. */
export async function listEmailReportRecipients(week: string): Promise<EmailReportRecipient[]> {
  const ctx = await firestoreContext()
  if (!ctx) return []

  const res = await fetch(`${ctx.base}:runQuery`, {
    method: 'POST',
    headers: ctx.headers,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: USERS }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              { fieldFilter: { field: { fieldPath: 'report_channel' }, op: 'EQUAL', value: { stringValue: 'email' } } },
              { fieldFilter: { field: { fieldPath: 'plan_status' }, op: 'EQUAL', value: { stringValue: 'active' } } },
            ],
          },
        },
      },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) {
    console.error('[email-report] Firestore runQuery failed:', res.status, await res.text())
    return []
  }

  const rows = (await res.json()) as RunQueryRow[]
  const candidates = rows.flatMap((row) => {
    if (!row.document) return []
    const fields = row.document.fields ?? {}
    const email = str(fields, 'parent_email') ?? str(fields, 'email')
    if (!email || str(fields, 'last_report_week') === week) return []
    return [
      {
        docId: row.document.name.split('/').pop() ?? '',
        email,
        studentName: str(fields, 'student_name'),
        plan: str(fields, 'plan') ?? str(fields, 'checkout_plan') ?? 'standard',
        totalTasks: int(fields, 'task_count'),
        currentTask: str(fields, 'current_task_text'),
      },
    ]
  })

  return candidates
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export function buildTrialCompleteEmail(r: { studentName?: string; totalTasks: number; currentTask?: string }): ReportEmail {
  const name = r.studentName || 'tu hijo(a)'
  const paragraphs = [
    `Hola, este es el reporte de avance de ${name} en PpGrillo.`,
    `Completó sus ${r.totalTasks} tareas de chat gratis de este mes razonando paso a paso con el método socrático: PpGrillo no le dio las respuestas, lo guió con preguntas hasta que llegó por su cuenta.`,
    ...(r.currentTask ? [`Último ejercicio trabajado: "${r.currentTask}".`] : []),
    'Las tareas gratis se renuevan el día 1. Para seguir hoy, entra a https://ppgrillo.io/app: recarga +20 tareas de chat por $39 MXN, Chat Plus $39 MXN/mes (40 tareas), Voz / Animación $169 MXN/mes o Live "Emma" $599 MXN/mes (20 tareas / máx. 100 min). Si se agotan los minutos de Voz o Live, el chat socrático sigue activo sin costo extra todo el mes.',
  ]
  return {
    subject: `Reporte de avance PpGrillo · ${name}`,
    text: paragraphs.join('\n\n'),
    html: paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join(''),
  }
}

export function buildParentReportEmail(r: EmailReportRecipient): ReportEmail {
  const name = r.studentName ?? 'tu hijo(a)'
  const paragraphs = [
    `Hola, este es el reporte semanal de avance de ${name} en PpGrillo.`,
    r.totalTasks > 0
      ? `Hasta ahora ha trabajado ${r.totalTasks} ${r.totalTasks === 1 ? 'tarea' : 'tareas'} razonando paso a paso con el método socrático.`
      : 'Todavía no hay tareas registradas. Cuando tenga una duda, puede abrir PpGrillo en https://ppgrillo.io/app.',
    ...(r.currentTask ? [`Tarea más reciente: "${r.currentTask}".`] : []),
    'Tip para conversar en familia: pídele que te explique con sus palabras lo que aprendió esta semana.',
  ]
  return {
    subject: `Reporte semanal PpGrillo · ${name}`,
    text: paragraphs.join('\n\n'),
    html: paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join(''),
  }
}

export async function sendWeeklyEmailReports(week: string, now: Date) {
  const recipients = await listEmailReportRecipients(week)
  let sent = 0
  let skipped = 0

  for (const r of recipients) {
    const result = await sendReportEmail(r.email, buildParentReportEmail(r))
    if (result.ok) {
      sent++
      await patchDocument(`${USERS}/${r.docId}`, {
        last_report_week: { stringValue: week },
        last_report_at: { timestampValue: now.toISOString() },
      })
    } else {
      skipped++
    }
  }

  if (skipped > 0) console.log(`[email-report] Week ${week}: ${skipped} not sent; retrying next run`)
  return { total: recipients.length, sent, skipped }
}
