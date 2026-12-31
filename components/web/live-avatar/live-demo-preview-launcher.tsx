'use client'

import { useState } from 'react'
import { PpGrilloLiveAvatarModal } from '@/components/web/live-avatar/ppgrillo-live-avatar-modal'
import { liveBackendConnector } from '@/components/web/live-avatar/live-bridge-connector'

const SHOW_LAUNCHER =
  process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview'

export function LiveDemoPreviewLauncher() {
  const [open, setOpen] = useState(true)

  if (!SHOW_LAUNCHER) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 top-4 z-40 flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-md transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
        Probar PpGrillo en vivo (demo)
      </button>
      <PpGrilloLiveAvatarModal open={open} onClose={() => setOpen(false)} onConnectLiveBackend={liveBackendConnector} />
    </>
  )
}
