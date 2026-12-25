'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import type { PersonaTeam } from '@/lib/percorso/letture'
import { TESTI_PERCORSO as T } from '@/lib/percorso/testi'
import { cn } from '@/lib/utils'

function iniziali(nome: string) {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * The people who follow the client (release B1a): name, photo and role from
 * percorso_cliente().team, never an email. The photo is Google's or the app's own (the
 * area's policy allows both); without it, the initials.
 */
export function TeamCliente({ team }: { team: readonly PersonaTeam[] }) {
  if (team.length === 0) return null
  return (
    <ul aria-label={T.ilTuoTeam} className={cn('grid gap-2.5', team.length > 1 && 'grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] sm:gap-3')} data-testid="team-cliente">
      {team.map((p) => (
        <li key={p.incarico} className={cn('carta-app flex items-center gap-3 p-3', team.length > 1 && 'flex-col gap-2 px-2 text-center')}>
          <Avatar className="size-14 ring-2 ring-primary-light/60 ring-offset-2 ring-offset-background">
            {p.fotoUrl ? <AvatarImage src={p.fotoUrl} alt="" referrerPolicy="no-referrer" /> : null}
            <AvatarFallback className="text-sm font-semibold">{iniziali(p.nome)}</AvatarFallback>
          </Avatar>
          <div className="w-full min-w-0">
            <p className="text-sm leading-tight font-medium break-words">{p.nome}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{p.ruolo || T.ruoli[p.incarico]}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
