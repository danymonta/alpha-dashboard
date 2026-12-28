'use client'

import { useEffect, useRef, useState } from 'react'

import { MedagliaSvg } from '@/components/classifica/medaglia'
import type { ScenaPodio } from '@/components/classifica/scena-podio'
import { webglDisponibile } from '@/lib/brand/webgl'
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
  const [pronta, setPronta] = useState(false)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const rete = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (rete?.saveData || !webglDisponibile()) return
    let annullato = false
    let scena: ScenaPodio | null = null
    const avvia = () => {
      import('@/components/classifica/scena-podio')
        .then(({ avviaPodio }) => {
          if (annullato) return
          scena = avviaPodio(el, {
            fermo: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            onPronta: () => setPronta(true),
          })
        })
        .catch(() => {
          // no 3D: the flat podium stays, the leaderboard reads the same
        })
    }
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
    const attesa = w.requestIdleCallback ? w.requestIdleCallback(avvia, { timeout: 700 }) : window.setTimeout(avvia, 150)
    return () => {
      annullato = true
      if (!w.requestIdleCallback) window.clearTimeout(attesa)
      scena?.ferma()
    }
  }, [])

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
