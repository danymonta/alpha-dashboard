'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useSyncExternalStore, type MouseEvent } from 'react'

/**
 * Where the person is going (1.99.0, Dany: "il quanto più fluida possibile"). The page a tap
 * opens takes a moment to arrive, and until then the menu kept the old item lit: on a slow
 * phone nothing answered the finger for a third of a second. Here the item lights up at the
 * tap, before the router starts, and the pathname takes over when the page is there.
 *
 * One value for the whole shell, outside React's transition on purpose: a state set inside
 * the navigation would wait with it.
 */
type Partenza = { verso: string; da: string } | null

let partenza: Partenza = null
let timer: ReturnType<typeof setTimeout> | undefined
const ascoltatori = new Set<() => void>()

/** A navigation that never lands (no network, a refused page) gives the light back. */
export const ATTESA_MASSIMA_MS = 10_000

function imposta(nuova: Partenza) {
  if (partenza?.verso === nuova?.verso && partenza?.da === nuova?.da) return
  partenza = nuova
  clearTimeout(timer)
  if (nuova) timer = setTimeout(() => imposta(null), ATTESA_MASSIMA_MS)
  for (const a of ascoltatori) a()
}

/** The path alone: the menu compares pathnames, never the query. */
export function soloPercorso(href: string): string {
  return href.split(/[?#]/)[0] || '/'
}

/** A click that opens another tab or window goes nowhere here. */
export function naviga(e: Pick<MouseEvent, 'defaultPrevented' | 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>) {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
}

export function segnaDestinazione(href: string, da: string) {
  const verso = soloPercorso(href)
  imposta(verso === da ? null : { verso, da })
}

function iscrivi(a: () => void) {
  ascoltatori.add(a)
  return () => {
    ascoltatori.delete(a)
  }
}

/**
 * The pathname the navigation shows as current: the one just tapped while its page is on the
 * way, then the real one. A destination counts only from the page it was tapped on: once the
 * pathname moves (there, or anywhere else) it is over.
 */
export function usePercorsoMostrato(): string {
  const pathname = usePathname()
  const p = useSyncExternalStore(
    iscrivi,
    () => partenza,
    () => null,
  )
  useEffect(() => {
    if (partenza && partenza.da !== pathname) imposta(null)
  }, [pathname])
  return p && p.da === pathname ? p.verso : pathname
}
