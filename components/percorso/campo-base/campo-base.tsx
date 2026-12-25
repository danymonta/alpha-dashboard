'use client'

import { BookOpen, CalendarDays, Home, Route, ScrollText, Users, type LucideIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, type CSSProperties } from 'react'

import { GrigliaAula, ModuloAperto } from '@/components/percorso/campo-base/aula'
import { PosizioneDaIndirizzo, PosizioneLocale, VaiA, usePosizione } from '@/components/percorso/campo-base/navigazione'
import { SchedaCall, SchedaCommunity, SchedaHome, SchedaRegole } from '@/components/percorso/campo-base/schede'
import { VistaPercorso } from '@/components/percorso/vista-percorso'
import { SCHEDE_CAMPO, nomeDiBattesimo, schedaIniziale, type CampoBase, type SchedaCampo } from '@/lib/percorso/campo-base'
import type { Percorso } from '@/lib/percorso/letture'
import { TESTI_CAMPO as T } from '@/lib/percorso/testi-campo'
import { cn } from '@/lib/utils'

const ICONE: Record<SchedaCampo, LucideIcon> = {
  percorso: Route,
  home: Home,
  aula: BookOpen,
  call: CalendarDays,
  regole: ScrollText,
  community: Users,
}

/**
 * The client's home base (1.83.0, CLAUDE.md section 34): the cover «La tua dashboard» and one panel
 * with tabs, as the Notion dashboard and the Aula of Skool Dany showed. Percorso is the path of
 * the onboarding as before (VistaPercorso); Home, Aula, Le mie call, Regole and Community read
 * campo_base_cliente(). During the onboarding the client lands on Percorso, after the launch on Home.
 *
 * `anteprima`: the coach's «Come lo vede il cliente» and the admin's CMS. No tab Percorso without a
 * path, the place in the component's memory, nothing recorded.
 */
export function CampoBaseCliente({
  percorso,
  campo,
  anteprima = false,
}: {
  percorso: Percorso | null
  campo: CampoBase
  anteprima?: boolean
}) {
  const lanciato = percorso?.lanciato ?? campo.lanciato
  const schede = SCHEDE_CAMPO.filter((s) => s !== 'percorso' || percorso !== null)
  if (anteprima) {
    return (
      <PosizioneLocale iniziale={percorso ? schedaIniziale(lanciato) : 'home'}>
        <Corpo percorso={percorso} campo={campo} schede={schede} anteprima />
      </PosizioneLocale>
    )
  }
  return (
    <PosizioneDaIndirizzo lanciato={lanciato}>
      <AlRitorno />
      <Corpo percorso={percorso} campo={campo} schede={schede} anteprima={false} />
    </PosizioneDaIndirizzo>
  )
}

/** Away for a minute at least: what the team may have done meanwhile (the call confirmed, the programme). */
const ASSENZA_MS = 60_000

/**
 * Back in the app after a while (from Telegram, from the email «Tocca a te»): the page is read again
 * by itself, as an app would. Only with the network: a refresh that fails would reload the page.
 */
function AlRitorno() {
  const router = useRouter()
  useEffect(() => {
    let via = 0
    const cambia = () => {
      if (document.hidden) {
        via = Date.now()
        return
      }
      if (via > 0 && Date.now() - via >= ASSENZA_MS && navigator.onLine !== false) router.refresh()
      via = 0
    }
    document.addEventListener('visibilitychange', cambia)
    return () => document.removeEventListener('visibilitychange', cambia)
  }, [router])
  return null
}

function Corpo({
  percorso,
  campo,
  schede,
  anteprima,
}: {
  percorso: Percorso | null
  campo: CampoBase
  schede: readonly SchedaCampo[]
  anteprima: boolean
}) {
  const { posizione } = usePosizione()
  const scheda = schede.includes(posizione.scheda) ? posizione.scheda : (schede[0] ?? 'home')
  const nome = nomeDiBattesimo(campo.nome || percorso?.nome || '')
  const titolo = useRef<HTMLHeadingElement>(null)
  const primo = useRef(true)

  // a new tab: the focus on its title (never on <body>), not on the first draw
  useEffect(() => {
    if (primo.current) {
      primo.current = false
      return
    }
    titolo.current?.focus({ preventScroll: true })
  }, [scheda])

  const modulo = scheda === 'aula' && posizione.modulo ? campo.aula.find((m) => m.id === posizione.modulo) : undefined

  return (
    <div
      className={cn('campo-app space-y-5 pt-2 sm:space-y-7 sm:pt-4', !anteprima && 'max-md:pb-[calc(var(--dock-basso)+var(--dock-alto))]')}
      data-barra={anteprima ? undefined : 'fissa'}
      data-testid="campo-base"
      data-scheda={scheda}
    >
      <Barra schede={schede} scheda={scheda} fissa={!anteprima} />

      {scheda === 'home' ? <Copertina nome={nome} /> : null}

      {scheda === 'percorso' && percorso ? (
        <div className="mx-auto w-full max-w-3xl">
          <VistaPercorso percorso={percorso} />
        </div>
      ) : (
        <div className={cn('space-y-5', (scheda === 'call' || scheda === 'regole' || scheda === 'community') && 'mx-auto w-full max-w-3xl')} key={scheda}>
          {scheda !== 'percorso' && !modulo ? (
            <header className="space-y-1.5">
              <h1 ref={titolo} tabIndex={-1} className="font-heading text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
                {T.titoli[scheda]}
              </h1>
              <p className="text-muted-foreground">{T.sottotitoli[scheda]}</p>
            </header>
          ) : (
            <h1 ref={titolo} tabIndex={-1} className="sr-only">
              {T.titoli.aula}
            </h1>
          )}
          {scheda === 'home' ? <SchedaHome campo={campo} /> : null}
          {scheda === 'aula' ? (
            modulo && modulo.aperto ? (
              <ModuloAperto modulo={modulo} nome={nome} anteprima={anteprima} />
            ) : (
              <GrigliaAula aula={campo.aula} />
            )
          ) : null}
          {scheda === 'call' ? <SchedaCall campo={campo} /> : null}
          {scheda === 'regole' ? <SchedaRegole campo={campo} /> : null}
          {scheda === 'community' ? <SchedaCommunity campo={campo} /> : null}
        </div>
      )}
    </div>
  )
}

