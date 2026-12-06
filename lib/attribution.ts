/**
 * Campaign attribution (UTMs from Facebook or any other campaign) captured from the landing URL
 * and kept on the device so later funnel events and checkout intents can be linked to it.
 * Shared by client and server: the server only trusts what `sanitizeAttribution` returns.
 */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const
export type UtmKey = (typeof UTM_KEYS)[number]

/** `entry_mode` can be set by a campaign link (`?entry_mode=demo_guided`); otherwise it is a real task. */
export type Attribution = Partial<Record<UtmKey, string>> & { grade?: string; entry_mode?: EntryMode }

export const ENTRY_MODES = ['demo_guided', 'real_task'] as const
export type EntryMode = (typeof ENTRY_MODES)[number]

const STORAGE_KEY = 'ppgrillo:attribution'
const MAX_AGE_MS = 30 * 24 * 3_600_000
const MAX_VALUE_CHARS = 120
const MAX_GRADE_CHARS = 40

function clean(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)
  return text || undefined
}

/** Keeps only known keys with short plain-text values. Safe to call on untrusted input. */
export function sanitizeAttribution(raw: unknown): Attribution {
  if (!raw || typeof raw !== 'object') return {}
  const source = raw as Record<string, unknown>
  const result: Attribution = {}
  for (const key of UTM_KEYS) {
    const value = clean(source[key], MAX_VALUE_CHARS)
    if (value) result[key] = value
  }
  const grade = clean(source.grade, MAX_GRADE_CHARS)
  if (grade) result.grade = grade
  const entryMode = toEntryMode(source.entry_mode)
  if (entryMode) result.entry_mode = entryMode
  return result
}

export function toEntryMode(value: unknown): EntryMode | undefined {
  return ENTRY_MODES.includes(value as EntryMode) ? (value as EntryMode) : undefined
}

type StoredAttribution = Attribution & { captured_at: number }

function storages(): Storage[] {
  const list: Storage[] = []
  try {
    list.push(window.localStorage)
  } catch {}
  try {
    list.push(window.sessionStorage)
  } catch {}
  return list
}

function readStored(): StoredAttribution | null {
  for (const storage of storages()) {
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (!raw) continue
      const data = JSON.parse(raw) as StoredAttribution
      if (typeof data.captured_at !== 'number' || Date.now() - data.captured_at > MAX_AGE_MS) continue
      return { ...sanitizeAttribution(data), captured_at: data.captured_at }
    } catch {}
  }
  return null
}

function writeStored(value: StoredAttribution) {
  const raw = JSON.stringify(value)
  for (const storage of storages()) {
    try {
      storage.setItem(STORAGE_KEY, raw)
      return
    } catch {}
  }
}

/**
 * Reads UTMs (and an optional `grade`) from the current URL. A new campaign visit replaces the
 * previous UTMs (last touch); a grade already known is kept when the new URL does not carry one.
 */
export function captureAttributionFromUrl() {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  const fromUrl = sanitizeAttribution(Object.fromEntries(params.entries()))
  const hasUtm = UTM_KEYS.some((key) => fromUrl[key])
  if (!hasUtm && !fromUrl.grade && !fromUrl.entry_mode) return
  const previous = readStored()
  const base: Attribution = hasUtm ? { grade: previous?.grade } : { ...previous }
  writeStored({ ...sanitizeAttribution({ ...base, ...fromUrl }), captured_at: Date.now() })
}

/**
 * Remembers how the visitor first entered (guided demo or a real task). First touch wins, so a
 * family that tried the demo and then a real task stays attributed to `demo_guided`.
 */
export function rememberEntryMode(mode: EntryMode) {
  if (typeof window === 'undefined') return
  const stored = readStored()
  if (stored?.entry_mode) return
  writeStored({ ...(stored ?? {}), entry_mode: mode, captured_at: stored?.captured_at ?? Date.now() })
}

/** Link to the chat carrying the saved campaign UTMs, so a later visit keeps its attribution. */
export function buildReturnLink(path = '/app'): string {
  const url = new URL(path, window.location.origin)
  const attribution = readAttribution()
  for (const key of UTM_KEYS) {
    const value = attribution[key]
    if (value) url.searchParams.set(key, value)
  }
  return url.toString()
}

/** The attribution saved on this device, or an empty object. */
export function readAttribution(): Attribution {
  if (typeof window === 'undefined') return {}
  const stored = readStored()
  if (!stored) return {}
  const { captured_at: _capturedAt, ...attribution } = stored
  return attribution
}
