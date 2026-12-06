import { readAttribution } from '@/lib/attribution'

const PAYWALL_SEEN_KEY = 'ppgrillo:paywall-viewed'

/** Records `paywall_viewed` once per device and task count, so re-renders and reloads never duplicate it. */
export function trackPaywallViewed(taskNumber: number) {
  const marker = String(taskNumber)
  try {
    if (localStorage.getItem(PAYWALL_SEEN_KEY) === marker) return
    localStorage.setItem(PAYWALL_SEEN_KEY, marker)
  } catch {}
  const attribution = readAttribution()
  void fetch('/api/web/funnel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event: 'paywall_viewed',
      taskNumber,
      attribution,
      entryMode: attribution.entry_mode ?? 'real_task',
    }),
    keepalive: true,
  }).catch(() => {})
}
