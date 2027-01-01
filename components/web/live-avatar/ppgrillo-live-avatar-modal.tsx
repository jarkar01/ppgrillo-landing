'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera, Loader2, Mic, MicOff, SendHorizontal } from 'lucide-react'
import { Modal } from '@/components/web/modal'
import { PpGrilloAvatar } from '@/components/web/live-avatar/ppgrillo-avatar'
import { startLocalDemoSession } from '@/components/web/live-avatar/local-demo-session'
import { releaseLiveAudioOutput, stopAllLiveAudio } from '@/components/web/live-avatar/live-media'
import {
  LiveBridgeError,
  describeLiveBridgeFailure,
  type LiveBridgeFailure,
} from '@/components/web/live-avatar/live-bridge-error'
import {
  LIVE_AVATAR_STATES,
  LIVE_LANGUAGE_CODES,
  type LiveAvatarState,
  type LiveBackendBridge,
  type LiveBackendConnector,
  type LiveLanguage,
  type LiveSessionHandle,
} from '@/components/web/live-avatar/types'

const COPY = {
  es: {
    title: 'PpGrillo en vivo',
    description: 'Platica con PpGrillo por voz, mándale una foto o escríbele tu duda.',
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
    mode: { demo: 'Modo demo local', cloud: 'Conectado a Cloud Run', connecting: 'Conectando…' },
    languageLabel: 'Idioma',
    simulateLabel: 'Simular estado',
    start: 'Empezar a platicar',
    stop: 'Terminar',
    connecting: 'Conectando…',
    photo: 'Foto',
    photoLabel: 'Mandar foto o tomarla con la cámara',
    textLabel: 'Escribe tu duda',
    textPlaceholder: 'Escribe tu duda…',
    send: 'Enviar',
    noMic: 'Sin micrófono: puedes escribir tu duda o mandar una foto.',
  },
  en: {
    title: 'PpGrillo live',
    description: 'Talk with PpGrillo by voice, send a photo, or type your question.',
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
    mode: { demo: 'Local demo mode', cloud: 'Connected to Cloud Run', connecting: 'Connecting…' },
    languageLabel: 'Language',
    simulateLabel: 'Simulate state',
    start: 'Start talking',
    stop: 'End',
    connecting: 'Connecting…',
    photo: 'Photo',
    photoLabel: 'Send a photo or take one with the camera',
    textLabel: 'Type your question',
    textPlaceholder: 'Type your question…',
    send: 'Send',
    noMic: 'No microphone: you can type your question or send a photo.',
  },
} satisfies Record<LiveLanguage, unknown>

const CELEBRATE_MS = 2600

type Phase = 'off' | 'connecting' | 'on'
type Mode = 'demo' | 'cloud'
type ActiveSession = { controller: AbortController; handle?: LiveSessionHandle }

function toSessionHandle(result: void | (() => void) | LiveSessionHandle): LiveSessionHandle {
  if (result && typeof result === 'object') return result
  const cleanup = typeof result === 'function' ? result : undefined
  return { close: () => cleanup?.(), microphone: true, sendImage: () => undefined, sendText: () => undefined }
}

