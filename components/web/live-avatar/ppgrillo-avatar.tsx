import Image from 'next/image'
import type { CSSProperties } from 'react'
import { Check, Ear, Sparkles, Volume2 } from 'lucide-react'
import type { LiveAvatarState } from '@/components/web/live-avatar/types'
import { PpGrilloFaceLayers, type MouthSource } from '@/components/web/live-avatar/ppgrillo-face-layers'
import { cn } from '@/lib/utils'

const GREEN = '#25D366'
const DEEP = '#128C7E'
const RESTING = '#CBD5E1'
const CONFETTI = ['#4285F4', '#EA4335', '#FBBC05', '#25D366', '#4285F4', '#EA4335']

const FRAME_RADIUS = 'rounded-[2rem]'

const RING_COLOR: Record<LiveAvatarState, string> = {
  idle: RESTING,
  listening: GREEN,
  thinking: DEEP,
  speaking: GREEN,
  celebrate: GREEN,
}

const CRICKET_MOTION: Record<LiveAvatarState, string> = {
  idle: 'ppg-breathe 4.2s ease-in-out infinite',
  listening: 'ppg-listen 2.6s ease-in-out infinite',
  thinking: 'ppg-ponder 3.2s ease-in-out infinite',
  speaking: 'ppg-speak 0.42s ease-in-out infinite',
  celebrate: 'ppg-celebrate 1.1s ease-in-out infinite',
}

export function PpGrilloAvatar({
  state,
  mouthLevel,
  mouthSource = 'simulated',
  className,
}: {
  state: LiveAvatarState
  /** Live audio amplitude (0–1) measured by the AnalyserNode on the Cloud Run voice. */
  mouthLevel?: number | null
  /** `live` follows `mouthLevel` only; `simulated` (local demo) animates a speech rhythm. */
  mouthSource?: MouthSource
  className?: string
}) {
  const listening = state === 'listening'
  const thinking = state === 'thinking'
  const speaking = state === 'speaking'
  const celebrating = state === 'celebrate'
  const level = typeof mouthLevel === 'number' ? Math.min(1, Math.max(0, mouthLevel)) : null
  const liveVoice = speaking && mouthSource === 'live'
  const ringColor = RING_COLOR[state]

  const cricketMotion: CSSProperties = liveVoice
    ? {
        transform: `translateY(${-(level ?? 0) * 3}px) rotate(${(level ?? 0) * -1.5}deg)`,
        transition: 'transform 90ms linear',
      }
    : { animation: CRICKET_MOTION[state] }

  const voiceHalo: CSSProperties | undefined = speaking
    ? liveVoice
      ? { transform: `scale(${1 + (level ?? 0) * 0.08})`, transition: 'transform 80ms linear' }
      : { animation: 'ppg-voice 0.9s ease-in-out infinite' }
    : undefined

  return (
    <div className={cn('ppg-avatar relative isolate', className)} data-avatar-state={state} aria-hidden="true">
      <div
        className="absolute inset-x-[22%] -bottom-1 h-3 rounded-full bg-foreground/10 blur-[2px]"
        style={celebrating ? { animation: 'ppg-shadow 1.1s ease-in-out infinite' } : undefined}
      />

      {listening ? (
        <>
          <span className={cn('absolute inset-0 border-2', FRAME_RADIUS)} style={{ borderColor: GREEN, animation: 'ppg-halo 1.6s ease-out infinite' }} />
          <span className={cn('absolute inset-0 border-2', FRAME_RADIUS)} style={{ borderColor: GREEN, animation: 'ppg-halo 1.6s ease-out 0.5s infinite' }} />
        </>
      ) : null}

      {speaking ? (
        <span className={cn('absolute -inset-1.5', FRAME_RADIUS)} style={{ backgroundColor: GREEN, opacity: 0.16, ...voiceHalo }} />
      ) : null}

      {thinking ? <span className={cn('ppg-orbit absolute -inset-1', FRAME_RADIUS)} style={{ ['--ppg-orbit-color' as string]: DEEP }} /> : null}

      <div
        className={cn(
          'relative h-full w-full border-2 bg-card/40 p-1 shadow-sm backdrop-blur-sm transition-colors duration-300',
          FRAME_RADIUS,
        )}
        style={{ borderColor: `color-mix(in srgb, ${ringColor} 55%, transparent)` }}
      >
        <div className="relative h-full w-full origin-bottom" style={cricketMotion}>
          <Image
            src="/images/ppgrillo-live-avatar.jpeg"
            alt=""
            fill
            sizes="(min-width: 640px) 208px, 176px"
            priority
            className="rounded-[1.6rem] object-contain"
          />
          <PpGrilloFaceLayers state={state} mouthLevel={level} mouthSource={mouthSource} />
        </div>

        <StateBadge state={state} />
      </div>

      {celebrating ? (
        <div className="pointer-events-none absolute inset-x-0 -top-2 flex justify-center gap-3">
          {CONFETTI.map((color, i) => (
            <span
              key={i}
              className="h-2 w-1.5 rounded-sm"
              style={{ backgroundColor: color, animation: `ppg-confetti 1.2s ease-in ${i * 0.12}s infinite` }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function StateBadge({ state }: { state: LiveAvatarState }) {
  const base =
    'absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card shadow-sm transition-colors duration-300'

  if (state === 'idle') {
    return <span className={cn(base, '-bottom-1 -right-1 h-5 w-5')} style={{ backgroundColor: RESTING }} />
  }

  if (state === 'thinking') {
    return (
      <span className={cn(base, 'gap-0.5')} style={{ backgroundColor: DEEP }}>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-primary-foreground"
            style={{ animation: `ppg-dot 1s ease-in-out ${i * 0.15}s infinite` }}
          />
        ))}
      </span>
    )
  }

  const Icon = state === 'listening' ? Ear : state === 'speaking' ? Volume2 : state === 'celebrate' ? Sparkles : Check

  return (
    <span className={base} style={{ backgroundColor: GREEN }}>
      <Icon className="h-4 w-4 text-primary-foreground" strokeWidth={2.5} />
    </span>
  )
}
