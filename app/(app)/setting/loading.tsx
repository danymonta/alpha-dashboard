import {
  Scheletro,
  ScheletroIntestazione,
  ScheletroPeriodo,
  ScheletroRighe,
} from '@/components/stati/scheletri'
import { Skeleton } from '@/components/ui/skeleton'
import { getLingua } from '@/lib/i18n/server'
import { CONTATTI } from '@/lib/i18n/testi/contatti'

/** Setter: the header with its action, the period, the five numbers, the days. */
export default async function Loading() {
  return (
    <Scheletro etichetta={CONTATTI[await getLingua()].caricamento}>
      <ScheletroIntestazione azioni={1} />
      <ScheletroPeriodo className="-ml-3" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className={i === 0 ? 'col-span-2 h-40 rounded-xl lg:col-span-1' : 'h-40 rounded-xl'} />
        ))}
      </div>
      <ScheletroRighe quante={6} />
    </Scheletro>
  )
}
