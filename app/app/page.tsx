import { Suspense } from 'react'
import { LiveModalDeepLink } from '@/components/web/live-avatar/live-modal-deep-link'

export default function AppPage() {
  return (
    <Suspense fallback={null}>
      <LiveModalDeepLink />
    </Suspense>
  )
}
