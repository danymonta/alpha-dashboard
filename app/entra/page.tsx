import type { Metadata } from 'next'

import { AccessoCliente } from '@/components/percorso/accesso-cliente'
import { CorniceAccesso } from '@/components/percorso/cornice-accesso'
import { TESTI_ENTRA as T } from '@/lib/percorso/testi'

export const metadata: Metadata = {
  title: T.titolo,
  robots: { index: false, follow: false },
}

/**
 * The return of a client already registered (release B1a): the email, then an 8 digit
 * code, as the team's AccessoCodice but with no link in the email. The proxy sends who is
 * already in to /percorso. Italian only. No link to the team's /login (Dany, 30/11/2026: two
 * separate doors, one link for the team and one for the clients).
 */
export default async function EntraPage({ searchParams }: { searchParams: Promise<{ da?: string | string[] }> }) {
  const { da } = await searchParams
  return (
    <CorniceAccesso titolo={T.titolo} sotto={T.sotto}>
      <AccessoCliente modo="entra" da={typeof da === 'string' ? da : undefined} />
    </CorniceAccesso>
  )
}
