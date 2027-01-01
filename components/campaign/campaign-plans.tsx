import { PlanGrid } from '@/components/plans/plan-grid'
import { FREE_TRIAL_TAGLINE } from '@/lib/plans'

export function CampaignPlans() {
  return (
    <section
      id="planes"
      aria-labelledby="planes-title"
      className="mx-auto flex w-full max-w-md flex-col items-center gap-5 px-4 pt-6 pb-10 text-center sm:max-w-2xl lg:max-w-6xl"
    >
      <div className="flex flex-col items-center gap-2">
        <h2 id="planes-title" className="font-display text-2xl font-extrabold tracking-tight text-balance text-slate-900">
          Planes
        </h2>
        <p className="text-pretty text-sm font-semibold leading-relaxed text-[#128C7E]">{FREE_TRIAL_TAGLINE}</p>
      </div>

      <PlanGrid />

      <p className="text-xs text-slate-500">Pago seguro con Mercado Pago • Cobro mensual • Cancela cuando quieras</p>
    </section>
  )
}
