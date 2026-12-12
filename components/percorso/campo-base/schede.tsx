'use client'

import { useId } from 'react'
import {
  CalendarCheck,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  Dumbbell,
  ExternalLink,
  MessageCircle,
  NotebookPen,
  PlayCircle,
  ScrollText,
  Trophy,
  Users,
} from 'lucide-react'

import { ListaBlocchi } from '@/components/percorso/blocchi'
import { BarraModulo, CopertinaModulo } from '@/components/percorso/campo-base/aula'
import { VaiA } from '@/components/percorso/campo-base/navigazione'
import { MarkdownCliente } from '@/components/percorso/markdown-cliente'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { etichettaGiorno, formatOra, nomeGiorno, oggiRoma } from '@/lib/date'
import { formatData, formatMese, formatNumero } from '@/lib/format'
import type { BloccoPercorso } from '@/lib/percorso/blocchi'
import {
  chiusoPerche,
  medagliaDi,
  podioClassifica,
  prossimaLezione,
  type CampoBase,
  type CheckupCliente,
  type ClassificaCliente,
  type Medaglia,
  type RigaClassifica,
} from '@/lib/percorso/campo-base'
import { TESTI_CAMPO as T } from '@/lib/percorso/testi-campo'
import { cn } from '@/lib/utils'

