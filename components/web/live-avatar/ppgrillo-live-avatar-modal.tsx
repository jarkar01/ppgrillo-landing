'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Mic, MicOff } from 'lucide-react'
import { Modal } from '@/components/web/modal'
import { PpGrilloAvatar } from '@/components/web/live-avatar/ppgrillo-avatar'
import {
  LIVE_AVATAR_STATES,
  LIVE_LANGUAGE_CODES,
  type LiveAvatarState,
  type LiveBackendConnector,
  type LiveLanguage,
} from '@/components/web/live-avatar/types'

const COPY = {
  es: {
    title: 'PpGrillo en vivo',
    description: 'Platica con PpGrillo por voz. Versión beta: por ahora puedes probar cómo reacciona.',
    status: {
      idle: 'Listo para platicar',
      listening: 'Te escucho…',
      thinking: 'Pensando…',
      speaking: 'Hablando…',
      celebrate: '¡Lo lograste!',
    },
    simulate: {
      idle: 'Reposo',
      listening: 'Escuchar',
      thinking: 'Pensar',
      speaking: 'Hablar',
      celebrate: 'Celebrar',
    },
    languageLabel: 'Idioma',
    simulateLabel: 'Simular estado',
    start: 'Empezar a platicar',
    stop: 'Terminar',
    connecting: 'Conectando…',
    soon: 'La conversación por voz llega pronto. Mientras, prueba los estados de PpGrillo.',
    error: 'No pudimos conectar. Intenta de nuevo en un momento.',
  },
  en: {
    title: 'PpGrillo live',
    description: 'Talk with PpGrillo by voice. Beta: for now you can preview how it reacts.',
    status: {
      idle: 'Ready to chat',
      listening: "I'm listening…",
      thinking: 'Thinking…',
      speaking: 'Talking…',
      celebrate: 'You did it!',
    },
    simulate: {
      idle: 'Idle',
      listening: 'Listen',
      thinking: 'Think',
      speaking: 'Speak',
      celebrate: 'Celebrate',
    },
    languageLabel: 'Language',
    simulateLabel: 'Simulate state',
    start: 'Start talking',
    stop: 'End',
    connecting: 'Connecting…',
    soon: 'Voice chat is coming soon. Meanwhile, try PpGrillo’s states.',
    error: "We couldn't connect. Please try again in a moment.",
  },
} satisfies Record<LiveLanguage, unknown>

const CELEBRATE_MS = 2600

type Connection = 'off' | 'connecting' | 'on' | 'error'

export function PpGrilloLiveAvatarModal({
  open,
  onClose,
  onConnectLiveBackend,
  defaultLanguage = 'es',
}: {
  open: boolean
  onClose: () => void
  /** Wire the Cloud Run / Vertex AI Gemini Live WebSocket here. Without it the modal runs in simulation mode. */
  onConnectLiveBackend?: LiveBackendConnector
  defaultLanguage?: LiveLanguage
}) {
  const [language, setLanguage] = useState<LiveLanguage>(defaultLanguage)
  const copy = COPY[language]

  return (
    <Modal open={open} onClose={onClose} title={copy.title} description={copy.description}>
      {open ? (
        <LiveAvatarBody
          language={language}
          onLanguageChange={setLanguage}
          onConnectLiveBackend={onConnectLiveBackend}
        />
      ) : null}
    </Modal>
  )
}

