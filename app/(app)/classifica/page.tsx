import { Trophy } from 'lucide-react'
import type { Metadata } from 'next'

import { ClassificaVista } from '@/components/classifica/classifica-vista'
import { LinkBottone } from '@/components/link-bottone'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { SelettoreMese } from '@/components/pagina/selettore-mese'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { requireRuolo } from '@/lib/auth/session'
import { conPosizioni } from '@/lib/classifica/team'
import { formatOra, oggiRoma, parseMese, primoDelMeseISO } from '@/lib/date'
import { formato } from '@/lib/format'
import { getLingua } from '@/lib/i18n/server'
import { CLASSIFICA } from '@/lib/i18n/testi/classifica'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Classifica allievi' }

function primo(valore: string | string[] | undefined): string | undefined {
  return Array.isArray(valore) ? valore[0] : valore
}

/**
 * Classifica allievi (1.97.0, Dany 22/12/2026: "ma alla fine la classifica allievi? dove la vedo?"): the admin
 * reads the leaderboard the students see in their Community tab, month by month, with the same podium and rows.
 * classifica_mensile under RLS (admin only); streaks and points come from classifica_aggiorna, here only the order.
 */
export default async function ClassificaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireRuolo(['admin'])
  const lingua = await getLingua()
  const t = CLASSIFICA[lingua]
  const { formatData, formatMese, formatNumero } = formato(lingua)

  const parametri = await searchParams
  const meseCorrente = primoDelMeseISO(oggiRoma())
  const richiesto = parseMese(primo(parametri.mese))
  const mese = richiesto !== null && richiesto <= meseCorrente ? richiesto : meseCorrente

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('classifica_mensile')
    .select('nome_visualizzato, allenamenti, previsti, tracciamenti, giorni, settimane_complete, settimane, serie, punti, aggiornato_il')
    .eq('mese', mese)
    .order('punti', { ascending: false })
  if (error) throw new Error(t.errore)

  const righe = conPosizioni(data ?? [])
  const aggiornataIl = (data ?? []).reduce<string | null>(
    (max, r) => (r.aggiornato_il && (!max || r.aggiornato_il > max) ? r.aggiornato_il : max),
    null,
  )

  const selettore = <SelettoreMese mese={mese} meseCorrente={meseCorrente} percorso="/classifica" />

  if (righe.length === 0) {
    return (
      <div>
        <IntestazionePagina titolo={t.titolo} descrizione={t.descrizione} azione={selettore} />
        <StatoVuoto
          Icona={Trophy}
          titolo={t.vuotoTitolo(formatMese(mese))}
          descrizione={t.vuotoDescrizione}
          azione={
            mese !== meseCorrente ? (
              <LinkBottone href="/classifica" variant="outline">
                {t.vuotoAzione}
              </LinkBottone>
            ) : undefined
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <IntestazionePagina titolo={t.titolo} descrizione={t.descrizione} azione={selettore} />

      <section className="space-y-4 rounded-xl bg-card p-4 md:p-5" aria-labelledby="classifica-mese" data-testid="classifica-admin">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="classifica-mese" className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <Trophy className="size-5 text-[var(--medaglia-oro-scuro)]" aria-hidden="true" />
            {formatMese(mese)}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t.allievi(righe.length)}
            {aggiornataIl ? ` · ${t.aggiornata(formatData(aggiornataIl), formatOra(aggiornataIl))}` : ''}
          </p>
        </div>

        <ClassificaVista righe={righe} t={t.vista} formatNumero={formatNumero} />
      </section>
    </div>
  )
}