/**
 * The sections of the area (1.98.0): on a phone a bar of liquid glass floating at the bottom, as in
 * an app, all six in reach of the thumb; from 768 px a pill above the content. In a preview inside
 * the team's app it stays in its place, never over the team's own bar.
 */
function Barra({ schede, scheda, fissa }: { schede: readonly SchedaCampo[]; scheda: SchedaCampo; fissa: boolean }) {
  return (
    <nav
      aria-label={T.sezioni}
      className={cn(
        'vetro-lente dock-app relative z-30 rounded-[1.625rem] p-1',
        fissa && 'max-md:fixed max-md:m-0 max-md:inset-x-3 max-md:bottom-[var(--dock-basso)] md:mx-auto md:max-w-3xl',
      )}
      data-testid="schede-campo"
    >
      <ul
        className="relative grid"
        style={
          {
            gridTemplateColumns: `repeat(${schede.length}, minmax(0, 1fr))`,
            '--quante': schede.length,
            '--quale': schede.indexOf(scheda),
          } as CSSProperties
        }
      >
        <li aria-hidden="true" className="dock-goccia" />
        {schede.map((s) => {
          const Icona = ICONE[s]
          const attiva = s === scheda
          return (
            <li key={s} className="relative min-w-0">
              <VaiA
                a={{ scheda: s, modulo: null, lezione: null }}
                corrente={attiva}
                testId={`tab-${s}`}
                className={cn(
                  'premi-app flex min-h-[3.375rem] w-full flex-col items-center justify-center gap-1 rounded-[1.25rem] text-[0.625rem] leading-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none md:min-h-11 md:flex-row md:gap-2 md:text-sm',
                  attiva ? 'font-semibold text-foreground' : 'text-foreground/70 hover:text-foreground',
                )}
              >
                <Icona className={cn('size-[1.3125rem] shrink-0 md:size-4', attiva && 'text-rosso-testo')} aria-hidden="true" />
                {s === 'call' ? (
                  <>
                    <span className="md:hidden">{T.schedaCall}</span>
                    <span className="hidden md:inline">{T.schede.call}</span>
                  </>
                ) : (
                  <span className="max-w-full truncate max-[22.4rem]:text-[0.5625rem]">{T.schede[s]}</span>
                )}
              </VaiA>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The cover «La tua dashboard», as the Notion page: a brand moment, still (no animation near numbers). */
function Copertina({ nome }: { nome: string }) {
  return (
    <div
      className="campo-entra relative overflow-hidden rounded-[1.75rem] bg-[radial-gradient(90%_140%_at_50%_120%,var(--brand-fire-deep)_0%,var(--brand-palco)_65%)] px-6 py-8 text-center sm:py-12"
      data-testid="copertina-campo"
    >
      <div aria-hidden="true" className="campo-brace pointer-events-none absolute inset-x-0 -bottom-16 mx-auto h-40 w-3/4 rounded-full bg-[var(--brand-fire-ember)] opacity-25 blur-3xl" />
      <p className="relative font-heading leading-none font-black tracking-tight uppercase">
        <span className="block text-3xl text-[var(--montagna-oro)] sm:text-5xl">{T.copertinaSopra}</span>
        <span className="block text-4xl text-[var(--brand-fire-core)] sm:text-6xl">{T.copertinaSotto}</span>
      </p>
      {nome ? <p className="relative mt-3 text-sm font-medium tracking-wide text-[var(--brand-fire-core)]/80 uppercase">{nome}</p> : null}
    </div>
  )
}
