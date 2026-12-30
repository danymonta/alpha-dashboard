'use client'

import { MoreHorizontal } from 'lucide-react'
import { useId, useState, type CSSProperties } from 'react'

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useLingua } from '@/components/i18n/lingua-provider'
import { ConteggioPromemoria as Conteggio } from '@/components/shell/conteggio-esiti'
import { usePercorsoMostrato } from '@/components/shell/destinazione'
import { usePromemoria } from '@/components/shell/esiti-da-registrare'
import { LinkNav } from '@/components/shell/link-nav'
import type { AppRole } from '@/lib/auth/roles'
import { SHELL } from '@/lib/i18n/testi/shell'
import {
  etichettaVoce,
  isAttiva,
  nomeConPromemoria,
  promemoriaDellaVoce,
  promemoriaDiAltro,
  titoloGruppo,
  vociNav,
} from '@/lib/nav'

// the badge sits on the icon's top right corner, inside the 44px target
const SUL_ICONA = 'absolute top-0.5 left-1/2 ml-1 ring-2 ring-background'

/** Mobile navigation: at most four items plus "Altro". Touch targets >= 44px. */
export function BottomBar({ ruolo, onboarding = false }: { ruolo: AppRole; onboarding?: boolean }) {
  // the item just tapped lights up at once, before its page arrives (1.99.0)
  const pathname = usePercorsoMostrato()
  // the person's own calls to record and days to decide (zero where the role has none)
  const promemoria = usePromemoria()
  const [apertoAltro, setApertoAltro] = useState(false)
  const { principali, altre, gruppiAltro } = vociNav(ruolo, { onboarding })
  const idBase = useId()
  const lingua = useLingua()
  const t = SHELL[lingua]
  // on a page reached from "Altro" (e.g. Impostazioni) the bar still says where you are
  const altroAttivo = altre.some((v) => isAttiva(pathname, v))
  // items with a count inside the sheet: "Altro" carries their numbers
  const inAltro = promemoriaDiAltro(altre, promemoria)

  if (principali.length === 0) return null

  // the drop of glass stands under the item one is on, and slides to the one just tapped
  const quante = principali.length + (altre.length > 0 ? 1 : 0)
  const suPrincipale = principali.findIndex((v) => isAttiva(pathname, v))
  const quale = suPrincipale >= 0 ? suPrincipale : altroAttivo ? principali.length : -1

  return (
    <>
      <div aria-hidden="true" className="sfuma-barra md:hidden" />
      {/* the liquid glass of the client's bar (1.98.0), in the team's app too since 1.101.0: a
          floating pill over the page, with the drop that slides under the current item */}
      <nav
        aria-label={t.navigazione}
        className="vetro-lente dock-app dock-team fixed inset-x-3 z-30 rounded-[1.625rem] p-1 md:hidden"
        data-testid="barra-telefono"
      >
        <ul
          className="relative flex items-stretch"
          style={{ '--quante': quante, '--quale': Math.max(0, quale) } as CSSProperties}
        >
          {quale >= 0 ? <li aria-hidden="true" className="dock-goccia" /> : null}
          {principali.map((voce) => {
            const attiva = isAttiva(pathname, voce)
            const suoi = promemoriaDellaVoce(voce, promemoria)
            return (
              <li key={voce.href} className="relative min-w-0 flex-1">
                <LinkNav
                  href={voce.href}
                  data-tour={`nav-${voce.href}`}
                  aria-current={attiva ? 'page' : undefined}
                  aria-label={nomeConPromemoria(etichettaVoce(voce, lingua), suoi, lingua)}
                  className={`premi-app relative flex min-h-[3.375rem] flex-col items-center justify-center gap-1 rounded-[1.25rem] px-1 text-[0.625rem] leading-none tracking-tight transition-colors focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none ${
                    attiva ? 'font-semibold text-foreground' : 'text-foreground/70'
                  }`}
                >
                  <voce.Icona className={`size-[1.3125rem] ${attiva ? 'text-rosso-testo' : ''}`} aria-hidden="true" />
                  <span className="max-w-full truncate">{t.brevi[voce.etichetta] ?? etichettaVoce(voce, lingua)}</span>
                  <Conteggio promemoria={suoi} className={SUL_ICONA} />
                </LinkNav>
              </li>
            )
          })}

          {altre.length > 0 ? (
            <li className="relative min-w-0 flex-1">
              <Sheet open={apertoAltro} onOpenChange={setApertoAltro}>
                <SheetTrigger
                  render={
                    <button
                      type="button"
                      data-tour="nav-altro"
                      aria-label={nomeConPromemoria(t.altro, inAltro, lingua)}
                      className={`premi-app relative flex min-h-[3.375rem] w-full flex-col items-center justify-center gap-1 rounded-[1.25rem] px-1 text-[0.625rem] leading-none tracking-tight transition-colors focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none ${
                        altroAttivo ? 'font-semibold text-foreground' : 'text-foreground/70'
                      }`}
                    />
                  }
                >
                  <MoreHorizontal className={`size-[1.3125rem] ${altroAttivo ? 'text-rosso-testo' : ''}`} aria-hidden="true" />
                  <span>{t.altro}</span>
                  <Conteggio promemoria={inAltro} className={SUL_ICONA} />
                </SheetTrigger>
                <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-xl pb-8">
                  <SheetHeader>
                    <SheetTitle>{t.altro}</SheetTitle>
                  </SheetHeader>
                  {/* the same groups and titles as the desktop sidebar (1.38.0); two columns, so
                      the admin's fifteen items fit a phone without scrolling much */}
                  <div className="space-y-3 overflow-y-auto px-4">
                    {gruppiAltro.map(({ titolo, voci }, i) => {
                      const idTitolo = `${idBase}-gruppo-${i}`
                      return (
                        <div
                          key={titolo ?? 'in-cima'}
                          role={titolo ? 'group' : undefined}
                          aria-labelledby={titolo ? idTitolo : undefined}
                        >
                          {titolo ? (
                            <p
                              id={idTitolo}
                              className="px-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                            >
                              {titoloGruppo(titolo, lingua)}
                            </p>
                          ) : null}
                          <ul className="grid grid-cols-2 gap-x-2">
                            {voci.map((voce) => {
                              const attiva = isAttiva(pathname, voce)
                              const suoi = promemoriaDellaVoce(voce, promemoria)
                              return (
                                <li key={voce.href}>
                                  <LinkNav
                                    href={voce.href}
                                    onClick={() => setApertoAltro(false)}
                                    aria-current={attiva ? 'page' : undefined}
                                    aria-label={nomeConPromemoria(etichettaVoce(voce, lingua), suoi, lingua)}
                                    // the sheet is already --accent (surface-2): the current page takes
                                    // the sidebar's active style, so it reads the same on every viewport
                                    className={`tocco flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-sm ${
                                      attiva ? 'bg-primary text-primary-foreground' : 'hover:bg-background'
                                    }`}
                                  >
                                    <voce.Icona
                                      className={`size-4 shrink-0 ${attiva ? '' : 'text-muted-foreground'}`}
                                      aria-hidden="true"
                                    />
                                    <span className="min-w-0 leading-tight">{etichettaVoce(voce, lingua)}</span>
                                    <Conteggio promemoria={suoi} attiva={attiva} className="ml-auto" />
                                  </LinkNav>
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      )
                    })}
                  </div>
                </SheetContent>
              </Sheet>
            </li>
          ) : null}
        </ul>
      </nav>
    </>
  )
}
