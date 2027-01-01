import Image from 'next/image'
import type { CSSProperties } from 'react'
import { Check, Ear, Sparkles, Volume2 } from 'lucide-react'
import type { LiveAvatarState } from '@/components/web/live-avatar/types'
import { cn } from '@/lib/utils'

const GREEN = '#25D366'
const DEEP = '#128C7E'
const RESTING = '#CBD5E1'
const CONFETTI = ['#4285F4', '#EA4335', '#FBBC05', '#25D366', '#4285F4', '#EA4335']

const RING_COLOR: Record<LiveAvatarState, string> = {
  idle: RESTING,
  listening: GREEN,
  thinking: DEEP,
  speaking: GREEN,
  celebrate: GREEN,
}

export function PpGrilloAvatar({
  state,
  mouthLevel,
  className,
}: {
  state: LiveAvatarState
  /** Live audio amplitude (0–1) from the backend. When absent, speaking uses a simulated pulse. */
  mouthLevel?: number | null
  className?: string
}) {
  const listening = state === 'listening'
  const thinking = state === 'thinking'
  const speaking = state === 'speaking'
  const celebrating = state === 'celebrate'
  const hasLiveLevel = typeof mouthLevel === 'number'
  const ringColor = RING_COLOR[state]

  const speakingRing: CSSProperties | undefined = speaking
    ? hasLiveLevel
      ? { transform: `scale(${1 + Math.min(1, Math.max(0, mouthLevel ?? 0)) * 0.08})`, transition: 'transform 80ms linear' }
      : { animation: 'ppg-voice 0.9s ease-in-out infinite' }
    : undefined

  return (
    <div
      className={cn('ppg-avatar relative isolate', className)}
      data-avatar-state={state}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-[18%] -bottom-1 h-3 rounded-full bg-foreground/10 blur-[2px]"
        style={celebrating ? { animation: 'ppg-shadow 1.1s ease-in-out infinite' } : undefined}
      />

      {listening ? (
        <>
          <span className="absolute inset-0 rounded-full border-2" style={{ borderColor: GREEN, animation: 'ppg-halo 1.6s ease-out infinite' }} />
          <span className="absolute inset-0 rounded-full border-2" style={{ borderColor: GREEN, animation: 'ppg-halo 1.6s ease-out 0.5s infinite' }} />
        </>
      ) : null}

      {speaking ? (
        <span
          className="absolute -inset-1.5 rounded-full"
          style={{ backgroundColor: GREEN, opacity: 0.18, ...speakingRing }}
        />
      ) : null}

      {thinking ? (
        <span
          className="absolute -inset-1 rounded-full"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${DEEP} 90deg, transparent 180deg)`,
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))',
            animation: 'ppg-spin 1.4s linear infinite',
          }}
        />
      ) : null}

      <div
        className="relative h-full w-full"
        style={{ animation: celebrating ? 'ppg-jump 1.1s ease-in-out infinite' : 'ppg-float 4s ease-in-out infinite' }}
      >
        <div
          className="relative h-full w-full overflow-hidden rounded-full border-4 bg-card shadow-sm transition-colors duration-300"
          style={{ borderColor: ringColor }}
        >
          <Image
            src="/images/ppgrillo-live-avatar.jpeg"
            alt=""
            fill
            sizes="(min-width: 640px) 208px, 176px"
            priority
            className="object-cover"
          />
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
    'absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card shadow-sm transition-colors duration-300 sm:bottom-2 sm:right-2'

  if (state === 'idle') {
    return <span className={cn(base, 'h-5 w-5 bg-muted sm:h-5 sm:w-5')} style={{ backgroundColor: RESTING }} />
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