function LiveAvatarBody({
  language,
  onLanguageChange,
  onConnectLiveBackend,
}: {
  language: LiveLanguage
  onLanguageChange: (language: LiveLanguage) => void
  onConnectLiveBackend?: LiveBackendConnector
}) {
  const copy = COPY[language]
  const [avatarState, setAvatarState] = useState<LiveAvatarState>('idle')
  const [mouthLevel, setMouthLevel] = useState<number | null>(null)
  const [connection, setConnection] = useState<Connection>('off')
  const session = useRef<{ controller: AbortController; cleanup?: () => void } | null>(null)

  function disconnect() {
    const current = session.current
    session.current = null
    if (!current) return
    current.controller.abort()
    current.cleanup?.()
    setAvatarState('idle')
    setMouthLevel(null)
    setConnection('off')
  }

  async function connect() {
    if (!onConnectLiveBackend || session.current) return
    const controller = new AbortController()
    const current: { controller: AbortController; cleanup?: () => void } = { controller }
    session.current = current
    setConnection('connecting')
    const guard =
      <T,>(fn: (value: T) => void) =>
      (value: T) => {
        if (!controller.signal.aborted) fn(value)
      }
    try {
      const cleanup = await onConnectLiveBackend({
        language,
        languageCode: LIVE_LANGUAGE_CODES[language],
        setAvatarState: guard(setAvatarState),
        setMouthLevel: guard(setMouthLevel),
        signal: controller.signal,
      })
      if (controller.signal.aborted) {
        cleanup?.()
        return
      }
      current.cleanup = cleanup ?? undefined
      setConnection('on')
    } catch (error) {
      console.error('[live-avatar] Backend connection failed:', error)
      if (session.current === current) session.current = null
      setConnection('error')
    }
  }

  function changeLanguage(next: LiveLanguage) {
    if (next === language) return
    disconnect()
    onLanguageChange(next)
  }

  useEffect(() => () => disconnect(), [])

  useEffect(() => {
    if (avatarState !== 'celebrate' || connection === 'on') return
    const timer = setTimeout(() => setAvatarState('idle'), CELEBRATE_MS)
    return () => clearTimeout(timer)
  }, [avatarState, connection])

  const live = connection === 'on'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#128C7E]">
          <span
            className={`h-2 w-2 rounded-full ${live ? 'animate-pulse bg-[#25D366]' : 'bg-slate-300'}`}
            aria-hidden="true"
          />
          Beta
        </span>
        <div role="radiogroup" aria-label={copy.languageLabel} className="flex rounded-full bg-slate-100 p-1">
          {(['es', 'en'] as const).map((code) => (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={language === code}
              onClick={() => changeLanguage(code)}
              className="h-8 rounded-full px-3 text-xs font-bold text-slate-600 transition-colors aria-checked:bg-white aria-checked:text-[#128C7E] aria-checked:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 rounded-3xl bg-emerald-50/70 px-4 pt-4 pb-5">
        <PpGrilloAvatar state={avatarState} mouthLevel={mouthLevel} className="h-48 w-48 sm:h-56 sm:w-56" />
        <p role="status" aria-live="polite" className="font-display text-base font-bold text-slate-800">
          {copy.status[avatarState]}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold text-slate-500">{copy.simulateLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {LIVE_AVATAR_STATES.map((state) => (
            <button
              key={state}
              type="button"
              aria-pressed={avatarState === state}
              onClick={() => setAvatarState(state)}
              className="h-9 rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition-colors hover:border-[#25D366] hover:text-[#128C7E] aria-pressed:border-[#25D366] aria-pressed:bg-emerald-50 aria-pressed:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
            >
              {copy.simulate[state]}
            </button>
          ))}
        </div>
      </fieldset>

      {onConnectLiveBackend ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={live || connection === 'connecting' ? disconnect : connect}
            className={`flex h-12 items-center justify-center gap-2 rounded-full text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${
              live || connection === 'connecting'
                ? 'border-2 border-slate-200 text-slate-700 hover:border-slate-300'
                : 'bg-[#25D366] text-white hover:bg-[#20bd5a]'
            }`}
          >
            {connection === 'connecting' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : live ? (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden="true" />
            )}
            {connection === 'connecting' ? copy.connecting : live ? copy.stop : copy.start}
          </button>
          {connection === 'error' ? (
            <p role="alert" className="text-center text-sm text-red-600">
              {copy.error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-center text-sm leading-relaxed text-pretty text-slate-500">{copy.soon}</p>
      )}
    </div>
  )
}
