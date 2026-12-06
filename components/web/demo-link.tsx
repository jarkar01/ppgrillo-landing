'use client'

import Link from 'next/link'
import { PlayCircle } from 'lucide-react'
import { trackDemoClicked } from '@/lib/funnel-client'

export const DEMO_PATH = '/demo'

export const QUIET_ACTION =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-emerald-50 hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]'

/** Opens the guided example; it never calls the tutor, so the free tasks stay untouched. */
export function DemoLink({ className = QUIET_ACTION }: { className?: string }) {
  return (
    <Link href={DEMO_PATH} onClick={trackDemoClicked} className={className}>
      <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      Probar ejemplo NEM (4.º–6.º)
    </Link>
  )
}
