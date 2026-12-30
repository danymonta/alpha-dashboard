'use client'

import { useRef } from 'react'

import { MedagliaSvg } from '@/components/classifica/medaglia'
import { useScena3D } from '@/components/tre-d/usa-scena'
import type { Medaglia } from '@/lib/percorso/campo-base'
import { cn } from '@/lib/utils'

/*
 * The 3D podium over the first three names (1.101.0). three.js arrives after the first paint, when
 * the browser is free: until then, and for good without WebGL or with «Risparmio dati», the same
 * podium drawn flat. Only decoration (aria-hidden): the list under it says everything in words.
 */

const FERMO: readonly { posto: number; medaglia: Medaglia; altezza: string }[] = [
  { posto: 2, medaglia: 'argento', altezza: 'h-[30%]' },
  { posto: 1, medaglia: 'oro', altezza: 'h-[42%]' },
  { posto: 3, medaglia: 'bronzo', altezza: 'h-[21%]' },
]

export function Podio3D() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pronta = useScena3D(canvas, () => import('@/components/classifica/scena-podio').then((m) => m.avviaPodio), 700)

  return (
    <div aria-hidden="true" className="relative h-60 sm:h-72" data-testid="podio-3d" data-pronta={pronta || undefined}>
      <div
        className={cn(
          'absolute inset-0 grid grid-cols-3 items-end transition-opacity duration-300 motion-reduce:transition-none',
          pronta && 'opacity-0',
        )}
      >
        {FERMO.map((p) => (
          <div key={p.posto} className="flex h-full flex-col items-center justify-end gap-2">
            <MedagliaSvg medaglia={p.medaglia} posizione={p.posto} grande={p.posto === 1} />
            <div className={cn('plinto w-4/5 rounded-t-lg', p.altezza)} />
          </div>
        ))}
      </div>
      <canvas
        ref={canvas}
        className={cn(
          'absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-500 active:cursor-grabbing motion-reduce:transition-none',
          pronta ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  )
}
