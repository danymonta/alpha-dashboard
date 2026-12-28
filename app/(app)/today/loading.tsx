import { Skeleton } from '@/components/ui/skeleton'
import { getLingua } from '@/lib/i18n/server'
import { OGGI } from '@/lib/i18n/testi/oggi'

// Same shape as the form: Messaggi (3 counters), Conversazioni (1 counter and,
// under it, the closed "Com'è andata la giornata"), Call (2 counters), then the
// content switch. A counter row is the stepper plus its hint.
const GRUPPI = [
  { righe: 3, altezza: 'h-20' },
  { righe: 1, altezza: 'h-20', commento: true },
  { righe: 2, altezza: 'h-20' },
  { righe: 1, altezza: 'h-14' },
]

export default async function Loading() {
  const t = OGGI[await getLingua()]
  return (
    <div className="max-w-xl space-y-5" aria-busy="true">
      <div className="flex flex-col items-center gap-2 py-1">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-20" />
      </div>
      <Skeleton className="h-5 w-56" />
      {GRUPPI.map(({ righe, altezza, commento }, i) => (
        <div key={i} className="space-y-1">
          <Skeleton className="h-3 w-20" />
          <div className="space-y-px overflow-hidden rounded-xl">
            {Array.from({ length: righe }).map((_, j) => (
              <Skeleton key={j} className={`${altezza} rounded-none`} />
            ))}
          </div>
          {commento ? <Skeleton className="mt-5 h-11 rounded-xl" /> : null}
        </div>
      ))}
      <span className="sr-only">{t.caricamento}</span>
    </div>
  )
}