export function PpGrilloLiveAvatarModal({
  open,
  onClose,
  onConnectLiveBackend,
  defaultLanguage = 'es',
}: {
  open: boolean
  onClose: () => void
  /** Cloud Run / Vertex AI Gemini Live connector. When absent or unreachable, the modal runs its local demo. */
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
  const [caption, setCaption] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('off')
  const [mode, setMode] = useState<Mode>('demo')
  const [microphone, setMicrophone] = useState(true)
  const [draft, setDraft] = useState('')
  const [fallbackReason, setFallbackReason] = useState<LiveBridgeFailure | null>(null)
  const session = useRef<ActiveSession | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)

  function resetAvatar() {
    setAvatarState('idle')
    setMouthLevel(null)
    setCaption(null)
  }

  function disconnect() {
    const current = session.current
    session.current = null
    stopAllLiveAudio()
    if (current) {
      current.controller.abort()
      current.handle?.close()
      resetAvatar()
      setPhase('off')
    }
    releaseLiveAudioOutput()
  }

  function createBridge(current: ActiveSession): LiveBackendBridge {
    const { signal } = current.controller
    const guard =
      <T,>(fn: (value: T) => void) =>
      (value: T) => {
        if (!signal.aborted) fn(value)
      }
    return {
      language,
      languageCode: LIVE_LANGUAGE_CODES[language],
      setAvatarState: guard(setAvatarState),
      setMouthLevel: guard(setMouthLevel),
      setCaption: guard(setCaption),
      signal,
      onDisconnect: (failure) => {
        if (session.current !== current || signal.aborted) return
        if (!failure) {
          disconnect()
          return
        }
        console.warn('[live-avatar] Cloud Run session failed after reconnecting, using local demo:', failure)
        setFallbackReason(failure)
        void startDemo(current)
      },
    }
  }

  async function startDemo(current: ActiveSession) {
    current.handle?.close()
    current.handle = undefined
    setMode('demo')
    setMouthLevel(null)
    try {
      const handle = await startLocalDemoSession(createBridge(current))
      if (current.controller.signal.aborted) return handle.close()
      current.handle = handle
      setMicrophone(handle.microphone)
      setPhase('on')
    } catch (error) {
      if (current.controller.signal.aborted) return
      console.warn('[live-avatar] Local demo could not start:', error)
      if (session.current === current) session.current = null
      resetAvatar()
      setPhase('off')
    }
  }

  async function connect() {
    if (session.current) return
    stopAllLiveAudio()
    const current: ActiveSession = { controller: new AbortController() }
    session.current = current
    setPhase('connecting')
    setCaption(null)
    setFallbackReason(null)

    if (onConnectLiveBackend) {
      try {
        const handle = toSessionHandle(await onConnectLiveBackend(createBridge(current)))
        if (current.controller.signal.aborted) return handle.close()
        current.handle = handle
        setMicrophone(handle.microphone)
        setMode('cloud')
        setPhase('on')
        return
      } catch (error) {
        if (current.controller.signal.aborted) return
        console.warn('[live-avatar] Cloud Run bridge unavailable, using local demo:', error)
        setFallbackReason(error instanceof LiveBridgeError ? error.failure : { kind: 'unreachable' })
      }
    }
    await startDemo(current)
  }

  function changeLanguage(next: LiveLanguage) {
    if (next === language) return
    disconnect()
    onLanguageChange(next)
  }

  function sendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !session.current?.handle) return
    session.current.handle.sendText(text)
    setDraft('')
  }

  async function sendPhoto(file: File | undefined) {
    if (photoInput.current) photoInput.current.value = ''
    const handle = session.current?.handle
    if (!file || !handle) return
    try {
      await handle.sendImage(file)
    } catch (error) {
      console.warn('[live-avatar] Could not send photo:', error)
      setAvatarState(microphone ? 'listening' : 'idle')
    }
  }

  useEffect(() => () => disconnect(), [])

  useEffect(() => {
    if (avatarState !== 'celebrate' || (phase === 'on' && mode === 'cloud')) return
    const timer = setTimeout(() => setAvatarState(phase === 'on' && microphone ? 'listening' : 'idle'), CELEBRATE_MS)
    return () => clearTimeout(timer)
  }, [avatarState, phase, mode, microphone])

  const live = phase === 'on'
  const busy = live || phase === 'connecting'
  const cloud = live && mode === 'cloud'
  const modeLabel = phase === 'connecting' ? copy.mode.connecting : cloud ? copy.mode.cloud : copy.mode.demo

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <span
          role="status"
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#128C7E]"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              cloud ? 'animate-pulse bg-[#25D366]' : phase === 'connecting' ? 'animate-pulse bg-amber-400' : 'bg-slate-300'
            }`}
            aria-hidden="true"
          />
          {modeLabel}
          <span className="font-medium text-slate-400">· Beta</span>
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

      {fallbackReason && !cloud && phase !== 'connecting' ? (
        <p className="-mt-3 text-xs leading-relaxed text-slate-500">
          {describeLiveBridgeFailure(fallbackReason, language)}
        </p>
      ) : null}

      <div className="flex flex-col items-center gap-2 rounded-3xl bg-emerald-50/70 px-4 pt-4 pb-5">
        <PpGrilloAvatar
          state={avatarState}
          mouthLevel={mouthLevel}
          mouthSource={cloud ? 'live' : 'simulated'}
          className="h-44 w-44 sm:h-52 sm:w-52" />
        <p role="status" aria-live="polite" className="font-display text-base font-bold text-slate-800">
          {copy.status[avatarState]}
        </p>
        {caption ? (
          <p aria-live="polite" className="max-w-sm text-center text-sm leading-relaxed text-pretty text-slate-600">
            {caption}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={busy ? disconnect : connect}
          className={`flex h-12 items-center justify-center gap-2 rounded-full text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${
            busy
              ? 'border-2 border-slate-200 text-slate-700 hover:border-slate-300'
              : 'bg-[#25D366] text-white hover:bg-[#20bd5a]'
          }`}
        >
          {phase === 'connecting' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : live ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
          {phase === 'connecting' ? copy.connecting : live ? copy.stop : copy.start}
        </button>

        {live ? (
          <>
            {!microphone ? <p className="text-center text-sm text-slate-500">{copy.noMic}</p> : null}
            <div className="flex items-center gap-2">
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => sendPhoto(event.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                aria-label={copy.photoLabel}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition-colors hover:border-[#25D366] hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{copy.photo}</span>
              </button>
              <form onSubmit={sendText} className="flex min-w-0 flex-1 items-center gap-2">
                <label htmlFor="live-avatar-text" className="sr-only">
                  {copy.textLabel}
                </label>
                <input
                  id="live-avatar-text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={copy.textPlaceholder}
                  maxLength={500}
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 rounded-full border border-slate-200 px-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#25D366] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label={copy.send}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white transition-colors hover:bg-[#20bd5a] disabled:bg-slate-200 disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
                >
                  <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </>
        ) : null}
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
    </div>
  )
}
