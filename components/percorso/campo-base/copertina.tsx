'use client'

import { useRef } from 'react'

import { useScena3D } from '@/components/tre-d/usa-scena'
import { TESTI_CAMPO as T } from '@/lib/percorso/testi-campo'
import { cn } from '@/lib/utils'

/**
 * The cover «La tua dashboard» (1.83.0), a brand moment: since 1.102.0 with the gymnastic rings in
 * 3D that swing under a finger, over their still picture.
 */
export function Copertina({ nome }: { nome: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pronta = useScena3D(canvas, () =>
    import('@/components/percorso/campo-base/scena-anelli').then((m) => (el, o) => m.avviaAnelli(el, o)),
  )
  return (
    <div
      className="palco-anelli campo-entra relative isolate h-44 overflow-hidden rounded-[1.75rem] sm:h-56"
      data-testid="copertina-campo"
      data-pronta={pronta || undefined}
    >
      <div aria-hidden="true" className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local file under the canvas */}
        <img
          src="/brand/3d/anelli.webp"
          alt=""
          className={cn(
            'absolute inset-y-0 right-0 h-full w-auto max-w-none transition-opacity duration-500 motion-reduce:transition-none',
            pronta && 'opacity-0',
          )}
        />
        <canvas
          ref={canvas}
          className={cn(
            'absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-500 active:cursor-grabbing motion-reduce:transition-none',
            pronta ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>
      {/* the words never catch the finger that pushes the rings */}
      <div className="pointer-events-none relative flex h-full flex-col justify-end p-5 sm:p-8">
        {nome ? <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-[var(--brand-fire-core)]/80 uppercase">{nome}</p> : null}
        <p className="font-heading leading-[0.95] font-black tracking-tight uppercase">
          <span className="block text-2xl text-[var(--montagna-oro)] sm:text-4xl">{T.copertinaSopra}</span>
          <span className="block text-[2rem] text-[var(--brand-fire-core)] sm:text-6xl">{T.copertinaSotto}</span>
        </p>
      </div>
    </div>
  )
}
