'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { PpGrilloLiveAvatarModal } from '@/components/web/live-avatar/ppgrillo-live-avatar-modal'
import { liveBackendConnector } from '@/components/web/live-avatar/live-bridge-connector'
import { tierFromLiveParams } from '@/lib/live-deep-link'

/** Opens the live modal directly from `/app?live=emma|voz` or `/app?liveModal=1`. */
export function LiveModalDeepLink() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const tier = tierFromLiveParams(params)

  if (!tier) return null

  function close() {
    const next = new URLSearchParams(params)
    next.delete('live')
    next.delete('liveModal')
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  return (
    <PpGrilloLiveAvatarModal
      key={tier}
      open
      onClose={close}
      initialTier={tier}
      onConnectLiveBackend={liveBackendConnector}
    />
  )
}