function iniziali(nome: string) {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

function conNome(t: string | null, nome: string): string | null {
  return t ? t.replaceAll('[Nome]', nome) : t
}

function Scheda({ className, children, testId }: { className?: string; children: React.ReactNode; testId?: string }) {
  return (
    <section className={cn('vetro campo-entra space-y-3 rounded-2xl p-5', className)} data-testid={testId}>
      {children}
    </section>
  )
}

function TitoloScheda({ children }: { children: React.ReactNode }) {
  return <h3 className="font-heading text-lg leading-snug font-semibold tracking-tight text-rosso-testo">{children}</h3>
}

/** The Home: welcome, assistance, the recurring tasks, the coach, the next call, the Aula to pick up. */
export function SchedaHome({ campo }: { campo: CampoBase }) {
  const nome = campo.nome
  const voci = campo.home.filter((b) => b.tipo === 'voce')
  const benvenuto = campo.home.find((b) => b.tipo === 'testo')
  const assistenza = campo.home.find((b) => b.tipo === 'avviso')
  const altri = campo.home.filter((b) => b !== benvenuto && b !== assistenza && b.tipo !== 'voce')
  const daRiprendere = campo.aula.find((m) => chiusoPerche(m) === null && m.completate < m.totali)
  const lezione = daRiprendere ? prossimaLezione(daRiprendere) : null

  return (
    <div className="space-y-4" data-testid="scheda-home">
      <div className="grid gap-4 lg:grid-cols-3">
        {benvenuto ? (
          <Scheda testId="home-benvenuto">
            {benvenuto.titolo ? <TitoloScheda>{conNome(benvenuto.titolo, nome)}</TitoloScheda> : null}
            {benvenuto.corpo ? <MarkdownCliente testo={benvenuto.corpo} nome={nome} /> : null}
          </Scheda>
        ) : null}
        {assistenza ? (
          <Scheda testId="home-assistenza">
            <TitoloScheda>
              <span className="inline-flex items-center gap-2">
                <MessageCircle className="size-5" aria-hidden="true" />
                {conNome(assistenza.titolo, nome)}
              </span>
            </TitoloScheda>
            {assistenza.corpo ? <MarkdownCliente testo={assistenza.corpo} nome={nome} /> : null}
          </Scheda>
        ) : null}
        {voci.length > 0 ? (
          <Scheda testId="home-compiti">
            <TitoloScheda>{T.compitiRicorrenti}</TitoloScheda>
            <ul className="space-y-2.5">
              {voci.map((v) => (
                <li key={v.id} className="flex gap-2.5">
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium">{conNome(v.titolo, nome)}</p>
                    {v.corpo ? <MarkdownCliente testo={v.corpo} nome={nome} className="text-sm text-muted-foreground" /> : null}
                  </div>
                </li>
              ))}
            </ul>
          </Scheda>
        ) : null}
      </div>

      <div className={cn('grid gap-4', campo.coach && daRiprendere && 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]')}>
        {campo.coach ? (
          <Scheda testId="home-coach">
            <h3 className="font-heading text-lg font-semibold tracking-tight">{T.coachRiferimento}</h3>
            <div className="flex items-center gap-4">
              <Avatar className="size-14 ring-2 ring-primary/40 sm:size-16">
                {campo.coach.fotoUrl ? <AvatarImage src={campo.coach.fotoUrl} alt="" referrerPolicy="no-referrer" /> : null}
                <AvatarFallback className="text-lg font-semibold">{iniziali(campo.coach.nome)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-heading text-lg font-semibold break-words">{campo.coach.nome}</p>
                <p className="text-sm text-muted-foreground">{campo.coach.ruolo}</p>
              </div>
            </div>
          </Scheda>
        ) : null}
        {/* «La prossima call» non c'è più (1.96.0, Dany: le call si vedono su Coach Plus) */}
        {daRiprendere ? (
          <Scheda testId="home-aula">
            <div className="space-y-2">
              <p className="text-sm font-medium">{T.continuaAula}</p>
              <VaiA
                a={{ scheda: 'aula', modulo: daRiprendere.id, lezione: lezione?.id ?? null }}
                className="flex min-h-11 items-center gap-3 rounded-xl bg-muted/40 p-3 text-left hover:bg-accent"
              >
                <PlayCircle className="size-5 shrink-0 text-rosso-testo" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">{daRiprendere.titolo}</span>
                  {lezione ? <span className="block text-sm text-muted-foreground">{T.continuaLezione(lezione.titolo)}</span> : null}
                </span>
              </VaiA>
              <BarraModulo modulo={daRiprendere} />
            </div>
          </Scheda>
        ) : null}
      </div>

      {altri.length > 0 ? (
        <Scheda>
          <ListaBlocchi blocchi={altri} nome={nome} modo="rileggi" />
        </Scheda>
      ) : null}
    </div>
  )
}

/** One check-up as the client reads it: the day, the topic, the recap, the tasks, Fathom. */
export function CardCheckup({ checkup, children }: { checkup: CheckupCliente; children?: React.ReactNode }) {
  return (
    <article className="vetro campo-entra space-y-4 rounded-2xl p-5" data-testid="checkup" data-checkup={checkup.id}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {nomeGiorno(checkup.giorno)} {formatData(checkup.giorno)}
          </p>
          <h3 className="font-heading text-lg leading-snug font-semibold tracking-tight break-words">
            {checkup.argomento ?? T.argomentoMancante}
          </h3>
        </div>
        {checkup.fathomUrl ? (
          <a
            href={checkup.fathomUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-accent"
            data-testid="checkup-fathom"
          >
            <PlayCircle className="size-4" aria-hidden="true" />
            {T.rivediFathom}
            <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </a>
        ) : null}
      </div>
      {checkup.resoconto ? <MarkdownCliente testo={checkup.resoconto} /> : null}
      {checkup.compiti.length > 0 ? (
        <div className="space-y-2 rounded-xl bg-muted/40 p-4">
          <p className="text-sm font-semibold">{T.compitiProssima}</p>
          <ul className="space-y-1.5">
            {checkup.compiti.map((c, i) => (
              <li key={i} className="flex gap-2 text-[0.95rem]">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-rosso-testo" aria-hidden="true" />
                <span className="min-w-0 break-words">{c}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {children}
    </article>
  )
}

export function SchedaCall({ campo }: { campo: CampoBase }) {
  if (campo.checkup.length === 0) {
    return (
      <p className="vetro flex items-start gap-3 rounded-2xl p-6 text-muted-foreground" data-testid="call-vuote">
        <CalendarDays className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        {T.callVuote}
      </p>
    )
  }
  return (
    <div className="space-y-4" data-testid="scheda-call">
      {campo.checkup.map((k) => (
        <CardCheckup key={k.id} checkup={k} />
      ))}
    </div>
  )
}

export function SchedaRegole({ campo }: { campo: CampoBase }) {
  const tutte: BloccoPercorso[] = [...campo.regolePercorso, ...campo.regole]
  if (tutte.length === 0) {
    return <p className="vetro rounded-2xl p-6 text-muted-foreground">{T.regoleVuote}</p>
  }
  return (
    <div className="space-y-4" data-testid="scheda-regole">
      {campo.regolePercorso.length > 0 ? (
        <Scheda>
          <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <ScrollText className="size-5 text-muted-foreground" aria-hidden="true" />
            {T.regoleAccettate}
          </h3>
          <ListaBlocchi blocchi={campo.regolePercorso} nome={campo.nome} modo="rileggi" />
        </Scheda>
      ) : null}
      {campo.regole.length > 0 ? (
        <Scheda>
          <ListaBlocchi blocchi={campo.regole} nome={campo.nome} modo="rileggi" />
        </Scheda>
      ) : null}
    </div>
  )
}

function quandoAggiornata(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${etichettaGiorno(oggiRoma(d)).toLowerCase()} alle ${formatOra(d)}`
}

const NOME_MEDAGLIA: Record<Medaglia, string> = { oro: 'oro', argento: 'argento', bronzo: 'bronzo' }

/** A medal with its ribbon (1.96.0): the disc in the medal's colours, the position written on it. */
function MedagliaSvg({ medaglia, posizione, grande }: { medaglia: Medaglia; posizione: number; grande?: boolean }) {
  const id = useId()
  const dim = grande ? 64 : 52
  return (
    <svg width={dim} height={dim} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 drop-shadow-sm">
      <defs>
        <radialGradient id={`${id}-disco`} cx="38%" cy="34%" r="70%">
          <stop offset="0%" style={{ stopColor: `var(--medaglia-${medaglia}-chiaro)` }} />
          <stop offset="100%" style={{ stopColor: `var(--medaglia-${medaglia}-scuro)` }} />
        </radialGradient>
      </defs>
      <polygon points="18,2 30,2 36,24 26,28" fill="var(--alpha-bordeaux)" />
      <polygon points="46,2 34,2 28,24 38,28" fill="var(--alpha-bordeaux-light)" />
      <circle cx="32" cy="40" r="20" fill={`url(#${id}-disco)`} />
      <circle cx="32" cy="40" r="15.5" fill="none" stroke={`var(--medaglia-${medaglia}-chiaro)`} strokeOpacity="0.8" strokeWidth="1.5" />
      <text
        x="32"
        y="46.5"
        textAnchor="middle"
        fontSize="18"
        fontWeight="700"
        fill="var(--medaglia-testo)"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {posizione}
      </text>
    </svg>
  )
}

/** The four counts of a podium card, as icons with numbers (the words are for screen readers). */
function ConteggiPodio({ r }: { r: RigaClassifica }) {
  const voci = [
    { Icona: Dumbbell, n: r.allenamenti },
    { Icona: NotebookPen, n: r.tracciamenti },
    { Icona: ClipboardList, n: r.questionari },
    { Icona: CalendarCheck, n: r.settimaneComplete },
  ]
  return (
    <>
      <span className="sr-only">
        {T.classificaDettaglio({
          allenamenti: r.allenamenti,
          tracciamenti: r.tracciamenti,
          questionari: r.questionari,
          settimane: r.settimaneComplete,
        })}
      </span>
      <span className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums" aria-hidden="true">
        {voci.map(({ Icona, n }, i) => (
          <span key={i} className="flex items-center gap-1">
            <Icona className="size-3.5" />
            {n}
          </span>
        ))}
      </span>
    </>
  )
}

/** The students' leaderboard of the month (1.94.0; podium with medals 1.96.0). */
function Classifica({ classifica }: { classifica: ClassificaCliente | null }) {
  if (!classifica) {
    return (
      <Scheda testId="classifica">
        <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
          <Trophy className="size-5 text-muted-foreground" aria-hidden="true" />
          {T.classificaTitolo(formatMese(`${oggiRoma().slice(0, 7)}-01`))}
        </h3>
        <p className="text-sm text-muted-foreground">{T.classificaVuota}</p>
      </Scheda>
    )
  }
  const mese = formatMese(`${classifica.mese}-01`)
  const { podio, resto, classico } = podioClassifica(classifica.righe)
  // drawn 2-1-3 when the podium is exactly first, second and third; the order of the list stays 1-2-3
  const ordine = (posizione: number) => (!classico ? '' : posizione === 1 ? 'order-2' : posizione === 2 ? 'order-1' : 'order-3')
  return (
    <Scheda testId="classifica">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
          <Trophy className="size-5 text-[var(--medaglia-oro-scuro)]" aria-hidden="true" />
          {T.classificaTitolo(mese)}
        </h3>
        {classifica.aggiornatoIl ? (
          <p className="text-sm text-muted-foreground">{T.classificaAggiornata(quandoAggiornata(classifica.aggiornatoIl))}</p>
        ) : null}
      </div>
      {podio.length > 0 ? (
        <ol
          className={cn('grid gap-2', podio.length === 1 ? 'grid-cols-1' : podio.length === 2 ? 'grid-cols-2' : 'grid-cols-3', classico && 'items-end')}
          aria-label={T.classificaPodio}
          data-testid="classifica-podio"
        >
          {podio.map((r) => {
            const medaglia = medagliaDi(r.posizione) as Medaglia
            const primo = r.posizione === 1
            return (
              <li
                key={`${r.posizione}-${r.nome}`}
                className={cn(
                  `podio-${medaglia} flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 pb-3 text-center`,
                  ordine(r.posizione),
                  classico && primo ? 'pt-5' : 'pt-3',
                  r.mia && 'ring-2 ring-primary',
                )}
                aria-current={r.mia ? 'true' : undefined}
                data-medaglia={medaglia}
              >
                <span className="sr-only">{T.classificaMedaglia(r.posizione, NOME_MEDAGLIA[medaglia])}</span>
                <MedagliaSvg medaglia={medaglia} posizione={r.posizione} grande={primo} />
                <span className="w-full truncate text-sm font-semibold">{r.nome}</span>
                {r.mia ? (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{T.classificaTu}</span>
                ) : null}
                <span className={cn('font-heading font-bold tabular-nums', primo ? 'text-xl' : 'text-lg')}>
                  {formatNumero(r.punti)}
                  <span className="ml-1 text-xs font-medium text-muted-foreground">{T.classificaPuntiBreve}</span>
                </span>
                <ConteggiPodio r={r} />
              </li>
            )
          })}
        </ol>
      ) : null}
      {resto.length > 0 ? (
        <ol className="divide-y divide-border/60" aria-label={T.classificaResto} data-testid="classifica-resto">
          {resto.map((r) => (
            <li
              key={`${r.posizione}-${r.nome}`}
              className={cn('flex items-start gap-3 py-3', r.mia && '-mx-3 rounded-xl border border-primary/40 bg-primary/10 px-3')}
              aria-current={r.mia ? 'true' : undefined}
            >
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground tabular-nums"
                aria-label={T.classificaPosizione(r.posizione)}
              >
                {r.posizione}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 font-medium">
                  <span className="truncate">{r.nome}</span>
                  {r.mia ? (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{T.classificaTu}</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {T.classificaDettaglio({
                    allenamenti: r.allenamenti,
                    tracciamenti: r.tracciamenti,
                    questionari: r.questionari,
                    settimane: r.settimaneComplete,
                  })}
                </p>
              </div>
              <span className="shrink-0 text-right text-sm font-semibold tabular-nums">{T.classificaPunti(formatNumero(r.punti))}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="text-xs text-muted-foreground">{T.classificaRegole}</p>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        <span className="flex items-center gap-1"><Dumbbell className="size-3.5" />{T.classificaLegenda.allenamenti}</span>
        <span className="flex items-center gap-1"><NotebookPen className="size-3.5" />{T.classificaLegenda.giornalieri}</span>
        <span className="flex items-center gap-1"><ClipboardList className="size-3.5" />{T.classificaLegenda.questionari}</span>
        <span className="flex items-center gap-1"><CalendarCheck className="size-3.5" />{T.classificaLegenda.settimane}</span>
      </p>
    </Scheda>
  )
}

export function SchedaCommunity({ campo }: { campo: CampoBase }) {
  return (
    <div className="space-y-4" data-testid="scheda-community">
      <Classifica classifica={campo.classifica} />
      {campo.community.length > 0 ? (
        <Scheda>
          <ListaBlocchi blocchi={campo.community} nome={campo.nome} modo="rileggi" />
        </Scheda>
      ) : null}
      <Scheda>
        <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
          <Users className="size-5 text-muted-foreground" aria-hidden="true" />
          Telegram
        </h3>
        {campo.linkCommunity || campo.gruppoPrivatoUrl ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {campo.linkCommunity ? (
              <a
                href={campo.linkCommunity}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-light"
              >
                {T.entraCommunity}
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            ) : null}
            {campo.gruppoPrivatoUrl ? (
              <a
                href={campo.gruppoPrivatoUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-accent"
              >
                {T.gruppoPrivato}
                <ExternalLink className="size-4 text-muted-foreground" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{T.communityVuota}</p>
        )}
      </Scheda>
    </div>
  )
}

export { CopertinaModulo }
