import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

import { EtichettaConNota } from '@/components/metriche/nota'
import { DeltaKpi } from '@/components/panoramica/tile-kpi'
import { formato } from '@/lib/format'
import type { Lingua } from '@/lib/i18n/lingua'
import { ANDAMENTO } from '@/lib/i18n/testi/andamento'
import type { VoceLegenda } from '@/lib/metriche/legenda'
import type { Andamento } from '@/lib/panoramica/andamento'

function Casella({ id, voce, valore, children }: { id: string; voce: VoceLegenda; valore: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-card p-4" data-testid={`andamento-${id}`}>
      <p className="text-sm text-muted-foreground">
        <EtichettaConNota voce={voce} />
      </p>
      <p className="num mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{valore}</p>
      <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">{children}</div>
    </div>
  )
}

/**
 * How the business is going over the months (27/12/2026): the average cash per month, the active
 * clients, the churn and what a client is worth, then every month in a table. The numbers come from
 * andamento_business() (SQL, CLAUDE.md section 9). `senzaSoldi` leaves out the amounts (the money eye).
 */
export function AndamentoBusiness({ a, lingua, senzaSoldi = false }: { a: Andamento; lingua: Lingua; senzaSoldi?: boolean }) {
  const t = ANDAMENTO[lingua]
  const { formatEuro, formatMese, formatNomeMese, formatNumero, formatPercentuale } = formato(lingua)
  const mese = formatNomeMese(a.mese)
  const Mese = mese.charAt(0).toUpperCase() + mese.slice(1)
  const provvisori = a.mesi.some((m) => !m.definitivo)

  return (
    <section aria-labelledby="titolo-andamento" className="space-y-3" data-testid="andamento">
      <h2 id="titolo-andamento" className="pt-2 font-heading text-lg font-semibold tracking-tight">
        {t.titolo}
      </h2>
      <div className={senzaSoldi ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-2 gap-3 lg:grid-cols-4'}>
        {senzaSoldi ? null : (
          <Casella id="media" voce={t.media} valore={formatEuro(a.media_mese, { compatto: true })}>
            <DeltaKpi delta={a.media_delta} confronto={t.confronto} />
            {a.anni.slice(0, 2).map((x) =>
              x.media === null ? null : (
                <p key={x.anno} className="num">
                  {t.anno(x.anno, formatEuro(x.media, { compatto: true }))}
                </p>
              ),
            )}
            {a.media_mesi < 12 ? <p>{t.mediaSuMesi(a.media_mesi)}</p> : null}
          </Casella>
        )}
        <Casella id="attivi" voce={t.attivi} valore={formatNumero(a.clienti_attivi)}>
          <p className="num">{t.movimento(a.nuovi_mese, a.usciti_mese, Mese)}</p>
        </Casella>
        <Casella id="churn" voce={t.churn} valore={formatPercentuale(a.churn_medio, { unDecimale: true })}>
          <p className="num">{t.churnMese(Mese, formatPercentuale(a.churn_mese, { unDecimale: true }))}</p>
        </Casella>
        {senzaSoldi ? null : (
          <Casella id="valore" voce={t.valore} valore={formatEuro(a.valore_cliente, { compatto: true })}>
            <p>{t.valoreNota}</p>
          </Casella>
        )}
      </div>
      <details className="group/mesi rounded-xl bg-card px-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          {t.meseMese}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open/mesi:rotate-180" aria-hidden="true" />
        </summary>
        <div className="overflow-x-auto pb-4">
          <table className="w-full text-sm">
            <caption className="sr-only">{t.caption}</caption>
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 text-left font-normal">{t.col.mese}</th>
                {senzaSoldi ? null : <th scope="col" className="py-2 pl-3 text-right font-normal">{t.col.cash}</th>}
                <th scope="col" className="py-2 pl-3 text-right font-normal">{t.col.nuovi}</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">{t.col.usciti}</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal max-sm:hidden">{t.col.attivi}</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">{t.col.churn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {a.mesi.map((m) => (
                <tr key={m.mese}>
                  <th scope="row" className="py-2 text-left font-normal whitespace-nowrap">
                    {formatMese(m.mese)}
                    {m.definitivo ? '' : ' *'}
                  </th>
                  {senzaSoldi ? null : (
                    <td className="num py-2 pl-3 text-right font-medium whitespace-nowrap">{formatEuro(m.cash, { compatto: true })}</td>
                  )}
                  <td className="num py-2 pl-3 text-right">{formatNumero(m.nuovi)}</td>
                  <td className="num py-2 pl-3 text-right">{formatNumero(m.usciti)}</td>
                  <td className="num py-2 pl-3 text-right max-sm:hidden">{formatNumero(m.attivi)}</td>
                  <td className="num py-2 pl-3 text-right">{formatPercentuale(m.churn, { unDecimale: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {provvisori ? <p className="mt-2 text-xs text-muted-foreground">{t.provvisorio}</p> : null}
        </div>
      </details>
    </section>
  )
}
