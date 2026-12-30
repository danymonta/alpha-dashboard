'use client'

import { useRef } from 'react'

import { fotoOggetto, type NomeOggetto } from '@/components/tre-d/nomi'
import { useScena3D } from '@/components/tre-d/usa-scena'
import { cn } from '@/lib/utils'

/** An object as its still picture: 3D to the eye, 5-12 kB, no script. */
export function FotoOggetto({ nome, className, subito = false }: { nome: NomeOggetto; className?: string; subito?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a tiny local webp, already at its size
    <img
      src={fotoOggetto(nome)}
      alt=""
      aria-hidden="true"
      width={320}
      height={320}
      loading={subito ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      className={cn('pointer-events-none aspect-square object-contain select-none', className)}
    />
  )
}

/** The same object alive over its picture: one per page, a finger turns it and a tap spins it. */
export function Oggetto3D({ nome, className }: { nome: NomeOggetto; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pronta = useScena3D(canvas, () =>
    import('@/components/tre-d/scena-oggetto').then((m) => (el, o) => m.avviaOggetto(el, nome, o)),
  )
  return (
    <div aria-hidden="true" className={cn('relative aspect-square', className)} data-testid="oggetto-3d" data-pronta={pronta || undefined}>
      <FotoOggetto
        nome={nome}
        subito
        className={cn('absolute inset-0 size-full transition-opacity duration-500 motion-reduce:transition-none', pronta && 'opacity-0')}
      />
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
