import { CirclePause, Users } from 'lucide-react'

import { ElencoClienti } from '@/components/cliente/elenco-clienti'
import { StatoClienteBadge, type StatoCliente } from '@/components/cliente/stato-cliente'
import { CampoRicerca, FormFiltri } from '@/components/pagina/form-filtri'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { IndicatoreLink, LinkRiga, NumeroFiltro } from '@/components/shell/link-riga'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { requireRuolo } from '@/lib/auth/session'
import {
  STATI_VISTA,
  VISTE,
  ordinaElenco,
  vistaDa,
  type RigaElenco,
  type Vista,
} from '@/lib/clienti/elenco'
import { oggiRoma } from '@/lib/date'
import { formato } from '@/lib/format'
import { configPickerRichiesta } from '@/lib/google/picker-server'
import { getLingua } from '@/lib/i18n/server'
import { CLIENTI } from '@/lib/i18n/testi/clienti'
import { ETICHETTE } from '@/lib/i18n/testi/etichette'
import { createClient } from '@/lib/supabase/server'
import { Constants } from '@/lib/supabase/database.types'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const STATI = Constants.public.Enums.client_status

type VistaTabella = Exclude<Vista, 'tutti'>

export default async function ClientiPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; stato?: string; q?: string }>
}) {
  await requireRuolo(['admin'])
  const lingua = await getLingua()
  const t = CLIENTI[lingua]
  const { formatData, formatEuro } = formato(lingua)
  const VUOTO = t.vuoto
  const ETICHETTA_VISTA = t.viste
  const { vista: vistaRichiesta, stato, q } = await searchParams
  const vista = vistaDa(vistaRichiesta, stato, q)
  const filtro = vista === 'tutti' && STATI.includes(stato as StatoCliente) ? (stato as StatoCliente) : null
  const ricerca = vista === 'tutti' ? (q ?? '').trim().slice(0, 60) : ''
  const supabase = await createClient()
  const oggi = oggiRoma()

  // the counts of the tabs and of the filters in one call, together with the rows of the tab (1.100.1):
  // asking the list once per tab filled the database when a few pages opened in a row
  const [riepilogo, dellaVista] = await Promise.all([
    supabase.rpc('clienti_conteggi'),
    vista === 'tutti' ? null : supabase.rpc('clienti_elenco', { p_stati: STATI_VISTA[vista] }),
  ])
  if (riepilogo.error) throw new Error(t.errore)
  const perStato = new Map(riepilogo.data.map((r) => [r.stato, r]))
  // a tab lists only the clients with a programme, as clienti_elenco does
  const conPercorso = (v: VistaTabella) =>
    STATI_VISTA[v].reduce((n, s) => n + (perStato.get(s)?.con_percorso ?? 0), 0)
  const conteggi: Record<Vista, number> = {
    attivi: conPercorso('attivi'),
    sospesi: conPercorso('sospesi'),
    chiusi: conPercorso('chiusi'),
    tutti: riepilogo.data.reduce((n, r) => n + r.clienti, 0),
  }

  const schede = (
    <nav aria-label={t.elencoClienti} className="flex flex-wrap gap-2">
      {VISTE.map((v) => {
        const attiva = v === vista
        return (
          <LinkRiga
            key={v}
            href={`/clients?vista=${v}`}
            aria-current={attiva ? 'page' : undefined}
            data-testid={`vista-${v}`}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm',
              attiva
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {ETICHETTA_VISTA[v]}
            <NumeroFiltro>{conteggi[v]}</NumeroFiltro>
          </LinkRiga>
        )
      })}
    </nav>
  )

  const intestazione = (
    <IntestazionePagina
      titolo={t.titolo}
      descrizione={t.descrizioneAdmin}
    />
  )

  if (vista !== 'tutti' && dellaVista) {
    const { data, error } = dellaVista
    if (error) throw new Error(t.errore)
    // the generated types make every column non-null: the nullable ones are typed by hand
    const righe = ordinaElenco(data as unknown as RigaElenco[], vista)

    // the Instagram handle is not in the list function: one more read, only for these clients
    const { data: anagrafiche, error: errAnagrafiche } = righe.length
      ? await supabase.from('clients').select('id, instagram_handle').in('id', righe.map((r) => r.client_id))
      : { data: [], error: null }
    if (errAnagrafiche) throw new Error(t.errore)
    const handle = Object.fromEntries((anagrafiche ?? []).map((c) => [c.id, c.instagram_handle]))
    // the Picker opens Google to choose a folder: only for who can save it
    const picker = righe.length ? await configPickerRichiesta() : null

    return (
      <div className="space-y-5">
        {intestazione}
        {schede}
        {righe.length === 0 ? (
          <StatoVuoto Icona={vista === 'sospesi' ? CirclePause : Users} titolo={VUOTO[vista].titolo} descrizione={VUOTO[vista].descrizione} />
        ) : (
          <ElencoClienti righe={righe} handle={handle} oggi={oggi} picker={picker} etichetta={t.clientiVista(ETICHETTA_VISTA[vista])} />
        )}
      </div>
    )
  }

  // "Tutti": the list of always, with the filter by state and the search
  let query = supabase
    .from('v_clienti')
    .select('client_id, nome, cognome, stato, instagram_handle, data_fine_ultima, incassato, da_incassare, in_ritardo, numero_vendite')
    .order('stato')
    .order('data_fine_ultima', { ascending: true, nullsFirst: false })
    .limit(300)
  if (filtro) query = query.eq('stato', filtro)
  if (ricerca) {
    const termine = ricerca.replace(/[%,()]/g, ' ')
    query = query.or(`nome.ilike.%${termine}%,cognome.ilike.%${termine}%,instagram_handle.ilike.%${termine}%`)
  }

  const { data: clienti, error } = await query
  if (error) throw new Error(t.errore)

  const chip = (valore: StatoCliente | null, etichetta: string, n: number | null) => {
    const qs = new URLSearchParams({ vista: 'tutti' })
    if (valore) qs.set('stato', valore)
    if (ricerca) qs.set('q', ricerca)
    const attivo = valore === filtro
    // one per state: prefetched only on intent, like the rows
    return (
      <LinkRiga
        key={valore ?? 'tutti'}
        href={`/clients?${qs}`}
        aria-current={attivo ? 'page' : undefined}
        className={cn(
          'inline-flex min-h-11 items-center gap-1.5 rounded-pillola border px-3 text-sm',
          attivo
            ? 'border-selezione bg-selezione text-selezione-foreground'
            : 'border-input text-muted-foreground hover:bg-accent hover:text-foreground',
        )}
      >
        {etichetta}
        <NumeroFiltro>{n ?? 0}</NumeroFiltro>
      </LinkRiga>
    )
  }

  return (
    <div className="space-y-5">
      {intestazione}
      {schede}

      <nav aria-label={t.filtraStato} className="flex flex-wrap gap-2">
        {chip(null, t.tuttiStati, conteggi.tutti)}
        {STATI.map((s) => chip(s, ETICHETTE[lingua].statoCliente[s], perStato.get(s)?.clienti ?? 0))}
      </nav>

      <FormFiltri percorso="/clients" role="search" className="relative max-w-md">
        <input type="hidden" name="vista" value="tutti" />
        {filtro ? <input type="hidden" name="stato" value={filtro} /> : null}
        <label htmlFor="cerca-cliente" className="sr-only">{t.cerca}</label>
        <CampoRicerca id="cerca-cliente" valore={ricerca} placeholder={t.cercaPlaceholder} />
      </FormFiltri>

      {clienti.length === 0 ? (
        <StatoVuoto
          Icona={Users}
          titolo={ricerca ? t.nessunoPer(ricerca) : t.nessunoStato}
          descrizione={t.nasceVendita}
        />
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {clienti.map((c) => (
              <li key={c.client_id}>
                <LinkRiga href={`/clients/${c.client_id}`} className="block rounded-xl bg-card p-3 hover:bg-accent">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        <span className="truncate">{[c.nome, c.cognome].filter(Boolean).join(' ')}</span>
                        <IndicatoreLink />
                      </p>
                      <StatoClienteBadge stato={c.stato!} className="text-xs" lingua={lingua} />
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="num text-sm font-medium">{formatEuro(c.incassato)}</p>
                      <p className="text-xs text-muted-foreground">{t.incassato}</p>
                    </div>
                  </div>
                  {c.data_fine_ultima ? (
                    <p className="mt-2 text-xs text-muted-foreground">{t.percorsoFino(formatData(c.data_fine_ultima))}</p>
                  ) : null}
                </LinkRiga>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-xl bg-card md:block">
            <table className="w-full text-sm">
              <caption className="sr-only">{t.titolo}</caption>
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th scope="col" className="px-3 py-2.5 text-left font-normal">{t.cliente}</th>
                  <th scope="col" className="px-3 py-2.5 text-left font-normal">{t.colStato}</th>
                  <th scope="col" className="px-3 py-2.5 text-left font-normal">{t.colFine}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-normal">{t.colVendite}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-normal">{t.colLtv}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-normal">{t.colDaIncassare}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clienti.map((c) => (
                  <tr key={c.client_id} className="hover:bg-accent/50">
                    <td className="px-3 py-2.5">
                      <LinkRiga href={`/clients/${c.client_id}`} className="inline-flex items-center gap-1.5 font-medium hover:underline">
                        {[c.nome, c.cognome].filter(Boolean).join(' ')}
                        <IndicatoreLink />
                      </LinkRiga>
                      {c.instagram_handle ? <p className="text-xs text-muted-foreground">{c.instagram_handle}</p> : null}
                    </td>
                    <td className="px-3 py-2.5"><StatoClienteBadge stato={c.stato!} lingua={lingua} /></td>
                    <td className="px-3 py-2.5">{formatData(c.data_fine_ultima)}</td>
                    <td className="px-3 py-2.5 text-right">{c.numero_vendite}</td>
                    <td className="px-3 py-2.5 text-right">{formatEuro(c.incassato)}</td>
                    <td className="px-3 py-2.5 text-right">{formatEuro(c.da_incassare)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
