import { randomUUID } from 'node:crypto'
import { UTM_KEYS, type Attribution, type EntryMode } from '@/lib/attribution'
import { getParentRecord, patchDocument, updateParentRecord, type FirestoreFields } from '@/lib/parent-users'

const ANONYMOUS_TRIALS = 'anonymous_trials'

/**
 * Saves the parent email left after the first anonymous task. Never touches the plan of an
 * existing account, so a paying family keeps its plan untouched.
 */
export async function saveTrialEmail(email: string, studentName?: string): Promise<boolean> {
  const record = await getParentRecord(email)
  if (record === 'error') return false
  const now = new Date().toISOString()
  const fields: FirestoreFields = {
    trial_email_at: { timestampValue: now },
    updated_at: { timestampValue: now },
    ...(studentName ? { student_name: { stringValue: studentName } } : {}),
    ...(record
      ? {}
      : {
          source: { stringValue: 'web_trial' },
          plan: { stringValue: 'free' },
          plan_status: { stringValue: 'free_trial' },
          report_channel: { stringValue: 'email' },
          created_at: { timestampValue: now },
        }),
  }
  return updateParentRecord(email, fields)
}

export type FunnelEventName =
  | 'demo_clicked'
  | 'real_task_started'
  | 'first_message'
  | 'task_completed'
  | 'save_link_clicked'
  | 'paywall_viewed'
  | 'live_avatar_opened'

export type FunnelEvent = {
  event: FunnelEventName
  taskNumber: number
  hasImage: boolean
  userAgent?: string | null
  attribution?: Attribution
  entryMode?: EntryMode
  /** Only for events after the anonymous task: whether a parent email was already on file. */
  hasParentEmail?: boolean
}

/** Optional campaign fields, written only when present so existing documents keep their shape. */
export function attributionFields(attribution: Attribution | undefined): FirestoreFields {
  const fields: FirestoreFields = {}
  if (!attribution) return fields
  for (const key of UTM_KEYS) {
    const value = attribution[key]
    if (value) fields[key] = { stringValue: value }
  }
  return fields
}

/**
 * Appends one funnel event to `anonymous_trials`, keeping the original fields
 * (`created_at`, `device`, `event`, `has_image`, `task_number`) and adding campaign data when known.
 */
export async function recordFunnelEvent(event: FunnelEvent): Promise<void> {
  try {
    const saved = await patchDocument(`${ANONYMOUS_TRIALS}/${randomUUID()}`, {
      event: { stringValue: event.event },
      task_number: { integerValue: String(Math.max(0, Math.floor(event.taskNumber))) },
      has_image: { booleanValue: event.hasImage },
      device: { stringValue: /mobile|android|iphone|ipad/i.test(event.userAgent ?? '') ? 'mobile' : 'desktop' },
      created_at: { timestampValue: new Date().toISOString() },
      ...attributionFields(event.attribution),
      ...(event.attribution?.grade ? { grade: { stringValue: event.attribution.grade } } : {}),
      ...(event.entryMode ? { entry_mode: { stringValue: event.entryMode } } : {}),
      ...(event.hasParentEmail !== undefined ? { has_parent_email: { booleanValue: event.hasParentEmail } } : {}),
    })
    if (!saved) {
      console.error(
        `[trial] Funnel event "${event.event}" not saved. Check GCP_SERVICE_ACCOUNT_KEY and Firestore access.`,
      )
    }
  } catch (error) {
    console.error(`[trial] Funnel event "${event.event}" failed:`, error)
  }
}

/** Lightweight event: an anonymous visitor sent the first message of free task #1. */
export function recordAnonymousTrial(event: {
  hasImage: boolean
  userAgent?: string | null
  attribution?: Attribution
  entryMode?: EntryMode
}): Promise<void> {
  return recordFunnelEvent({ ...event, event: 'first_message', taskNumber: 1 })
}
