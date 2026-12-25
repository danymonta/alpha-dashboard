'use client'

import { LoaderCircle, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useActionState } from 'react'

import { apriInvito, type StatoApertura } from '@/app/join/actions'
import { useBackendPercorso } from '@/components/percorso/backend-percorso'
import { Button, buttonVariants } from '@/components/ui/button'
import { TESTI_JOIN as T } from '@/lib/percorso/testi'
import { cn } from '@/lib/utils'

/**
 * «Continua» on the page of an active link: a form with a server action (a preview that
 * only does GET consumes nothing). The action sets the key of the registration and goes to
 * /join/registrati; a link that meanwhile is no longer active answers its state here.
 */
export function ContinuaInvito({ segmento }: { segmento: string }) {
  const { continuaInvito } = useBackendPercorso()
  const [stato, azione, inCorso] = useActionState<StatoApertura>(async () => {
    // the admin's test of the path: nothing is opened, the test moves on in memory
    if (continuaInvito) {
      continuaInvito()
      return null
    }
    return apriInvito(segmento)
  }, null)

  const messaggio =
    stato?.stato === 'in_attesa'
      ? T.inAttesa
      : stato?.stato === 'non_attivo'
        ? T.nonAttivo
        : stato?.stato === 'scaduto'
        ? T.scaduto
        : stato?.stato === 'revocato' || stato?.stato === 'non_valido'
          ? T.nonValido
          : stato?.stato === 'errore'
            ? T.nonDisponibile
            : null

  if (stato?.stato === 'usato') {
    return (
      <div className="space-y-3">
        <p className="text-sm">{T.usato}</p>
        <Link href="/entra" data-slot="button" className={cn(buttonVariants(), 'bottone-app h-[3.25rem] w-full rounded-[1.125rem] text-base font-semibold')}>
          {T.entra}
        </Link>
      </div>
    )
  }

  return (
    <form action={azione} className="space-y-3">
      {messaggio ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-status-critical">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {messaggio}
        </p>
      ) : null}
      <Button type="submit" className="bottone-app h-[3.25rem] w-full rounded-[1.125rem] text-base font-semibold gap-2" disabled={inCorso}>
        {inCorso ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
        {stato?.stato === 'errore' ? T.riprova : T.attivo.continua}
      </Button>
    </form>
  )
}
