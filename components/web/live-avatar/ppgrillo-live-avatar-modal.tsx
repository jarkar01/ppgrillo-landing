'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera, Loader2, Mic, MicOff, SendHorizontal } from 'lucide-react'
import { Modal } from '@/components/web/modal'
import { PpGrilloAvatar } from '@/components/web/live-avatar/ppgrillo-avatar'
import { startLocalDemoSession } from '@/components/web/live-avatar/local-demo-session'
import { releaseLiveAudioOutput, stopAllLiveAudio } from '@/components/web/live-avatar/live-media'
import {
  startPassiveCamera,
  type PassiveCameraHandle,
  type PassiveCameraStatus,
} from '@/components/web/live-avatar/passive-camera'
import {
  ChatModeNotice,
  LiveBalanceBar,
  LivePlansView,
  LiveTopUpView,
} from '@/components/web/live-avatar/live-plan-views'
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
import {
  LIVE_PLANS,
  applyAddon,
  canStartMediaTask,
  chatTasksLeft,
  consumeMediaMinute,
  freshBalances,
  planMode,
  startMediaTask,
  type CheckoutItem,
  type LiveBalances,
  type LivePlanTier,
  type LiveTaskFunding,
} from '@/lib/live-plans'
import {
  SIMULATED_CHECKOUT,
  buildCheckoutPayload,
  getLiveUserId,
  openCheckout,
  startLiveCheckout,
} from '@/lib/live-checkout-client'
import { LIVE_BRIDGE_HOST } from '@/lib/live-bridge-config'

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
    mode: {
      demo: 'Modo demo local',
      cloud: 'Conectado a Cloud Run',
      connecting: 'Conectando…',
      ready: 'Cloud Run listo',
    },
    fallbackTitle: 'No se pudo usar Cloud Run, seguimos en modo demo local',
    quickPlanLabel: 'Modo',
    quickPlans: { voice: 'Voz', live: 'Live "Emma"' },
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
    camera: { active: 'Cámara activa', paused: 'Cámara en pausa por inactividad', noDisk: 'Sin grabación en disco' },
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
    mode: {
      demo: 'Local demo mode',
      cloud: 'Connected to Cloud Run',
      connecting: 'Connecting…',
      ready: 'Cloud Run ready',
    },
    fallbackTitle: 'Cloud Run was unavailable, running the local demo',
    quickPlanLabel: 'Mode',
    quickPlans: { voice: 'Voice', live: 'Live "Emma"' },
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
    camera: { active: 'Camera on', paused: 'Camera paused (no activity)', noDisk: 'No recording to disk' },
  },
} satisfies Record<LiveLanguage, unknown>

const CELEBRATE_MS = 2600
const MINUTE_MS = 60_000

type Phase = 'off' | 'connecting' | 'on'
type Mode = 'demo' | 'cloud'
type View = 'session' | 'plans' | 'topup'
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
  initialBalances,
  initialTier = 'voice',
}: {
  open: boolean
  onClose: () => void
  /** Cloud Run / Vertex AI Gemini Live connector. When absent or unreachable, the modal runs its local demo. */
  onConnectLiveBackend?: LiveBackendConnector
  defaultLanguage?: LiveLanguage
  /** Plan balances for this user/session. Defaults to a fresh month of `initialTier`. */
  initialBalances?: LiveBalances
  initialTier?: LivePlanTier
}) {
  const [language, setLanguage] = useState<LiveLanguage>(defaultLanguage)
  const [balances, setBalances] = useState<LiveBalances>(() => initialBalances ?? freshBalances(initialTier))
  const copy = COPY[language]

  return (
    <Modal open={open} onClose={onClose} title={copy.title} description={copy.description}>
      {open ? (
        <LiveAvatarBody
          language={language}
          onLanguageChange={setLanguage}
          onConnectLiveBackend={onConnectLiveBackend}
          balances={balances}
          onBalancesChange={setBalances}
          onContinueChat={onClose}
        />
      ) : null}
    </Modal>
  )
}

