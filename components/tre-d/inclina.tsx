'use client'

import { useRef, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * A card that leans towards the mouse (1.102.0): only transform, only with a mouse and without
 * «Riduci movimento» (the class .inclina in globals.css); on a phone it is a plain box.
 */
export function Inclina({ className, children }: { className?: string; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={el}
      className={cn('inclina', className)}
      onPointerMove={(e) => {
        const q = el.current
        if (!q || e.pointerType !== 'mouse') return
        const r = q.getBoundingClientRect()
        q.style.setProperty('--incl-x', String(((e.clientX - r.left) / r.width - 0.5) * 2))
        q.style.setProperty('--incl-y', String(((e.clientY - r.top) / r.height - 0.5) * 2))
      }}
      onPointerLeave={() => {
        el.current?.style.removeProperty('--incl-x')
        el.current?.style.removeProperty('--incl-y')
      }}
    >
      {children}
    </div>
  )
}
