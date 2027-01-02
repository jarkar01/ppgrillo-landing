import type { LivePlanTier } from '@/lib/live-plans'

const LIVE_PARAM_TIERS: Record<string, LivePlanTier> = {
  emma: 'live',
  live: 'live',
  voz: 'voice',
  voice: 'voice',
}

export function liveModalHref(tier: 'voice' | 'live') {
  return `/app?live=${tier === 'live' ? 'emma' : 'voz'}`
}

export function tierFromLiveParams(params: URLSearchParams): LivePlanTier | null {
  const live = params.get('live')?.toLowerCase()
  if (live && LIVE_PARAM_TIERS[live]) return LIVE_PARAM_TIERS[live]
  if (params.get('liveModal') === '1') return 'voice'
  return null
}
