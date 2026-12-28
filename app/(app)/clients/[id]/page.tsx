import { ChevronRight, FolderKanban, History, Plus, RefreshCw, SearchX, TriangleAlert } from 'lucide-react'
import Link from 'next/link'

import { VetroLiquido } from '@/components/vetro/vetro-liquido'
import { ChiusuraCliente, NonRinnova } from '@/app/(app)/clients/[id]/chiusura-cliente'
import { InterrompiPercorso } from '@/app/(app)/clients/[id]/interrompi-percorso'
import { ModificaCliente } from '@/app/(app)/clients/[id]/modifica-cliente'
import { Sospendi, SospensioneCliente } from '@/app/(app)/clients/[id]/sospensione-cliente'
import { PagamentiCliente, StoricoPercorsi, type Percorso } from '@/app/(app)/clients/[id]/storico-percorsi'
import { CartellaDrive } from '@/components/cliente/cartella-drive'
import { AggancioOnboarding } from '@/components/onboarding/aggancio'
import { StatoClienteBadge } from '@/components/cliente/stato-cliente'
import { LinkBottone } from '@/components/link-bottone'
import { SenzaCoach } from '@/components/pm/stato-progetto'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { requireRuolo } from '@/lib/auth/session'
import { oggiRoma } from '@/lib/date'
import { formato } from '@/lib/format'
import { configPickerRichiesta } from '@/lib/google/picker-server'
import { getLingua } from '@/lib/i18n/server'
import { CLIENTI } from '@/lib/i18n/testi/clienti'
import { ETICHETTE } from '@/lib/i18n/testi/etichette'
import { leggiAggancio } from '@/lib/onboarding/letture'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function SchedaClientePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRuolo(['admin'])
  const lingua = await getLingua()
  const t = CLIENTI[lingua]
  const { formatData, formatEuro } = formato(lingua)
  const { id } = await params
  const supabase = await createClient()
  const oggi = oggiRoma()

  // "Scegli da Drive": the Google Picker's public values, read now; none = the typed link only
  const picker = await configPickerRichiesta()
  const [{ data: cliente }, { data: valore }, vendite, importi, { data: persone }, progetto, cartella, chiusura, sospensione, onboarding] = await Promise.all([
    supabase
      .from('clients')
      .select('id, nome, cognome, email, telefono, instagram_handle, fonte, note, created_at, setter_id, closer_id, setter:profiles!clients_setter_id_fkey(nome), closer:profiles!clients_closer_id_fkey(nome)')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('v_clienti')
      .select('stato, valore_firmato, incassato, da_incassare, in_ritardo, data_fine_ultima, numero_vendite')
      .eq('client_id', id)
      .maybeSingle(),
    // every sale is a period of the path, with its instalments: the client's history
    supabase
      .from('sales')
      .select(
        'id, tipo, data_vendita, data_inizio, data_fine, created_at, valore_contratto, prodotto_personalizzato, prodotto:products(nome, durata_mesi), contratto:vendite_contratti(url), rate:payments(id, numero_rata, scadenza, importo_previsto, stato, incassato_il, importo_incassato, metodo)',
      )
      .eq('client_id', id)
      .order('numero_rata', { referencedTable: 'payments' })
      .order('created_at', { referencedTable: 'payments' }),
    // the money of each period, summed in SQL (v_vendite, security_invoker)
    supabase
      .from('v_vendite')
      .select('sale_id, incassato, da_incassare, in_ritardo, rate_incassate, rate_totali')
      .eq('client_id', id),
    supabase.from('profiles').select('id, nome, ruolo, attivo').in('ruolo', ['admin', 'setter', 'closer']).order('nome'),
    // the client's project in the Projects area: one per client (02/10/2026)
    supabase
      .from('pm_progetti')
      .select('id, nome, coach:profiles!pm_progetti_coach_id_fkey(nome)')
      .eq('client_id', id)
      .maybeSingle(),
    // the link to the client's Drive folder: its own table, the admin and the coach of his project (04-05/10/2026)
    supabase.from('clienti_cartelle').select('url').eq('client_id', id).maybeSingle(),
    // "Non rinnova" in force (04/10/2026), archived or not (05/10/2026): a later nuovo/rinnovo sale already reopened him
    supabase.from('v_clienti_chiusi').select('chiuso_il, motivo, archiviato_il').eq('client_id', id).maybeSingle(),
    // "Sospendi" (21/10/2026): the day and the reason; the database ends it when he is closed or buys again
    supabase.from('clienti_sospensioni').select('sospeso_il, motivo').eq('client_id', id).maybeSingle(),
    // the guided onboarding (1.77.0): his card if it was started; null if it cannot be read (the hook is not shown)
    leggiAggancio(supabase, id),
  ])
  if (vendite.error || importi.error || progetto.error || cartella.error || chiusura.error || sospensione.error) {
    throw new Error(t.erroreStorico)
  }

  if (!cliente || !valore) {
    return (
      <div className="max-w-3xl">
        <IntestazionePagina titolo={t.cliente} indietro={{ href: '/clients', etichetta: t.titolo }} />
        <StatoVuoto
          Icona={SearchX}
          titolo={t.nonTrovato}
          descrizione={t.nonTrovatoDescrizione}
          azione={<LinkBottone href="/clients" variant="outline">{t.tornaAi}</LinkBottone>}
        />
      </div>
    )
  }

  const nome = [cliente.nome, cliente.cognome].filter(Boolean).join(' ')

  const perVendita = new Map(importi.data.map((i) => [i.sale_id, i]))
  const percorsi: Percorso[] = vendite.data.map((v) => {
    const i = perVendita.get(v.id)
    return {
      id: v.id,
      tipo: v.tipo,
      prodotto: v.prodotto?.nome ?? v.prodotto_personalizzato ?? '–',
      durata_mesi: v.prodotto?.durata_mesi ?? null,
      data_vendita: v.data_vendita,
      data_inizio: v.data_inizio,
      data_fine: v.data_fine,
      created_at: v.created_at,
      valore_contratto: v.valore_contratto,
      // the signed contract's link (21/10/2026): this page is the admin's only
      contratto_url: v.contratto?.url ?? null,
      rate: v.rate,
      incassato: i?.incassato ?? null,
      da_incassare: i?.da_incassare ?? null,
      in_ritardo: i?.in_ritardo ?? null,
      rate_incassate: i?.rate_incassate ?? null,
      rate_totali: i?.rate_totali ?? null,
    }
  })
  // the path still running (or not started yet) that ends last: the one "Interrompi il percorso" ends
  const inCorso =
    percorsi
      .filter((p) => p.data_fine >= oggi)
      .sort((a, b) => b.data_fine.localeCompare(a.data_fine))
      .map(({ id, data_inizio, data_fine }) => ({ id, data_inizio, data_fine }))[0] ?? null
  // a closure starts on or after the day the latest path was signed (the database checks it too)
  const ultimaFirma =
    percorsi
      .filter((p) => p.tipo !== 'upsell')
      .map((p) => p.data_vendita)
      .sort()
      .at(-1) ?? null
  // closed, or closed and archived as ex cliente (05/10/2026)
  const chiuso =
    (valore.stato === 'chiuso' || valore.stato === 'ex_cliente') && chiusura.data?.chiuso_il
      ? { chiuso_il: chiusura.data.chiuso_il, motivo: chiusura.data.motivo, archiviato_il: chiusura.data.archiviato_il }
      : null
  // on hold: only while the status says so (a closed client is not on hold)
  const sospeso = valore.stato === 'sospeso' && sospensione.data ? sospensione.data : null

  // «Avvia onboarding» (1.77.0): only for a «nuovo» path not over yet, when no onboarding was ever started
  const daAvviare = percorsi.some((p) => p.tipo === 'nuovo' && p.data_fine >= oggi)

  const contatti: [string, string][] = [
    [t.email, cliente.email ?? '–'],
    [t.telefono, cliente.telefono ?? '–'],
    [t.instagram, cliente.instagram_handle ?? '–'],
    [t.fonte, cliente.fonte ? ETICHETTE[lingua].fonte[cliente.fonte] : '–'],
    [t.setter, cliente.setter?.nome ?? '–'],
    [t.closer, cliente.closer?.nome ?? '–'],
    [t.clienteDal, formatData(cliente.created_at.slice(0, 10))],
  ]

  return (
    <div className="max-w-3xl space-y-6">
      <IntestazionePagina
        titolo={nome}
        indietro={{ href: '/clients', etichetta: t.titolo }}
        azione={
          (valore.numero_vendite ?? 0) === 0 ? (
            // renewal and upsell need a first sale: without one, the only way is a "nuovo"
            <LinkBottone href={`/sales/new?cliente=${id}&tipo=nuovo`}>
              <Plus className="size-4" aria-hidden="true" />
              Registra la prima vendita
            </LinkBottone>
          ) : (
            <div className="flex flex-wrap gap-2">
              {/* a renewal is a new sale: the form starts the day after the last period ends */}
              <LinkBottone href={`/sales/new?cliente=${id}&tipo=rinnovo`}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Ha rinnovato
              </LinkBottone>
              {/* the other answer: he does not renew, and goes among the closed clients (04/10/2026) */}
              {chiuso ? null : <NonRinnova clientId={id} cliente={nome} oggi={oggi} minimo={ultimaFirma} />}
              {/* on hold, decided by hand like "Non rinnova" (21/10/2026): a closed client has nothing to suspend */}
              {chiuso || sospeso ? null : <Sospendi clientId={id} cliente={nome} oggi={oggi} />}
              <LinkBottone href={`/sales/new?cliente=${id}&tipo=upsell`} variant="outline">
                Upsell
              </LinkBottone>
              {inCorso ? <InterrompiPercorso vendita={inCorso} cliente={nome} oggi={oggi} /> : null}
            </div>
          )
        }
      />

      <VetroLiquido raggio={12} sfocatura={12} piega={0.3} className="rounded-xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">{t.valoreNelTempo}</p>
            {/* the one gold number of the screen: what this client has really paid */}
            <p className="num glow-oro text-3xl font-semibold text-gold">{formatEuro(valore.incassato)}</p>
          </div>
          <StatoClienteBadge stato={valore.stato!} lingua={lingua} />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
          <div>
            <dt className="text-xs text-muted-foreground">{t.firmato}</dt>
            <dd className="num text-base font-medium">{formatEuro(valore.valore_firmato)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t.daIncassare}</dt>
            <dd className="num text-base font-medium">{formatEuro(valore.da_incassare)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t.finePercorso}</dt>
            <dd className="num text-base font-medium">{formatData(valore.data_fine_ultima)}</dd>
          </div>
        </dl>
        {Number(valore.in_ritardo) > 0 ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-status-warning">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            {t.inRitardoImporto(formatEuro(valore.in_ritardo))}
          </p>
        ) : null}
      </VetroLiquido>

      {sospeso ? (
        <SospensioneCliente clientId={id} cliente={nome} oggi={oggi} sospensione={sospeso} />
      ) : null}

      {chiuso ? (
        <ChiusuraCliente clientId={id} cliente={nome} oggi={oggi} minimo={ultimaFirma} chiusura={chiuso} />
      ) : null}

      {onboarding ? (
        <AggancioOnboarding
          riga={onboarding.riga}
          aperto={onboarding.aperto}
          hrefAvvia={daAvviare ? `/onboarding/nuovo?cliente=${id}` : null}
          lingua={lingua}
        />
      ) : null}

      {progetto.data ? (
        // the coach's side of the client: the project with the tasks and the time, never the money
        <Link
          href={`/progetti/${progetto.data.id}`}
          data-testid="progetto-cliente"
          className="flex min-h-11 items-center gap-3 rounded-xl bg-card px-3 py-2.5 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <FolderKanban className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{t.progettoPercorso}</span>
            <span className="block text-xs text-muted-foreground">{t.progettoDescrizione}</span>
          </span>
          {progetto.data.coach ? (
            <span className="shrink-0 text-xs text-muted-foreground">{t.coach(progetto.data.coach.nome)}</span>
          ) : (
            <SenzaCoach testo={t.senzaCoach} />
          )}
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      ) : null}

      <CartellaDrive
        clientId={cliente.id}
        cliente={nome}
        url={cartella.data?.url ?? null}
        chi="admin"
        picker={picker}
      />

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.contatti}</h2>
          <ModificaCliente
            cliente={{
              id: cliente.id,
              nome: cliente.nome,
              cognome: cliente.cognome,
              email: cliente.email,
              telefono: cliente.telefono,
              instagram_handle: cliente.instagram_handle,
              fonte: cliente.fonte,
              setter_id: cliente.setter_id,
              closer_id: cliente.closer_id,
              note: cliente.note,
            }}
            // a former collaborator stays selectable where they already are
            setters={(persone ?? [])
              .filter((p) => (p.ruolo === 'setter' || p.ruolo === 'admin') && (p.attivo || p.id === cliente.setter_id))
              .map(({ id, nome }) => ({ id, nome }))}
            closers={(persone ?? [])
              .filter((p) => (p.ruolo === 'admin' || p.ruolo === 'closer') && (p.attivo || p.id === cliente.closer_id))
              .map(({ id, nome }) => ({ id, nome }))}
          />
        </div>
        <dl className="divide-y divide-border rounded-xl bg-card px-3">
          {contatti.map(([etichetta, v]) => (
            <div key={etichetta} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <dt className="text-sm text-muted-foreground">{etichetta}</dt>
              <dd className="truncate text-right text-sm">{v}</dd>
            </div>
          ))}
          {cliente.note ? (
            <div className="py-3">
              <dt className="text-sm text-muted-foreground">{t.note}</dt>
              <dd className="mt-1 text-sm whitespace-pre-line">{cliente.note}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <PagamentiCliente percorsi={percorsi} lingua={lingua} />

      <section className="space-y-2">
        <h2 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t.storico(percorsi.length)}
        </h2>
        {percorsi.length > 0 ? (
          <StoricoPercorsi percorsi={percorsi} oggi={oggi} cliente={nome} picker={picker} lingua={lingua} />
        ) : (
          // the action is the header's "Registra la prima vendita": one link, not two
          <StatoVuoto
            Icona={History}
            titolo={t.nessunPercorso}
            descrizione={t.nessunPercorsoAdmin}
          />
        )}
      </section>
    </div>
  )
}
