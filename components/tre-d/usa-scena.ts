'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'

import { webglDisponibile } from '@/lib/brand/webgl'

/**
 * A 3D scene over its still picture (1.102.0): three.js arrives after the first paint, when the
 * browser is free and the scene is near the screen. Without WebGL, with «Risparmio dati» or if it does not arrive, the picture stays
 * and nothing is missing: the scenes are decoration, the page says everything in words.
 */
export function useScena3D(
  canvas: RefObject<HTMLCanvasElement | null>,
  carica: () => Promise<(el: HTMLCanvasElement, o: { fermo: boolean; onPronta: () => void }) => { ferma: () => void }>,
  attesaMassima = 900,
): boolean {
  const [pronta, setPronta] = useState(false)
  const caricaScena = useRef(carica)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const rete = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (rete?.saveData || !webglDisponibile()) return
    let annullato = false
    let scena: { ferma: () => void } | null = null
    const avvia = () => {
      if (annullato) return
      caricaScena
        .current()
        .then((avviaScena) => {
          if (annullato) return
          scena = avviaScena(el, {
            fermo: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            onPronta: () => setPronta(true),
          })
        })
        .catch(() => {
          // no 3D: the picture stays
        })
    }
    const w = window as Window & {
      requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number
      cancelIdleCallback?: (n: number) => void
    }
    let attesa: number | null = null
    // only when it is on the screen, or about to be: a scene at the bottom of a page costs nothing until then
    const vicina = new IntersectionObserver(
      (voci) => {
        if (attesa !== null || !voci.some((v) => v.isIntersecting)) return
        vicina.disconnect()
        attesa = w.requestIdleCallback ? w.requestIdleCallback(avvia, { timeout: attesaMassima }) : window.setTimeout(avvia, 200)
      },
      { rootMargin: '160px' },
    )
    vicina.observe(el)
    return () => {
      annullato = true
      vicina.disconnect()
      if (attesa !== null) {
        if (w.cancelIdleCallback) w.cancelIdleCallback(attesa)
        else window.clearTimeout(attesa)
      }
      scena?.ferma()
    }
  }, [canvas, attesaMassima])

  return pronta
}
