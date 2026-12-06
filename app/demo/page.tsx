import type { Metadata } from 'next'
import { BrandFonts } from '@/components/brand-fonts'
import { GuidedDemo } from '@/components/web/guided-demo'

export const metadata: Metadata = {
  title: 'PpGrillo · Ejemplo guiado (4.º a 6.º)',
  description: 'Prueba en un minuto cómo PpGrillo guía un problema de primaria paso a paso, sin gastar tareas gratis.',
  robots: { index: false, follow: true },
}

export default function DemoPage() {
  return (
    <BrandFonts>
      <main className="min-h-svh bg-background">
        <GuidedDemo />
      </main>
    </BrandFonts>
  )
}
