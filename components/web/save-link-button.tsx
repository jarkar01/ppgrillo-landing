'use client'

import { useState } from 'react'
import { BookmarkPlus, Check } from 'lucide-react'
import { buildReturnLink } from '@/lib/attribution'
import { trackSaveLinkClicked } from '@/lib/funnel-client'
import { QUIET_ACTION } from '@/components/web/demo-link'

const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** Copies (or shares, on phones) a link to the chat that keeps the campaign UTMs. */
export function SaveLinkButton({ className = QUIET_ACTION }: { className?: string }) {
  const [copied, setCopied] = useState(false)

  async function save() {
    trackSaveLinkClicked()
    const url = buildReturnLink('/app')
    if (isTouchDevice() && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'PpGrillo', text: 'Para la hora de la tarea: PpGrillo, tutor paso a paso.', url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copia este enlace para abrirlo a la hora de la tarea:', url)
    }
  }

  return (
    <>
      <button type="button" onClick={save} className={className}>
        {copied ? (
          <Check className="h-4 w-4 shrink-0 text-[#25D366]" aria-hidden="true" />
        ) : (
          <BookmarkPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        {copied ? 'Enlace copiado' : 'Guardar para la hora de la tarea'}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Enlace copiado al portapapeles.' : ''}
      </span>
    </>
  )
}
