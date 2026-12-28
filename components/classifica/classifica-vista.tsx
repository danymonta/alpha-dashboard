import { ChevronDown, Dumbbell, Flame, NotebookPen } from 'lucide-react'
import type { CSSProperties } from 'react'

import { MedagliaSvg } from '@/components/classifica/medaglia'
import { Podio3D } from '@/components/classifica/podio-3d'
import type { TestiClassifica } from '@/lib/i18n/testi/classifica'
import { medagliaDi, podioClassifica, type Medaglia, type RigaClassifica } from '@/lib/percorso/campo-base'
import { cn } from '@/lib/utils'

/*
 * The leaderboard as the students see it (1.101.0): the podium with its 3D stage, then one row per
 * student with his streak and how much of his own programme he did. The same drawing in the client's
 * Community tab and in the admin's page, each with its own texts.
 */

type Props = {
  righe: RigaClassifica[]
  t: TestiClassifica
  formatNumero: (n: number) => string
}

/** The streak of complete weeks: the flame lights up from the second in a row, no flame without a streak. */
function Serie({ n, t, className }: { n: number; t: TestiClassifica; className?: string }) {
  if (n === 0) return null
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
        n >= 2 ? 'serie-accesa' : 'bg-muted text-muted-foreground',
        className,
      )}
    >
      <Flame className="size-3.5" aria-hidden="true" />
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">{t.serie(n)}</span>
    </span>
  )
}

function Tu({ t }: { t: TestiClassifica }) {
  return <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{t.tu}</span>
}

/** What he did out of what his programme asked. */
function Conteggi({ r, t, className }: { r: RigaClassifica; t: TestiClassifica; className?: string }) {
  return (
    <span className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums', className)}>
      <span className="inline-flex items-center gap-1">
        <Dumbbell className="size-3.5" aria-hidden="true" />
        <span aria-hidden="true">{`${r.allenamenti}/${r.previsti}`}</span>
        <span className="sr-only">{t.allenamenti(r.allenamenti, r.previsti)}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <NotebookPen className="size-3.5" aria-hidden="true" />
        <span aria-hidden="true">{`${r.tracciamenti}/${r.giorni}`}</span>
        <span className="sr-only">{t.giornalieri(r.tracciamenti, r.giorni)}</span>
      </span>
    </span>
  )
}

const ritardo = (i: number) => ({ '--ritardo-campo': `${Math.min(i, 12) * 35}ms` }) as CSSProperties

export function ClassificaVista({ righe, t, formatNumero }: Props) {
  const { podio, resto, classico } = podioClassifica(righe)
  // drawn 2-1-3 when the podium is exactly first, second and third; the order of the list stays 1-2-3
  const ordine = (posizione: number) => (!classico ? '' : posizione === 1 ? 'order-2' : posizione === 2 ? 'order-1' : 'order-3')

  return (
    <div className="space-y-4">
      {podio.length > 0 ? (
        <div className="palco-podio overflow-hidden rounded-[1.375rem] px-2 pb-4 sm:px-4">
          <div className="mx-auto max-w-2xl">
            {classico ? <Podio3D /> : null}
            <ol
              className={cn('grid items-start', podio.length === 1 ? 'grid-cols-1' : podio.length === 2 ? 'grid-cols-2' : 'grid-cols-3', !classico && 'gap-y-4 pt-4')}
              aria-label={t.podio}
              data-testid="classifica-podio"
            >
              {podio.map((r) => {
                const medaglia = medagliaDi(r.posizione) as Medaglia
                const primo = r.posizione === 1
                return (
                  <li
                    key={`${r.posizione}-${r.nome}`}
                    className={cn('flex min-w-0 flex-col items-center gap-1.5 px-1 pt-2 text-center', ordine(r.posizione), r.mia && 'riga-mia rounded-2xl pb-2')}
                    aria-current={r.mia ? 'true' : undefined}
                    data-medaglia={medaglia}
                  >
                    <span className="sr-only">{t.medaglia(r.posizione, medaglia)}</span>
                    {classico ? null : <MedagliaSvg medaglia={medaglia} posizione={r.posizione} grande={primo} />}
                    <span className="w-full truncate text-sm font-semibold">{r.nome}</span>
                    {r.mia ? <Tu t={t} /> : null}
                    <span className={cn('font-heading leading-none font-bold tabular-nums', primo ? 'text-[1.75rem]' : 'text-xl')}>
                      {formatNumero(r.punti)}
                      <span className="ml-1 text-xs font-medium text-muted-foreground">{t.punti}</span>
                    </span>
                    <Serie n={r.serie} t={t} />
                    <Conteggi r={r} t={t} className="justify-center text-muted-foreground" />
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      ) : null}

      {resto.length > 0 ? (
        <ol className="space-y-2" aria-label={t.resto} data-testid="classifica-resto">
          {resto.map((r, i) => (
            <li
              key={`${r.posizione}-${r.nome}`}
              className={cn('riga-classifica campo-entra flex items-center gap-3 rounded-2xl px-3 py-2.5', r.mia && 'riga-mia')}
              style={ritardo(i)}
              aria-current={r.mia ? 'true' : undefined}
            >
              <span className="w-6 shrink-0 text-center font-heading text-base font-bold text-muted-foreground tabular-nums">
                <span aria-hidden="true">{r.posizione}</span>
                <span className="sr-only">{t.posizione(r.posizione)}</span>
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="flex items-center gap-2">
                  <span className="truncate font-medium">{r.nome}</span>
                  {r.mia ? <Tu t={t} /> : null}
                  <Serie n={r.serie} t={t} />
                </p>
                {/* how much of his own programme: the same bar for who has two workouts and who has four */}
                <span aria-hidden="true" className="barra-costanza block h-1.5 overflow-hidden rounded-full">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${r.previsti > 0 ? Math.round((r.allenamenti / r.previsti) * 100) : 0}%`, ...ritardo(i) }}
                  />
                </span>
                <Conteggi r={r} t={t} className="text-muted-foreground" />
              </div>
              <span className="shrink-0 text-right font-heading text-lg leading-none font-bold tabular-nums">
                {formatNumero(r.punti)}
                <span className="mt-1 block text-[0.6875rem] font-medium text-muted-foreground">{t.punti}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      <details className="group rounded-2xl border border-border/60 px-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          {t.regoleTitolo}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <ul className="space-y-2 pb-4 text-sm text-muted-foreground">
          {t.regole.map((r) => (
            <li key={r.titolo}>
              <span className="font-medium text-foreground">{r.titolo}</span> {r.testo}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
