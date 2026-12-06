'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { captureAttributionFromUrl } from '@/lib/attribution'

/** Saves campaign UTMs from the URL on every page the visitor lands on. Renders nothing. */
export function AttributionCapture() {
  const pathname = usePathname()
  useEffect(() => {
    captureAttributionFromUrl()
  }, [pathname])
  return null
}
