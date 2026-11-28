'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

import { cookieGruppi, cookieSidebar, type StatoSidebar } from '@/lib/shell/sidebar-stato'

type Contesto = {
  ridotta: boolean
  inverti: () => void
  /** The titles of the groups folded on this device. */
  gruppiChiusi: readonly string[]
  alternaGruppo: (titolo: string) => void
}

const ContestoSidebar = createContext<Contesto>({
  ridotta: false,
  inverti: () => {},
  gruppiChiusi: [],
  alternaGruppo: () => {},
})

/** Whether the desktop sidebar is shrunk to icons, and the way to flip it. */
export function useSidebar(): Contesto {
  return useContext(ContestoSidebar)
}

/**
 * The page frame: it owns the sidebar's state (read from the cookie by the
 * server, so the first paint already has the right width) and publishes it as
 * data-sidebar, so the sidebar and the content react through CSS alone. Below
 * 768px the sidebar does not exist (bottom bar) and nothing changes.
 */
export function ContenitoreShell({
  iniziale,
  gruppiChiusiIniziali = [],
  children,
}: {
  iniziale: StatoSidebar
  gruppiChiusiIniziali?: readonly string[]
  children: ReactNode
}) {
  const [ridotta, setRidotta] = useState(iniziale === 'ridotta')
  const [gruppiChiusi, setGruppiChiusi] = useState<readonly string[]>(gruppiChiusiIniziali)

  const alternaGruppo = useCallback(
    (titolo: string) => {
      const prossimi = gruppiChiusi.includes(titolo) ? gruppiChiusi.filter((g) => g !== titolo) : [...gruppiChiusi, titolo]
      setGruppiChiusi(prossimi)
      try {
        document.cookie = cookieGruppi(prossimi)
      } catch {
        // cookies blocked: the choice holds until the page is closed
      }
    },
    [gruppiChiusi],
  )

  const inverti = useCallback(() => {
    const prossima = !ridotta
    setRidotta(prossima)
    try {
      document.cookie = cookieSidebar(prossima ? 'ridotta' : 'estesa')
    } catch {
      // cookies blocked: the choice holds until the page is closed
    }
  }, [ridotta])

  const valore = useMemo(
    () => ({ ridotta, inverti, gruppiChiusi, alternaGruppo }),
    [ridotta, inverti, gruppiChiusi, alternaGruppo],
  )

  return (
    <ContestoSidebar.Provider value={valore}>
      <div
        data-sidebar={ridotta ? 'ridotta' : 'estesa'}
        className="group/shell min-h-dvh transition-[padding] duration-150 ease-out md:pl-60 md:data-[sidebar=ridotta]:pl-16"
      >
        {children}
      </div>
    </ContestoSidebar.Provider>
  )
}
