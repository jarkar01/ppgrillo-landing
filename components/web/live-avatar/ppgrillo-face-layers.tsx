'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import type { LiveAvatarState } from '@/components/web/live-avatar/types'

export type MouthSource = 'live' | 'simulated'

/** Positions measured on the 720×720 public/images/ppgrillo-live-avatar.jpeg, as % of the image box. */
const EYES: CSSProperties[] = [
  { left: '30.8%', top: '48.2%', width: '13.4%', height: '13.9%' },
  { left: '56.8%', top: '48.2%', width: '13.4%', height: '13.9%' },
]
const MOUTH: CSSProperties = { left: '43.2%', top: '74.6%', width: '14.4%', height: '5.6%' }

/** How far the lids rest over the eyes in each state (0 = wide open, 1 = shut). */
const LID_REST: Record<LiveAvatarState, number> = {
  idle: 0.1,
  listening: 0,
  thinking: 0.34,
  speaking: 0.08,
  celebrate: 0.3,
}

const METAL_LID =
  'radial-gradient(120% 90% at 45% 0%, #c9c6bf 0%, #a19d95 45%, #7b7770 78%, #4a4641 100%)'
const MOUTH_FILL = 'radial-gradient(80% 110% at 50% 10%, #1d1815 0%, #2e2420 55%, #6b3a33 100%)'

const LIVE_GATE = 0.04

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Syllable-like rhythm for the local demo, where browser speech cannot be measured. */
function simulatedOpenness(t: number) {
  const syllable = Math.max(0, Math.sin(t * 2 * Math.PI * 4.3))
  const phrase = 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 0.7) * Math.sin(t * 2 * Math.PI * 0.31 + 1)
  const pause = Math.sin(t * 2 * Math.PI * 0.23) > 0.82 ? 0.1 : 1
  return Math.min(1, syllable * phrase * pause * 1.15)
}

/**
 * Eyelid and mouth overlays drawn on top of the PpGrillo photo. Blinks run on a random 3–6 s timer,
 * and while speaking a single animation frame loop drives the mouth from the live audio level
 * (Cloud Run) or from a simulated rhythm (local demo). Both stop when the state changes or on unmount.
 */
export function PpGrilloFaceLayers({
  state,
  mouthLevel,
  mouthSource,
}: {
  state: LiveAvatarState
  mouthLevel: number | null
  mouthSource: MouthSource
}) {
  const lids = useRef<(HTMLSpanElement | null)[]>([])
  const mouth = useRef<HTMLSpanElement>(null)
  const latestLevel = useRef<number | null>(mouthLevel)
  latestLevel.current = mouthLevel

  useEffect(() => {
    if (prefersReducedMotion()) return
    let timer: ReturnType<typeof setTimeout>

    const blink = (delay = 0) =>
      lids.current.forEach((lid) =>
        lid?.animate(
          [{ transform: 'scaleY(1)', offset: 0.45 }, { transform: 'scaleY(1)', offset: 0.6 }],
          { duration: 170, delay, easing: 'ease-in-out' },
        ),
      )

    const schedule = () => {
      timer = setTimeout(() => {
        blink()
        if (Math.random() < 0.22) blink(230)
        schedule()
      }, 3000 + Math.random() * 3000)
    }

    schedule()
    return () => {
      clearTimeout(timer)
      lids.current.forEach((lid) => lid?.getAnimations().forEach((animation) => animation.cancel()))
    }
  }, [])

  useEffect(() => {
    const node = mouth.current
    if (!node) return
    const setOpen = (open: number) => {
      node.style.transform = `scaleY(${open.toFixed(3)})`
      node.style.opacity = open > 0.02 ? '1' : '0'
    }

    if (state !== 'speaking') {
      setOpen(0)
      return
    }

    let frame = 0
    let smoothed = 0
    const started = performance.now()

    const tick = (now: number) => {
      let target = 0
      if (mouthSource === 'simulated') {
        target = simulatedOpenness((now - started) / 1000)
      } else {
        const level = latestLevel.current ?? 0
        target = Math.min(1, Math.max(0, (level - LIVE_GATE) / 0.55))
      }
      smoothed += (target - smoothed) * (target > smoothed ? 0.55 : 0.3)
      setOpen(smoothed)
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      setOpen(0)
    }
  }, [state, mouthSource])

  const lidRest = LID_REST[state]

  return (
    <div className="pointer-events-none absolute inset-0">
      {EYES.map((box, i) => (
        <span key={i} className="absolute overflow-hidden rounded-full" style={box}>
          <span
            ref={(node) => {
              lids.current[i] = node
            }}
            className="absolute inset-0 origin-top rounded-b-[45%] transition-transform duration-300 ease-out"
            style={{
              background: METAL_LID,
              boxShadow: 'inset 0 -2px 2px rgba(30, 26, 22, 0.55)',
              transform: `scaleY(${lidRest})`,
            }}
          />
        </span>
      ))}
      <span
        ref={mouth}
        className="absolute origin-top"
        style={{
          ...MOUTH,
          background: MOUTH_FILL,
          borderRadius: '45% 45% 50% 50% / 18% 18% 82% 82%',
          boxShadow: 'inset 0 2px 2px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.25)',
          transform: 'scaleY(0)',
          opacity: 0,
        }}
      />
    </div>
  )
}