function LiveAvatarBody({
  language,
  onLanguageChange,
  onConnectLiveBackend,
  balances,
  onBalancesChange,
  onContinueChat,
}: {
  language: LiveLanguage
  onLanguageChange: (language: LiveLanguage) => void
  onConnectLiveBackend?: LiveBackendConnector
  balances: LiveBalances
  onBalancesChange: (balances: LiveBalances | ((previous: LiveBalances) => LiveBalances)) => void
  onContinueChat: () => void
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
  const [view, setView] = useState<View>('session')
  const [chatFallback, setChatFallback] = useState(false)
  const [cameraStatus, setCameraStatus] = useState<PassiveCameraStatus | 'off'>('off')
  const [checkoutPending, setCheckoutPending] = useState<string | null>(null)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const session = useRef<ActiveSession | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const camera = useRef<PassiveCameraHandle | null>(null)
  const funding = useRef<LiveTaskFunding | null>(null)
  const balancesRef = useRef(balances)
  balancesRef.current = balances

  const tierMode = planMode(balances)

  function resetAvatar() {
    setAvatarState('idle')
    setMouthLevel(null)
    setCaption(null)
  }

  function stopCamera() {
    camera.current?.stop()
    camera.current = null
    setCameraStatus('off')
  }

  function disconnect() {
    const current = session.current
    session.current = null
    funding.current = null
    stopAllLiveAudio()
    stopCamera()
    if (current) {
      current.controller.abort()
      current.handle?.close()
      resetAvatar()
      setPhase('off')
    }
    releaseLiveAudioOutput()
  }

  function switchToChatFallback() {
    disconnect()
    setChatFallback(true)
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
      onInterrupted: () => {
        if (signal.aborted) return
        setMouthLevel(null)
        camera.current?.pause()
      },
      onDisconnect: (failure) => {
        if (session.current !== current || signal.aborted) return
        if (!failure) {
          disconnect()
          return
        }
        console.warn('[live-avatar] Cloud Run session failed after reconnecting, using local demo:', failure)
        stopCamera()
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
      funding.current = null
      resetAvatar()
      setPhase('off')
    }
  }

  async function connect() {
    if (session.current) return
    const started = startMediaTask(balancesRef.current)
    if (!started) {
      setChatFallback(planMode(balancesRef.current) !== 'chat')
      return
    }
    onBalancesChange(started.balances)
    funding.current = started.funding
    setChatFallback(false)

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
    camera.current?.noteActivity()
    session.current.handle.sendText(text)
    setDraft('')
  }

  async function sendPhoto(file: File | undefined) {
    if (photoInput.current) photoInput.current.value = ''
    const handle = session.current?.handle
    if (!file || !handle) return
    camera.current?.noteActivity()
    try {
      await handle.sendImage(file)
    } catch (error) {
      console.warn('[live-avatar] Could not send photo:', error)
      setAvatarState(microphone ? 'listening' : 'idle')
    }
  }

  async function runCheckout(item: CheckoutItem, key: string, applySimulated: () => void) {
    setCheckoutPending(key)
    setCheckoutError(null)
    const result = await startLiveCheckout(buildCheckoutPayload(item, getLiveUserId()))
    setCheckoutPending(null)
    if (result.status === 'simulated') {
      applySimulated()
      setView('session')
    } else if (result.status === 'redirect') {
      openCheckout(result.url)
    } else {
      setCheckoutError(result.message)
    }
  }

  function choosePlan(tier: LivePlanTier) {
    const activate = () => {
      disconnect()
      onBalancesChange((previous) => freshBalances(tier, previous))
      setChatFallback(false)
      setView('session')
    }
    if (tier === 'free') return activate()
    void runCheckout({ kind: 'plan', plan_id: tier }, tier, activate)
  }

  function buyTopUp() {
    const sku = LIVE_PLANS[balances.plan_tier].addon
    void runCheckout({ kind: 'addon', addon_sku: sku }, sku, () => {
      onBalancesChange((previous) => applyAddon(previous, sku))
      setChatFallback(false)
    })
  }

  function openView(next: View) {
    setCheckoutError(null)
    setView(next)
  }

  useEffect(() => () => disconnect(), [])

  useEffect(() => {
    if (avatarState !== 'celebrate' || (phase === 'on' && mode === 'cloud')) return
    const timer = setTimeout(() => setAvatarState(phase === 'on' && microphone ? 'listening' : 'idle'), CELEBRATE_MS)
    return () => clearTimeout(timer)
  }, [avatarState, phase, mode, microphone])

  useEffect(() => {
    if (phase !== 'on') return
    const timer = setInterval(() => {
      const current = funding.current
      if (!current) return
      const next = consumeMediaMinute(balancesRef.current, current)
      if (!next) {
        switchToChatFallback()
        return
      }
      funding.current = next.funding
      onBalancesChange(next.balances)
    }, MINUTE_MS)
    return () => clearInterval(timer)
  }, [phase])

  const liveCamera = phase === 'on' && mode === 'cloud' && tierMode === 'live'

  useEffect(() => {
    if (!liveCamera) return
    let cancelled = false
    startPassiveCamera({
      onFrame: (frame) => void session.current?.handle?.sendFrame?.(frame),
      onStatusChange: (status) => {
        if (!cancelled) setCameraStatus(status)
      },
    })
      .then((handle) => {
        if (cancelled) return handle.stop()
        camera.current = handle
        setCameraStatus('active')
      })
      .catch((error) => console.warn('[live-avatar] Passive camera unavailable; voice and photos still work.', error))
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [liveCamera])

  useEffect(() => {
    if (avatarState === 'thinking') camera.current?.noteActivity()
  }, [avatarState])

  const live = phase === 'on'
  const busy = live || phase === 'connecting'
  const cloud = live && mode === 'cloud'
  const demoFallback = !cloud && phase !== 'connecting' && (live || fallbackReason !== null)
  const modeLabel =
    phase === 'connecting'
      ? copy.mode.connecting
      : cloud
        ? copy.mode.cloud
        : demoFallback
          ? copy.mode.demo
          : copy.mode.ready
  const chatNotice = !busy && (tierMode === 'chat' ? 'chat_plan' : chatFallback ? 'fallback' : null)

  if (view === 'plans') {
    return (
      <LivePlansView
        balances={balances}
        language={language}
        pendingId={checkoutPending}
        error={checkoutError}
        simulated={SIMULATED_CHECKOUT}
        onBack={() => openView('session')}
        onChoose={choosePlan}
      />
    )
  }

  if (view === 'topup') {
    return (
      <LiveTopUpView
        balances={balances}
        language={language}
        pending={checkoutPending !== null}
        error={checkoutError}
        simulated={SIMULATED_CHECKOUT}
        onBack={() => openView('session')}
        onPay={buyTopUp}
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <span
          role="status"
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#128C7E]"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              cloud
                ? 'animate-pulse bg-[#25D366]'
                : phase === 'connecting'
                  ? 'animate-pulse bg-amber-400'
                  : demoFallback
                    ? 'bg-amber-500'
                    : 'bg-[#25D366]'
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
        <div role="alert" className="-mt-2 flex flex-col gap-0.5 rounded-2xl bg-amber-50 px-4 py-3 text-xs leading-relaxed">
          <p className="font-semibold text-amber-900">{copy.fallbackTitle}</p>
          <p className="text-amber-800">
            {describeLiveBridgeFailure(fallbackReason, language)}
            <span className="text-amber-700/80"> · {LIVE_BRIDGE_HOST}</span>
          </p>
        </div>
      ) : null}

      <LiveBalanceBar
        balances={balances}
        language={language}
        onTopUp={() => openView('topup')}
        onPlans={() => openView('plans')}
      />

      <div className="-mt-2 flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">{copy.quickPlanLabel}</span>
        <div role="radiogroup" aria-label={copy.quickPlanLabel} className="flex rounded-full bg-slate-100 p-1">
          {(['voice', 'live'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              role="radio"
              aria-checked={balances.plan_tier === tier}
              disabled={checkoutPending !== null}
              onClick={() => balances.plan_tier !== tier && choosePlan(tier)}
              className="h-8 rounded-full px-3 text-xs font-bold text-slate-600 transition-colors disabled:opacity-60 aria-checked:bg-white aria-checked:text-[#128C7E] aria-checked:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
            >
              {copy.quickPlans[tier]}
              <span className="ml-1 font-medium text-slate-400">${LIVE_PLANS[tier].priceMxn}</span>
            </button>
          ))}
        </div>
      </div>
      {checkoutError ? <p className="-mt-3 text-xs text-red-600">{checkoutError}</p> : null}

      <div className="flex flex-col items-center gap-2 rounded-3xl bg-emerald-50/70 px-4 pt-4 pb-5">
        <div className="relative">
          <PpGrilloAvatar
            state={avatarState}
            mouthLevel={mouthLevel}
            mouthSource={cloud ? 'live' : 'simulated'}
            className="h-44 w-44 sm:h-52 sm:w-52" />
          {cameraStatus !== 'off' ? (
            <span
              className={`absolute top-2 left-2 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                cameraStatus === 'active' ? 'bg-[#25D366]' : 'bg-slate-300'
              }`}
              title={cameraStatus === 'active' ? copy.camera.active : copy.camera.paused}
              aria-hidden="true"
            />
          ) : null}
        </div>
        <p
          role="status"
          aria-live="polite"
          className="min-h-6 text-center font-display text-base leading-6 font-bold text-balance text-slate-800"
        >
          {copy.status[avatarState]}
        </p>
        {cameraStatus !== 'off' ? (
          <p className="flex items-center gap-1.5 text-center text-xs leading-relaxed text-slate-500">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${cameraStatus === 'active' ? 'bg-[#25D366]' : 'bg-slate-300'}`}
              aria-hidden="true"
            />
            {cameraStatus === 'active' ? copy.camera.active : copy.camera.paused} · {copy.camera.noDisk}
          </p>
        ) : null}
        {caption ? (
          <p aria-live="polite" className="max-w-sm text-center text-sm leading-relaxed text-pretty text-slate-600">
            {caption}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        {chatNotice ? (
          <ChatModeNotice
            reason={chatNotice}
            language={language}
            chatTasks={chatTasksLeft(balances)}
            onContinueChat={onContinueChat}
            onTopUp={() => openView('topup')}
            onPlans={() => openView('plans')}
          />
        ) : (
          <button
            type="button"
            onClick={busy ? disconnect : connect}
            disabled={!busy && !canStartMediaTask(balances)}
            className={`flex h-12 items-center justify-center gap-2 rounded-full text-sm font-bold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${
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
        )}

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

      <fieldset className="min-w-0 border-t border-slate-100 pt-4">
        <legend className="sr-only">{copy.simulateLabel}</legend>
        <p className="mb-2 text-xs font-semibold text-slate-500" aria-hidden="true">
          {copy.simulateLabel}
        </p>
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
