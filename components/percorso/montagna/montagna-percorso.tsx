'use client'

import { useEffect, useRef } from 'react'

import type { ScenaMontagna } from '@/components/percorso/montagna/scena-montagna'
import { useScena3D } from '@/components/tre-d/usa-scena'
import { cn } from '@/lib/utils'

/*
 * The 3D climb behind the greeting (1.98.0). three.js arrives after the first paint, when the
 * browser is free: until then, and for good without WebGL or with «Risparmio dati», a still
 * picture of the same mountain. Only decoration (aria-hidden): the timeline says everything in words.
 */

/** The same mountain, still (33 kB, drawn by scena-montagna itself): what is there until the 3D is ready. */
export function FotoMontagna({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small local file, nothing to optimise
    <img
      src="/brand/salita.webp"
      alt=""
      className={cn(
        'absolute inset-0 size-full object-cover object-right-bottom transition-opacity duration-700 motion-reduce:transition-none',
        className,
      )}
    />
  )
}

export function MontagnaPercorso({ posizione, lanciato }: { posizione: number; lanciato: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scena = useRef<ScenaMontagna | null>(null)
  const stato = useRef({ posizione, lanciato })
  const pronta = useScena3D(canvas, () =>
    import('@/components/percorso/montagna/scena-montagna').then(({ avviaMontagna }) => (el, o) => {
      const viva = avviaMontagna(el, { iniziale: stato.current, ...o })
      scena.current = viva
      return {
        ferma: () => {
          viva.ferma()
          scena.current = null
        },
      }
    }),
  )

  useEffect(() => {
    stato.current = { posizione, lanciato }
    scena.current?.aggiorna(stato.current)
  }, [posizione, lanciato])

  return (
    <div aria-hidden="true" className="absolute inset-0" data-testid="montagna" data-pronta={pronta || undefined}>
      <FotoMontagna className={pronta ? 'opacity-0' : undefined} />
      <canvas
        ref={canvas}
        className={cn(
          'absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-700 active:cursor-grabbing motion-reduce:transition-none',
          pronta ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  )
}
