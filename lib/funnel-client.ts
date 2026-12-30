import { readAttribution, rememberEntryMode, type EntryMode } from '@/lib/attribution'
import { readLocalStudent } from '@/lib/local-student'

export type ClientFunnelEvent =
  | 'paywall_viewed'
  | 'demo_clicked'
  | 'real_task_started'
  | 'save_link_clicked'
  | 'live_avatar_opened'

const PAYWALL_SEEN_KEY = 'ppgrillo:paywall-viewed'
const SESSION_EVENTS_KEY = 'ppgrillo:funnel-session'

function send(event: ClientFunnelEvent, taskNumber: number, entryMode?: EntryMode) {
  const attribution = readAttribution()
  void fetch('/api/web/funnel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event,
      taskNumber,
      attribution,
      entryMode: entryMode ?? attribution.entry_mode ?? 'real_task',
    }),
    keepalive: true,
  }).catch(() => {})
}

/** True the first time an event is seen in this browser session, so repeated clicks write once. */
function firstInSession(event: ClientFunnelEvent): boolean {
  try {
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem(SESSION_EVENTS_KEY) ?? '[]'))
    if (seen.has(event)) return false
    seen.add(event)
    sessionStorage.setItem(SESSION_EVENTS_KEY, JSON.stringify([...seen]))
  } catch {}
  return true
}

function currentTaskNumber(): number {
  return readLocalStudent()?.tasksUsed ?? 0
}

/** Records `paywall_viewed` once per device and task count, so re-renders and reloads never duplicate it. */
export function trackPaywallViewed(taskNumber: number) {
  const marker = String(taskNumber)
  try {
    if (localStorage.getItem(PAYWALL_SEEN_KEY) === marker) return
    localStorage.setItem(PAYWALL_SEEN_KEY, marker)
  } catch {}
  send('paywall_viewed', taskNumber)
}

/** The visitor chose the guided example instead of a real task. */
export function trackDemoClicked() {
  rememberEntryMode('demo_guided')
  if (firstInSession('demo_clicked')) send('demo_clicked', currentTaskNumber(), 'demo_guided')
}

/** The visitor went to the chat to work on real homework. */
export function trackRealTaskStarted() {
  rememberEntryMode('real_task')
  if (firstInSession('real_task_started')) send('real_task_started', currentTaskNumber())
}

/** A parent or teacher saved the link to open it later at homework time. */
export function trackSaveLinkClicked() {
  if (firstInSession('save_link_clicked')) send('save_link_clicked', currentTaskNumber())
}

/** The student opened the live avatar (beta). Complementary to the task funnel; it never counts a task. */
export function trackLiveAvatarOpened() {
  if (firstInSession('live_avatar_opened')) send('live_avatar_opened', currentTaskNumber())
}
