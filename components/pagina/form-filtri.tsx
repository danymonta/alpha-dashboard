'use client'

import { LoaderCircle, Search } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useTransition, type ComponentProps, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** How long the typing rests before the list follows it. */
export const ATTESA_RICERCA_MS = 300

/** The address of a filter form: what is filled in, never an empty parameter. */
export function indirizzoFiltri(percorso: string, dati: Iterable<[string, FormDataEntryValue]>): string {
  const cerca = new URLSearchParams()
  for (const [chiave, valore] of dati) {
    if (typeof valore === 'string' && valore.trim()) cerca.append(chiave, valore.trim())
  }
  const testo = cerca.toString()
  return testo ? `${percorso}?${testo}` : percorso
}

/**
 * The filters of a list, in the address (a reload, a shared link and Back keep them), that apply
 * by themselves (1.99.0): a choice in a select at once, a search while one types. No button to
 * press and no page loaded from scratch: these were plain GET forms, a white page and the whole
 * app again at every search. Before the page's script has loaded it is still a GET form.
 */
export function FormFiltri({
  percorso,
  children,
  className,
  ...resto
}: { percorso: string; children: ReactNode; className?: string } & Pick<ComponentProps<'form'>, 'role' | 'aria-label'>) {
  const router = useRouter()
  const [inCorso, avvia] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Back, or a filter taken off elsewhere: the selects say what the address says
  const parametri = useSearchParams()
  const modulo = useRef<HTMLFormElement>(null)
  useEffect(() => {
    for (const s of modulo.current?.querySelectorAll('select') ?? []) s.value = parametri.get(s.name) ?? ''
  }, [parametri])

  function vai(form: HTMLFormElement, comeNuova: boolean) {
    clearTimeout(timer.current)
    const indirizzo = indirizzoFiltri(percorso, new FormData(form).entries())
    // Enter right after the list has already followed the typing: nothing new to ask
    if (indirizzo === window.location.pathname + window.location.search) return
    // a choice is a step Back undoes; every letter of a search is not
    avvia(() => (comeNuova ? router.push(indirizzo, { scroll: false }) : router.replace(indirizzo, { scroll: false })))
  }

  function cambia(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget
    if (e.target instanceof HTMLSelectElement) return vai(form, true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => vai(form, false), ATTESA_RICERCA_MS)
  }

  return (
    <form
      {...resto}
      ref={modulo}
      action={percorso}
      method="get"
      aria-busy={inCorso || undefined}
      className={cn('group/filtri', className)}
      onChange={cambia}
      onSubmit={(e) => {
        e.preventDefault()
        vai(e.currentTarget, false)
      }}
    >
      {children}
    </form>
  )
}

/**
 * The search field of a FormFiltri: the glass on the left, a small wheel on the right while the
 * list follows. What one is writing is never replaced; a search changed elsewhere («Togli i
 * filtri», Back) shows in the field.
 */
export function CampoRicerca({ valore, className, ...props }: { valore: string } & Omit<ComponentProps<'input'>, 'defaultValue' | 'value' | 'type'>) {
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const c = campo.current
    if (c && c !== document.activeElement) c.value = valore
  }, [valore])
  return (
    <>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        ref={campo}
        type="search"
        name="q"
        defaultValue={valore}
        autoComplete="off"
        enterKeyHint="search"
        {...props}
        className={cn(
          'h-11 w-full rounded-pillola border border-input bg-input/30 pr-9 pl-9 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm [&::-webkit-search-cancel-button]:hidden',
          className,
        )}
      />
      <LoaderCircle
        className="pointer-events-none absolute top-1/2 right-3 hidden size-4 -translate-y-1/2 animate-spin text-muted-foreground group-aria-busy/filtri:block"
        aria-hidden="true"
      />
    </>
  )
}
