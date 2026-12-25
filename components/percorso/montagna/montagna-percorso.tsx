'use client'

import { useEffect, useRef, useState } from 'react'

import type { ScenaMontagna } from '@/components/percorso/montagna/scena-montagna'
import { cn } from '@/lib/utils'

/*
 * The 3D climb behind the greeting (1.98.0). three.js arrives after the first paint, when the
 * browser is free: until then, and for good without WebGL or with «Risparmio dati», a still
 * picture of the same mountain. Only decoration (aria-hidden): the timeline says everything in words.
 */

function webglDisponibile(): boolean {
  try {
    const c = document.createElement('canvas')
    const contesto = c.getContext('webgl2')
    contesto?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(contesto)
  } catch {
    return false
  }
}

export function MontagnaPercorso({ posizione, lanciato }: { posizione: number; lanciato: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scena = useRef<ScenaMontagna | null>(null)
  const stato = useRef({ posizione, lanciato })
  const [pronta, setPronta] = useState(false)

  useEffect(() => {
    stato.current = { posizione, lanciato }
    scena.current?.aggiorna(stato.current)
  }, [posizione, lanciato])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const rete = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (rete?.saveData || !webglDisponibile()) return
    let annullato = false
    const avvia = () => {
      import('@/components/percorso/montagna/scena-montagna')
        .then(({ avviaMontagna }) => {
          if (annullato) return
          scena.current = avviaMontagna(el, {
            iniziale: stato.current,
            fermo: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            onPronta: () => setPronta(true),
          })
        })
        .catch(() => {
          // no 3D: the still drawing stays, the path works the same
        })
    }
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
    const attesa = w.requestIdleCallback ? w.requestIdleCallback(avvia, { timeout: 900 }) : window.setTimeout(avvia, 200)
    return () => {
      annullato = true
      if (!w.requestIdleCallback) window.clearTimeout(attesa)
      scena.current?.ferma()
      scena.current = null
    }
  }, [])

  return (
    <div aria-hidden="true" className="absolute inset-0" data-testid="montagna" data-pronta={pronta || undefined}>
      {/* the same mountain, still (33 kB, drawn by scena-montagna itself): what is there until the 3D is ready */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a small local file under the canvas, nothing to optimise */}
      <img
        src="/brand/salita.webp"
        alt=""
        className={cn(
          'absolute inset-0 size-full object-cover object-right-bottom transition-opacity duration-700 motion-reduce:transition-none',
          pronta && 'opacity-0',
        )}
      />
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
