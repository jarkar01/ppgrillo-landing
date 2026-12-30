import type { CSSProperties } from 'react'
import type { LiveAvatarState } from '@/components/web/live-avatar/types'

const GREEN = '#25D366'
const DEEP = '#128C7E'
const BELLY = '#E8FBEF'
const INK = '#0F172A'
const CONFETTI = ['#4285F4', '#EA4335', '#FBBC05', '#25D366']

/** Rotations and scales on SVG parts pivot around their own box, not the canvas origin. */
function pivot(origin: string, animation?: string): CSSProperties {
  return { transformBox: 'fill-box', transformOrigin: origin, animation }
}

export function PpGrilloAvatar({
  state,
  mouthLevel,
  className,
}: {
  state: LiveAvatarState
  /** Live audio amplitude (0–1) from the backend. When absent, speaking uses a simulated lip-sync. */
  mouthLevel?: number | null
  className?: string
}) {
  const listening = state === 'listening'
  const thinking = state === 'thinking'
  const speaking = state === 'speaking'
  const celebrating = state === 'celebrate'
  const hasLiveLevel = typeof mouthLevel === 'number'

  const antennaSpeed = listening ? '0.55s' : celebrating ? '0.4s' : '3.2s'
  const pupilShift = thinking ? 'translate(3px, -5px)' : listening ? 'translate(0, 1px)' : 'translate(0, 0)'

  return (
    <svg viewBox="0 0 200 210" className={className} aria-hidden="true" data-state={state}>
      <ellipse
        cx="100"
        cy="196"
        rx="46"
        ry="7"
        fill={INK}
        opacity="0.08"
        style={pivot('center', celebrating ? 'ppg-shadow 1.1s ease-in-out infinite' : undefined)}
      />

      <g style={pivot('center bottom', celebrating ? 'ppg-jump 1.1s ease-in-out infinite' : undefined)}>
        <g style={pivot('center bottom', 'ppg-breathe 3.6s ease-in-out infinite')}>
          <path d="M60 160 Q36 150 40 182 L58 186" fill="none" stroke={DEEP} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M140 160 Q164 150 160 182 L142 186" fill="none" stroke={DEEP} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />

          <ellipse cx="100" cy="150" rx="48" ry="38" fill={GREEN} />
          <ellipse cx="100" cy="158" rx="30" ry="22" fill={BELLY} />
          <path d="M80 186 v6 M120 186 v6" stroke={DEEP} strokeWidth="6" strokeLinecap="round" />

          <g style={pivot('right bottom', `ppg-antenna-l ${antennaSpeed} ease-in-out infinite`)}>
            <path d="M86 52 Q74 22 52 16" fill="none" stroke={DEEP} strokeWidth="4" strokeLinecap="round" />
            <circle cx="52" cy="16" r="6" fill={listening ? GREEN : DEEP} />
          </g>
          <g style={pivot('left bottom', `ppg-antenna-r ${antennaSpeed} ease-in-out infinite`)}>
            <path d="M114 52 Q126 22 148 16" fill="none" stroke={DEEP} strokeWidth="4" strokeLinecap="round" />
            <circle cx="148" cy="16" r="6" fill={listening ? GREEN : DEEP} />
          </g>

          {listening ? (
            <g fill="none" stroke={GREEN} strokeWidth="2.5">
              <circle cx="52" cy="16" r="10" style={pivot('center', 'ppg-ping 1.2s ease-out infinite')} />
              <circle cx="148" cy="16" r="10" style={pivot('center', 'ppg-ping 1.2s ease-out 0.3s infinite')} />
            </g>
          ) : null}

          <circle cx="100" cy="90" r="46" fill={GREEN} />

          {[82, 118].map((cx) => (
            <g key={cx} style={pivot('center', 'ppg-blink 4.8s ease-in-out infinite')}>
              <circle cx={cx} cy="84" r="14" fill="#FFFFFF" />
              <g style={{ transform: pupilShift, transition: 'transform 300ms ease' }}>
                <circle cx={cx + 2} cy="86" r="6.5" fill={INK} />
                <circle cx={cx + 4} cy="83.5" r="2" fill="#FFFFFF" />
              </g>
            </g>
          ))}

          {speaking ? (
            <ellipse
              cx="100"
              cy="112"
              rx="10"
              ry="8"
              fill={INK}
              style={{
                ...pivot('center', hasLiveLevel ? undefined : 'ppg-talk 0.42s ease-in-out infinite'),
                transform: hasLiveLevel ? `scaleY(${0.15 + 0.85 * Math.min(1, Math.max(0, mouthLevel ?? 0))})` : undefined,
                transition: hasLiveLevel ? 'transform 60ms linear' : undefined,
              }}
            />
          ) : celebrating ? (
            <path d="M86 106 Q100 126 114 106 Z" fill={INK} />
          ) : thinking ? (
            <path d="M93 113 h14" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          ) : (
            <path d="M90 109 Q100 118 110 109" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          )}
        </g>
      </g>

      {thinking ? (
        <g fill={DEEP}>
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={150 + i * 12}
              cy="58"
              r="4"
              style={pivot('center', `ppg-dot 1.2s ease-in-out ${i * 0.18}s infinite`)}
            />
          ))}
        </g>
      ) : null}

      {celebrating ? (
        <g>
          {CONFETTI.flatMap((color, i) => [
            <rect
              key={`a${i}`}
              x={30 + i * 14}
              y="40"
              width="6"
              height="10"
              rx="1.5"
              fill={color}
              style={pivot('center', `ppg-confetti 1.3s ease-in ${i * 0.15}s infinite`)}
            />,
            <rect
              key={`b${i}`}
              x={120 + i * 14}
              y="34"
              width="6"
              height="10"
              rx="1.5"
              fill={color}
              style={pivot('center', `ppg-confetti 1.3s ease-in ${0.3 + i * 0.12}s infinite`)}
            />,
          ])}
        </g>
      ) : null}
    </svg>
  )
}
