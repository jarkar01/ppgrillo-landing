import { PlanGrid } from '@/components/plans/plan-grid'
import { FREE_TRIAL_TAGLINE } from '@/lib/plans'

type PricingProps = {
  title?: string
}

export function Pricing({ title = 'Un precio simple para recuperar tus tardes.' }: PricingProps = {}) {
  return (
    <section id="precios" className="relative z-20 scroll-mt-20">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-10 px-5 py-16 sm:px-8 lg:py-24">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-primary">Precios y planes</p>
          <h2 className="text-balance font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {title}
          </h2>
          <span className="rounded-full bg-accent px-4 py-1.5 text-xs font-bold text-accent-foreground">
            {FREE_TRIAL_TAGLINE}
          </span>
        </div>

        <PlanGrid />

        <p className="text-center text-xs text-slate-500">
          Pago seguro con Mercado Pago • Cobro mensual • Cancela cuando quieras sin contratos
        </p>
      </div>
    </section>
  )
}
