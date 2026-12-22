import { CalendarCheck, ClipboardList, Dumbbell, NotebookPen, Trophy } from 'lucide-react'
import type { Metadata } from 'next'

import { MedagliaSvg } from '@/components/classifica/medaglia'
import { LinkBottone } from '@/components/link-bottone'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { SelettoreMese } from '@/components/pagina/selettore-mese'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { requireRuolo } from '@/lib/auth/session'
import { conPosizioni, type RigaClassificaTeam } from '@/lib/classifica/team'
import { formatOra, oggiRoma, parseMese, primoDelMeseISO } from '@/lib/date'
import { formato } from '@/lib/format'
import { getLingua } from '@/lib/i18n/server'
import { CLASSIFICA } from '@/lib/i18n/testi/classifica'
import { medagliaDi, type Medaglia } from '@/lib/percorso/campo-base'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Classifica allievi' }

function primo(valore: string | string[] | undefined): string | undefined {
  return Array.isArray(valore) ? valore[0] : valore
}

/**
 * Classifica allievi (1.97.0, Dany 22/12/2026: "ma alla fine la classifica allievi? dove la vedo?"): the admin
 * reads the leaderboard the students see in their Community tab, month by month, with the podium and every row.
 * classifica_mensile under RLS (admin only); the points come from aggiorna_classifica, here only order and layout.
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
    .select('nome_visualizzato, allenamenti, tracciamenti, questionari, settimane_complete, punti, aggiornato_il')
    .eq('mese', mese)
    .order('punti', { ascending: false })
  if (error) throw new Error(t.errore)

  const righe = conPosizioni(data ?? [])
  const aggiornataIl = (data ?? []).reduce<string | null>(
    (max, r) => (r.aggiornato_il && (!max || r.aggiornato_il > max) ? r.aggiornato_il : max),
    null,
  )
  const podio = righe.filter((r) => medagliaDi(r.posizione) !== null)
  const classico = podio.length === 3 && podio[0].posizione === 1 && podio[1].posizione === 2 && podio[2].posizione === 3
  const ordine = (posizione: number) => (!classico ? '' : posizione === 1 ? 'order-2' : posizione === 2 ? 'order-1' : 'order-3')
  const dettaglio = (r: RigaClassificaTeam) =>
    t.dettaglio({ allenamenti: r.allenamenti, tracciamenti: r.tracciamenti, questionari: r.questionari, settimane: r.settimaneComplete })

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

        {podio.length > 0 ? (
          <ol
            className={cn(
              'mx-auto grid max-w-2xl gap-2 sm:gap-3',
              podio.length === 1 ? 'grid-cols-1' : podio.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
              classico && 'items-end',
            )}
            aria-label={t.podio}
            data-testid="classifica-admin-podio"
          >
            {podio.map((r) => {
              const medaglia = medagliaDi(r.posizione) as Medaglia
              const primoPosto = r.posizione === 1
              return (
                <li
                  key={`${r.posizione}-${r.nome}`}
                  className={cn(
                    `podio-${medaglia} flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 pb-3 text-center`,
                    ordine(r.posizione),
                    classico && primoPosto ? 'pt-5' : 'pt-3',
                  )}
                  data-medaglia={medaglia}
                >
                  <span className="sr-only">{t.medaglia(r.posizione, medaglia)}</span>
                  <MedagliaSvg medaglia={medaglia} posizione={r.posizione} grande={primoPosto} />
                  <span className="w-full truncate text-sm font-semibold">{r.nome}</span>
                  <span className={cn('font-heading font-bold tabular-nums', primoPosto ? 'text-xl' : 'text-lg')}>
                    {formatNumero(r.punti)}
                    <span className="ml-1 text-xs font-medium text-muted-foreground">{t.punti}</span>
                  </span>
                  <span className="sr-only">{dettaglio(r)}</span>
                </li>
              )
            })}
          </ol>
        ) : null}

        {/* from 768 px a table with every count; below, one line per student */}
        <div className="hidden md:block">
          <table className="w-full text-sm" aria-label={t.tabella}>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th scope="col" className="py-2 pr-3 text-right font-medium">{t.colonne.posizione}</th>
                <th scope="col" className="py-2 pr-3 text-left font-medium">{t.colonne.allievo}</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1"><Dumbbell className="size-3.5" aria-hidden="true" />{t.colonne.allenamenti}</span>
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1"><NotebookPen className="size-3.5" aria-hidden="true" />{t.colonne.giornalieri}</span>
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1"><ClipboardList className="size-3.5" aria-hidden="true" />{t.colonne.questionari}</span>
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1"><CalendarCheck className="size-3.5" aria-hidden="true" />{t.colonne.settimane}</span>
                </th>
                <th scope="col" className="py-2 text-right font-medium">{t.colonne.punti}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 tabular-nums">
              {righe.map((r) => {
                const medaglia = medagliaDi(r.posizione)
                return (
                  <tr key={`${r.posizione}-${r.nome}`}>
                    <td className="py-2.5 pr-3 text-right">
                      <span
                        className={cn(
                          'inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold',
                          medaglia ? `podio-${medaglia}` : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {r.posizione}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{r.nome}</td>
                    <td className="py-2.5 pr-3 text-right">{formatNumero(r.allenamenti)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatNumero(r.tracciamenti)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatNumero(r.questionari)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatNumero(r.settimaneComplete)}</td>
                    <td className="py-2.5 text-right font-semibold">{formatNumero(r.punti)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <ol className="divide-y divide-border/60 md:hidden" aria-label={t.tabella}>
          {righe.map((r) => {
            const medaglia = medagliaDi(r.posizione)
            return (
              <li key={`${r.posizione}-${r.nome}`} className="flex items-start gap-3 py-3">
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                    medaglia ? `podio-${medaglia}` : 'bg-muted text-muted-foreground',
                  )}
                >
                  {r.posizione}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.nome}</p>
                  <p className="text-xs text-muted-foreground">{dettaglio(r)}</p>
                </div>
                <span className="shrink-0 text-right text-sm font-semibold tabular-nums">
                  {formatNumero(r.punti)} {t.punti}
                </span>
              </li>
            )
          })}
        </ol>

        <p className="text-xs text-muted-foreground">{t.regole}</p>
      </section>
    </div>
  )
}
