import { ArrowRight, CalendarCheck, CalendarX2, MessagesSquare, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { AggiungiReport } from '@/app/(app)/setting/aggiungi-report'
import { ModificaReport } from '@/app/(app)/setting/modifica-report'
import { quando } from '@/app/(app)/settings/instagram/quando'
import {
  CAMPI_PROPOSTA,
  COLONNE_PROPOSTA,
  PROPOSTE_MAX,
  haNumeri,
  numeriDi,
  type NumeriProposta,
  type PropostaInstagram,
} from '@/app/(app)/today/proposta-instagram'
import { AggiornaCalendario } from '@/components/calendario/aggiorna-calendario'
import { CopiaRiepilogo } from '@/components/calendario/copia-riepilogo'
import { LegendaSezione } from '@/components/metriche/legenda-sezione'
import { EtichettaConNota } from '@/components/metriche/nota'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { SelettorePeriodo } from '@/components/pagina/selettore-periodo'
import { DeltaKpi } from '@/components/panoramica/tile-kpi'
import { ProposteInstagram } from '@/components/setter/proposte-instagram'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { requireRuolo } from '@/lib/auth/session'
import { oggiRoma } from '@/lib/date'
import { formato } from '@/lib/format'
import { etichettaGiornoBreveIn } from '@/lib/i18n/date'
import { getLingua } from '@/lib/i18n/server'
import { CONTATTI, traduciErroreCalendario } from '@/lib/i18n/testi/contatti'
import type { VoceLegenda } from '@/lib/metriche/legenda'
import { legende } from '@/lib/metriche/legenda-en'
import { leggiPeriodo } from '@/lib/periodo'
import { leggiContatti } from '@/lib/setting/contatti'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

/** The section's title: where the focus goes once the last day is decided. */
const ID_DA_APPROVARE = 'titolo-da-approvare'

type PropostaDelSetter = PropostaInstagram & { setter_id: string; setter: { nome: string } | null }

/**
 * The setters' days proposed from the Instagram DMs and still to decide
 * (Dany, 08/10/2026: "Anche tu, con una scheda e la notifica"), with each
 * setter's own numbers of that day where he wrote some (by proposal), for the
 * section on top of the page. A failed read is an error, never "nothing to
 * decide" or "no numbers" (a confirmation would then replace his numbers
 * unseen).
 */
async function daApprovare(supabase: Awaited<ReturnType<typeof createClient>>): Promise<{
  proposte: PropostaInstagram[]
  suoi: Record<string, NumeriProposta>
  totale: number
  errore: boolean
}> {
  const vuoto = { proposte: [], suoi: {}, totale: 0 }
  const { data, count, error } = await supabase
    .from('report_proposte_instagram')
    .select(`${COLONNE_PROPOSTA}, setter_id, setter:profiles!report_proposte_instagram_setter_id_fkey(nome)`, {
      count: 'exact',
    })
    .eq('stato', 'da_confermare')
    .order('data', { ascending: false })
    .order('setter_id')
    .limit(PROPOSTE_MAX)
    .overrideTypes<PropostaDelSetter[], { merge: false }>()
  if (error) return { ...vuoto, errore: true }

  // the most recent day first; on the same day, the setters by name
  const proposte: PropostaInstagram[] = (data ?? [])
    .map(({ setter, ...p }) => ({ ...p, setter_nome: setter?.nome ?? 'Setter' }))
    .sort((a, b) => b.data.localeCompare(a.data) || a.setter_nome.localeCompare(b.setter_nome, 'it'))
  if (proposte.length === 0) return { ...vuoto, totale: count ?? 0, errore: false }

  const righe = data ?? []
  const { data: report, error: erroreReport } = await supabase
    .from('setter_daily_reports')
    .select(['setter_id', 'data', ...CAMPI_PROPOSTA].join(', '))
    .in('setter_id', [...new Set(righe.map((p) => p.setter_id))])
    .in('data', [...new Set(righe.map((p) => p.data))])
    .overrideTypes<(NumeriProposta & { setter_id: string; data: string })[], { merge: false }>()
  if (erroreReport) return { ...vuoto, errore: true }

  const suoi: Record<string, NumeriProposta> = {}
  for (const p of righe) {
    const suo = (report ?? []).find((r) => r.setter_id === p.setter_id && r.data === p.data)
    if (haNumeri(suo)) suoi[p.id] = numeriDi(suo)
  }
  return { proposte, suoi, totale: count ?? proposte.length, errore: false }
}

/** One step of the way from the DM to the sale: its count, the change, and how many pass from the step before. */
async function Passo({
  id,
  voce,
  valore,
  delta,
  confronto,
  passaggio,
  oro = false,
  className,
  children,
}: {
  id: string
  voce: VoceLegenda
  valore: string
  delta: number | null | undefined
  confronto: string
  passaggio?: string
  oro?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <li className={cn('flex min-w-0 flex-col rounded-xl bg-card p-4', oro && 'ring-1 ring-gold/30', className)} data-testid={`passo-${id}`}>
      <p className="text-sm text-muted-foreground">
        <EtichettaConNota voce={voce} />
      </p>
      <p className={cn('num mt-1 text-3xl font-semibold tracking-tight md:text-4xl', oro && 'glow-oro text-gold')}>{valore}</p>
      <DeltaKpi delta={delta ?? null} confronto={confronto} className="mt-1" />
      {children ? <p className="num mt-2 text-xs text-muted-foreground">{children}</p> : null}
      {passaggio ? (
        <p className="num mt-auto flex items-center gap-1.5 pt-3 text-sm font-medium">
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {passaggio}
        </p>
      ) : null}
    </li>
  )
}

/**
 * Setter (27/12/2026, Dany: «tieni semplice la parte di tracciamento DM in modo che sia chiaro e semplice
 * tracciare i kpi principali»): one page. The days of Instagram to approve, five numbers from the DM to the
 * closed call with what passes from one to the next, and the days, each with its correction. Every number
 * comes from setting_contatti() (SQL): the booked calls are the ones of the calendar from the day it covers.
 */
export default async function SettingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireRuolo(['admin'])
  const oggi = oggiRoma()
  const parametri = await searchParams
  const lingua = await getLingua()
  const t = CONTATTI[lingua]
  const { formatNumero, formatPercentuale, formatRapporto, formatData } = formato(lingua)
  const { setting: S, closer: C } = legende(lingua)
  const periodo = leggiPeriodo(parametri, oggi, lingua)
  const supabase = await createClient()

  const [numeri, report, persone, approvare] = await Promise.all([
    supabase.rpc('setting_contatti', { p_da: periodo.da, p_a: periodo.a }),
    // the reports of the period: the correction of a day starts from its own row
    supabase
      .from('setter_daily_reports')
      .select('id, data, dm_outbound, dm_inbound, follow_up, conversazioni, call_proposte, discovery_prenotate, discovery_svolte, call_qualificate, strategy_prenotate, contenuto_pubblicato, note, lead_in_target, qualita_conversazioni, cosa_frenava, domande_contenuti, setter:profiles!setter_daily_reports_setter_id_fkey(nome)')
      .gte('data', periodo.da)
      .lte('data', periodo.a),
    // who can have a day of setting: the setters, and the admin who does it too
    supabase.from('profiles').select('id, nome, ruolo').eq('attivo', true).in('ruolo', ['setter', 'admin']).order('nome'),
    // the setters' days from Instagram still to decide: the admin decides them too (08/10/2026)
    daApprovare(supabase),
  ])
  if (numeri.error || !numeri.data || report.error || persone.error) throw new Error(t.errore)

  const { valori: v, delta, giorni, calendario: cal } = leggiContatti(numeri.data)
  const giorniAttivi = giorni.filter(
    (g) => g.dm_totali + g.conversazioni + g.call_proposte + g.prenotate + g.svolte + g.chiuse > 0,
  )
  const correzioni = (giorno: string) =>
    report.data
      .filter((r) => r.data === giorno)
      .map(({ setter, ...r }) => <ModificaReport key={r.id} data={r.data} setter={setter?.nome ?? 'Setter'} report={r} />)

  const riepilogo = t.riepilogo({
    periodo: periodo.etichetta,
    dm: formatNumero(v.dm_totali),
    out: formatNumero(v.dm_outbound),
    inb: formatNumero(v.dm_inbound),
    fup: formatNumero(v.follow_up),
    conv: formatNumero(v.conversazioni),
    proposte: formatNumero(v.call_proposte),
    prenotate: formatNumero(v.prenotate),
    target: formatNumero(v.in_target),
    quota: formatPercentuale(v.quota_in_target),
    svolte: formatNumero(v.svolte),
    chiuse: formatNumero(v.chiuse),
    dmPerCall: formatRapporto(v.dm_per_prenotata),
  })
  const confronto = periodo.confronto

  return (
    <div className="space-y-6">
      <IntestazionePagina
        titolo={t.titolo}
        descrizione={t.descrizione}
        azione={
          <AggiungiReport
            oggi={oggi}
            persone={[...persone.data].sort((a, b) => Number(a.ruolo !== 'setter') - Number(b.ruolo !== 'setter'))}
          />
        }
      />

      {/* the setters' days from Instagram still to decide, any period: nothing when there is none */}
      <ProposteInstagram
        per="admin"
        proposte={approvare.proposte}
        suoi={approvare.suoi}
        oggi={oggi}
        altre={approvare.totale > approvare.proposte.length}
        errore={approvare.errore}
        idTitoloPagina={ID_DA_APPROVARE}
        totale={approvare.totale}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SelettorePeriodo periodo={periodo} oggi={oggi} percorso="/setting" />
        <CopiaRiepilogo testo={riepilogo} />
      </div>

      <section aria-labelledby="titolo-passi" className="space-y-3">
        <h2 id="titolo-passi" className="sr-only">
          {t.sezioneFunnel}
        </h2>
        <ol className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="contatti-numeri">
          <Passo
            id="dm"
            className="col-span-2 lg:col-span-1"
            voce={S.dm_totali}
            valore={formatNumero(v.dm_totali)}
            delta={delta.dm_totali}
            confronto={confronto}
          >
            {t.dettaglioDm(formatNumero(v.dm_outbound), formatNumero(v.dm_inbound), formatNumero(v.follow_up))}
          </Passo>
          <Passo
            id="conversazioni"
            voce={S.conversazioni}
            valore={formatNumero(v.conversazioni)}
            delta={delta.conversazioni}
            confronto={confronto}
            passaggio={v.tasso_conversazione === null ? undefined : t.passaConversazioni(formatPercentuale(v.tasso_conversazione))}
          />
          <Passo
            id="prenotate"
            oro
            voce={{ etichetta: t.prenotate, spiegazione: t.prenotateNota }}
            valore={formatNumero(v.prenotate)}
            delta={delta.prenotate}
            confronto={confronto}
            passaggio={v.dm_per_prenotata === null ? undefined : t.passaPrenotate(formatRapporto(v.dm_per_prenotata))}
          >
            {[t.inTargetBreve(v.in_target), t.cancellate(v.cancellate)].join(' · ')}
          </Passo>
          <Passo
            id="svolte"
            voce={C.call}
            valore={formatNumero(v.svolte)}
            delta={delta.svolte}
            confronto={confronto}
            passaggio={v.show_rate === null ? undefined : t.passaSvolte(formatPercentuale(v.show_rate))}
          >
            {t.noShow(v.no_show)}
          </Passo>
          <Passo
            id="chiuse"
            voce={C.chiuse}
            valore={formatNumero(v.chiuse)}
            delta={delta.chiuse}
            confronto={confronto}
            passaggio={v.close_rate === null ? undefined : t.passaChiuse(formatPercentuale(v.close_rate))}
          />
        </ol>
      </section>

      <section aria-labelledby="titolo-giorni" className="space-y-3">
        <h2 id="titolo-giorni" className="text-base font-semibold">
          {t.sezioneGiorni}
        </h2>
        {giorniAttivi.length === 0 ? (
          <StatoVuoto Icona={MessagesSquare} titolo={t.nessunGiorno} descrizione={t.nessunGiornoDescrizione} />
        ) : (
          <>
            <ul className="space-y-2 md:hidden" data-testid="giorni-telefono">
              {giorniAttivi.map((g) => (
                <li key={g.giorno} className="flex items-center gap-2 rounded-xl bg-card py-2 pr-1.5 pl-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{etichettaGiornoBreveIn(g.giorno, oggi, lingua)}</p>
                    <p className="num mt-0.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{formatNumero(g.dm_totali)} DM</span> · {formatNumero(g.conversazioni)}{' '}
                      {t.convMinuscolo}
                      {g.prenotate > 0 ? ` · ${t.nPrenotate(g.prenotate)}` : ''}
                      {g.svolte > 0 ? ` · ${t.nSvolte(g.svolte)}` : ''}
                      {g.chiuse > 0 ? ` · ${t.nChiuse(g.chiuse)}` : ''}
                    </p>
                  </div>
                  {correzioni(g.giorno)}
                </li>
              ))}
            </ul>
            <div className="relative hidden overflow-x-auto rounded-xl bg-card md:block" data-testid="contatti-giorni">
              <table className="w-full text-sm">
                <caption className="sr-only">{t.sezioneGiorni}</caption>
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="sticky left-0 bg-card px-3 py-2.5 text-left font-medium">
                      {t.giorno}
                    </th>
                    {[t.dmOut, t.dmIn, t.followUp, t.dmTotali, t.conversazioni, t.pren, t.svolteBreve, t.chiuseBreve].map((c, i) => (
                      <th key={c} scope="col" className={cn('px-3 py-2.5 text-right font-medium', i === 3 && 'bg-muted/60 text-foreground')}>
                        {c}
                      </th>
                    ))}
                    <th scope="col" className="w-12 px-1 py-2.5">
                      <span className="sr-only">{t.correggi}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {giorniAttivi.map((g) => (
                    <tr key={g.giorno}>
                      <th scope="row" className="sticky left-0 bg-card px-3 py-1 text-left font-normal whitespace-nowrap">
                        {etichettaGiornoBreveIn(g.giorno, oggi, lingua)}
                      </th>
                      {[g.dm_outbound, g.dm_inbound, g.follow_up, g.dm_totali, g.conversazioni, g.prenotate, g.svolte, g.chiuse].map((n, i) => (
                        <td
                          key={i}
                          className={cn('num px-3 py-1 text-right', i === 3 ? 'bg-muted/60 font-semibold' : n === 0 && 'text-muted-foreground')}
                        >
                          {formatNumero(n)}
                        </td>
                      ))}
                      <td className="px-1 py-0.5 text-right whitespace-nowrap">{correzioni(g.giorno)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-semibold">
                    <th scope="row" className="sticky left-0 bg-card px-3 py-2.5 text-left">
                      {t.totale}
                    </th>
                    {[v.dm_outbound, v.dm_inbound, v.follow_up, v.dm_totali, v.conversazioni, v.prenotate, v.svolte, v.chiuse].map((n, i) => (
                      <td key={i} className={cn('num px-3 py-2.5 text-right', i === 3 && 'bg-muted/60')}>
                        {formatNumero(n)}
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>

      {/* where the booked calls come from: the calendar, or the setter's reports */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground" data-testid="stato-calendario">
        <div className="min-w-0 flex-1 basis-72">
          {!cal?.collegato ? (
            <p className="flex items-start gap-2">
              <CalendarX2 className="mt-0.5 size-4 shrink-0 text-status-warning" aria-hidden="true" />
              <span>
                {t.calendarioNonCollegato}{' '}
                <Link href="/settings/chiavi#calendario" className="underline underline-offset-4 hover:text-foreground">
                  {t.collegaQui}
                </Link>
              </span>
            </p>
          ) : cal.ultimo_esito === 'fallito' ? (
            <p role="alert" className="flex items-start gap-2 text-status-critical">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {t.calendarioErrore}: {traduciErroreCalendario(cal.ultimo_errore ?? '', lingua)}
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2">
              <CalendarCheck className="mt-0.5 size-4 shrink-0 text-status-ok" aria-hidden="true" />
              <span>
                {cal.ultimo_sync_il ? t.calendarioLetto(quando(cal.ultimo_sync_il, oggi, lingua), cal.eventi_letti ?? 0) : t.calendarioMai}
                {cal.dal && cal.dal > periodo.da ? ` ${t.dalCalendario(formatData(cal.dal))}` : ''}
              </span>
            </p>
          )}
        </div>
        <AggiornaCalendario collegato={cal?.collegato === true} />
      </div>

      <LegendaSezione
        voci={[
          S.dm_outbound,
          S.dm_inbound,
          S.follow_up,
          S.dm_totali,
          S.conversazioni,
          { etichetta: t.prenotate, spiegazione: t.prenotateNota },
          { etichetta: t.inTarget, spiegazione: t.inTargetNota },
          C.call,
          C.chiuse,
          C.show_rate,
          C.close_rate,
        ]}
      />
    </div>
  )
}
