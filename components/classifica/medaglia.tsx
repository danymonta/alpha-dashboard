import { useId } from 'react'

import type { Medaglia } from '@/lib/percorso/campo-base'

/** A medal with its ribbon (1.96.0): the disc in the medal's colours, the position written on it. */
export function MedagliaSvg({ medaglia, posizione, grande }: { medaglia: Medaglia; posizione: number; grande?: boolean }) {
  const id = useId()
  const dim = grande ? 64 : 52
  return (
    <svg width={dim} height={dim} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 drop-shadow-sm">
      <defs>
        <radialGradient id={`${id}-disco`} cx="38%" cy="34%" r="70%">
          <stop offset="0%" style={{ stopColor: `var(--medaglia-${medaglia}-chiaro)` }} />
          <stop offset="100%" style={{ stopColor: `var(--medaglia-${medaglia}-scuro)` }} />
        </radialGradient>
      </defs>
      <polygon points="18,2 30,2 36,24 26,28" fill="var(--alpha-bordeaux)" />
      <polygon points="46,2 34,2 28,24 38,28" fill="var(--alpha-bordeaux-light)" />
      <circle cx="32" cy="40" r="20" fill={`url(#${id}-disco)`} />
      <circle cx="32" cy="40" r="15.5" fill="none" stroke={`var(--medaglia-${medaglia}-chiaro)`} strokeOpacity="0.8" strokeWidth="1.5" />
      <text
        x="32"
        y="46.5"
        textAnchor="middle"
        fontSize="18"
        fontWeight="700"
        fill="var(--medaglia-testo)"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {posizione}
      </text>
    </svg>
  )
}
