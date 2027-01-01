import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MessageCircle } from 'lucide-react'
import { StartCta } from '@/components/start-cta'

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 py-3 sm:px-8">
        <Link href="/" className="flex flex-col items-start leading-none" aria-label="PpGrillo, powered by Google">
          <span className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            <span style={{ color: '#EA4335' }}>P</span>
            <span style={{ color: '#34A853' }}>p</span>
            <span style={{ color: '#4285F4' }}>Grill</span>
            <span style={{ color: '#FBBC05' }}>o</span>
          </span>
          <span className="mt-1 flex w-full items-center justify-end gap-1 text-[11px] font-medium text-slate-500">
            powered by{' '}
            <span className="font-semibold">
              <span style={{ color: '#4285F4' }}>G</span>
              <span style={{ color: '#EA4335' }}>o</span>
              <span style={{ color: '#FBBC05' }}>o</span>
              <span style={{ color: '#4285F4' }}>g</span>
              <span style={{ color: '#34A853' }}>l</span>
              <span style={{ color: '#EA4335' }}>e</span>
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
          <a href="#pedagogia" className="transition-colors hover:text-primary">
            Cómo funciona
          </a>
          <a href="#beneficios" className="transition-colors hover:text-primary">
            Beneficios
          </a>
          <a href="#precios" className="transition-colors hover:text-primary">
            Precios
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <StartCta
            className={cn(
              buttonVariants(),
              'gap-2 whitespace-nowrap rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 sm:min-w-[160px] sm:px-6',
            )}
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            20 tareas gratis
          </StartCta>
        </div>
      </div>
    </header>
  )
}
