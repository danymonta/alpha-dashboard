'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useSyncExternalStore, type ComponentProps } from 'react'

import { naviga, segnaDestinazione, soloPercorso, usePercorsoMostrato } from '@/components/shell/destinazione'
import { unisci, useIntento } from '@/components/shell/intento'

type Props = Omit<ComponentProps<typeof Link>, 'prefetch'>
type OpzioniPrefetch = NonNullable<Parameters<ReturnType<typeof useRouter>['prefetch']>[1]>

/** The navigation fade (components/shell/transizione-pagina.tsx) runs only for these. */
const TIPI_NAVIGAZIONE = ['nav']

const DITO = '(pointer: coarse)'

/**
 * The fade is for the mouse. Under a finger it costs what it should give (1.99.0): the browser
 * photographs the page before changing it, and on a slow phone the new one came 100-200 ms
 * later. There the page simply changes.
 */
export function useTipiNavigazione(): string[] | undefined {
  const dito = useSyncExternalStore(
    (cambia) => {
      const m = window.matchMedia(DITO)
      m.addEventListener('change', cambia)
      return () => m.removeEventListener('change', cambia)
    },
    () => window.matchMedia(DITO).matches,
    () => false,
  )
  return dito ? undefined : TIPI_NAVIGAZIONE
}

// The whole page, not just its skeleton. Next types `kind` with an enum it does
// not export (PrefetchKind, router-reducer-types.d.ts): FULL is the string 'full'.
const PAGINA_INTERA = { kind: 'full' } as unknown as OpzioniPrefetch

/**
 * Prefetch is a production feature (Next skips it in dev for links in view): the
 * same here, so the dev server and the e2e tests keep today's behaviour.
 */
export const PREFETCH_ATTIVO = process.env.NODE_ENV === 'production'

/**
 * A link of the navigation (sidebar, bottom bar, "Altro", the tabs of an area).
 * Without intent it prefetches as Next does by default (the skeleton of a link in
 * view); with intent (useIntento) the whole page, so the click finds it ready and
 * no skeleton shows (spec 1.33.0 A2: about 370 ms before, under 100 ms after).
 * Never a fixed `prefetch={true}`: Next repeats it for every link in view after
 * each save.
 *
 * At the tap the menu shows where one is going (usePercorsoMostrato), and the link
 * itself carries `data-in-arrivo` until its page is there (the tabs style it).
 */
export function LinkNav({
  transitionTypes,
  onPointerEnter,
  onPointerDown,
  onPointerLeave,
  onFocus,
  onBlur,
  onTouchStart,
  onClick,
  ...props
}: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const tipi = useTipiNavigazione()
  const mostrato = usePercorsoMostrato()
  const inArrivo = typeof props.href === 'string' && mostrato !== pathname && mostrato === soloPercorso(props.href)
  const gestori = useIntento(() => {
    if (PREFETCH_ATTIVO && typeof props.href === 'string') router.prefetch(props.href, PAGINA_INTERA)
  })
  return (
    <Link
      {...props}
      data-in-arrivo={inArrivo || undefined}
      onClick={(e) => {
        onClick?.(e)
        if (typeof props.href === 'string' && naviga(e)) segnaDestinazione(props.href, pathname)
      }}
      transitionTypes={transitionTypes ?? tipi}
      onPointerEnter={unisci(onPointerEnter, gestori.onPointerEnter)}
      onPointerDown={unisci(onPointerDown, gestori.onPointerDown)}
      onPointerLeave={unisci(onPointerLeave, gestori.onPointerLeave)}
      onFocus={unisci(onFocus, gestori.onFocus)}
      onBlur={unisci(onBlur, gestori.onBlur)}
      onTouchStart={unisci(onTouchStart, gestori.onTouchStart)}
    />
  )
}
