'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { BrandIdentity } from '@/components/brand-identity'
import { StartFreeButton } from '@/components/web/start-free'
import { SaveLinkButton } from '@/components/web/save-link-button'

type Step = {
  question: string
  options: string[]
  answer: number
  hint: string
  praise: string
}

const PROBLEM =
  'Para la kermés de la escuela, Sofía horneó 4 charolas con 15 galletas cada una. Vendió 38 galletas. ¿Cuántas galletas le quedan?'

const STEPS: Step[] = [
  {
    question: 'Antes de hacer cuentas: ¿qué nos pide averiguar el problema?',
    options: ['Cuántas galletas horneó', 'Cuántas galletas le quedan', 'Cuántas charolas vendió'],
    answer: 1,
    hint: 'Vuelve a leer la última pregunta del problema. ¿Qué quiere saber al final?',
    praise: '¡Exacto! Queremos saber cuántas le quedan.',
  },
  {
    question: 'Para saber cuántas le quedan, primero necesitamos cuántas horneó. Si hay 4 charolas con 15 en cada una, ¿qué operación nos ayuda?',
    options: ['4 + 15', '4 × 15', '15 − 4'],
    answer: 1,
    hint: 'Imagina las 4 charolas: cada una tiene 15. ¿Sumamos 15 una vez o lo repetimos varias veces?',
    praise: 'Muy bien: repetir 15 cuatro veces es multiplicar.',
  },
  {
    question: '¿Cuánto es 4 × 15? Pista: 15 + 15 = 30.',
    options: ['45', '60', '19'],
    answer: 1,
    hint: 'Si 2 charolas son 30, ¿cuánto serán 2 charolas más?',
    praise: '¡Eso! 30 + 30 = 60 galletas.',
  },
  {
    question: 'Horneó 60 y vendió 38. ¿Cuántas galletas le quedan?',
    options: ['98', '22', '32'],
    answer: 1,
    hint: 'Si vendió galletas, ¿le quedan más o menos que 60? Prueba restando: 60 − 38.',
    praise: '¡Lo lograste! A Sofía le quedan 22 galletas.',
  },
]

type Turn = { from: 'tutor' | 'student'; text: string }

function Bubble({ turn }: { turn: Turn }) {
  return (
    <p
      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed text-pretty ${
        turn.from === 'student'
          ? 'self-end rounded-br-md bg-[#25D366] text-white'
          : 'self-start rounded-bl-md bg-slate-100 text-slate-800'
      }`}
    >
      {turn.text}
    </p>
  )
}

const INITIAL_TURNS: Turn[] = [
  { from: 'tutor', text: `Te leo el ejercicio: ${PROBLEM}` },
  { from: 'tutor', text: STEPS[0].question },
]

export function GuidedDemo() {
  const [stepIndex, setStepIndex] = useState(0)
  const [turns, setTurns] = useState<Turn[]>(INITIAL_TURNS)
  const [tried, setTried] = useState<number[]>([])
  const step = STEPS[stepIndex]
  const done = stepIndex >= STEPS.length

  function choose(option: number) {
    if (!step) return
    const picked: Turn = { from: 'student', text: step.options[option] }
    if (option !== step.answer) {
      setTried((list) => [...list, option])
      setTurns((list) => [...list, picked, { from: 'tutor', text: step.hint }])
      return
    }
    const next = STEPS[stepIndex + 1]
    setTried([])
    setStepIndex(stepIndex + 1)
    setTurns((list) => [
      ...list,
      picked,
      { from: 'tutor', text: step.praise },
      ...(next ? [{ from: 'tutor' as const, text: next.question }] : []),
    ])
  }

  function restart() {
    setStepIndex(0)
    setTried([])
    setTurns(INITIAL_TURNS)
  }

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <Link
          href="/"
          className="flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-slate-600 hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Volver al inicio</span>
        </Link>
        <BrandIdentity />
        <span className="w-10" aria-hidden="true" />
      </header>

      <p className="mx-4 mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-pretty text-slate-700">
        <strong className="font-semibold text-slate-900">Ejemplo de práctica, 4.º a 6.º de primaria (NEM).</strong>{' '}
        No usa tus 3 tareas de cortesía. Así guía PpGrillo: con preguntas, sin dar la respuesta.
      </p>

      <section aria-label="Conversación de ejemplo" aria-live="polite" className="flex flex-1 flex-col gap-3 px-4 py-5">
        {turns.map((turn, i) => (
          <Bubble key={i} turn={turn} />
        ))}
      </section>

      <div className="sticky bottom-0 flex flex-col gap-3 border-t border-slate-200 bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {done ? (
          <div className="flex flex-col items-center gap-2.5 text-center">
            <p className="font-display text-lg font-bold text-balance text-slate-900">
              Así de fácil se ve con la tarea de verdad.
            </p>
            <StartFreeButton>Ahora con mi tarea real</StartFreeButton>
            <div className="flex flex-wrap items-center justify-center gap-1">
              <SaveLinkButton />
              <button
                type="button"
                onClick={restart}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-slate-600 hover:bg-emerald-50 hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Repetir ejemplo
              </button>
            </div>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold text-slate-500">Elige tu respuesta</legend>
            <div className="flex flex-wrap gap-2">
              {step.options.map((option, i) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => choose(i)}
                  disabled={tried.includes(i)}
                  className="min-h-11 flex-1 rounded-full border-2 border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-800 transition-colors hover:border-[#25D366] hover:text-[#128C7E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through"
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  )
}
