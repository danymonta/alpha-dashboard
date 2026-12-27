'use client'

import { useState, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * The sentence under a page's title. On a phone it takes two lines at most (1.99.0): four or
 * five pushed the numbers of the page below the fold, every day, for whoever knows it by heart.
 * A tap opens it whole. The text is all there for a screen reader, and on a computer nothing
 * is cut.
 */
export function DescrizionePagina({ children }: { children: ReactNode }) {
  const [aperta, setAperta] = useState(false)
  return (
    <p
      className={cn('order-3 w-full text-sm text-muted-foreground', !aperta && 'max-md:line-clamp-2')}
      onClick={(e) => {
        // a link inside keeps its own tap
        if (!(e.target as HTMLElement).closest('a, button')) setAperta((a) => !a)
      }}
    >
      {children}
    </p>
  )
}
