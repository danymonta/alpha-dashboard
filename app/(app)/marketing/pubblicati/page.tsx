import { AlertTriangle, Images, SearchX } from 'lucide-react'

import { LinkBottone } from '@/components/link-bottone'
import { AggiornaDaInstagram } from '@/components/marketing/instagram/aggiorna-da-instagram'
import { OpzioniProvider } from '@/components/marketing/opzioni-contesto'
import { PannelloContenuti, type DettaglioIniziale } from '@/components/marketing/pannello-contenuto'
import { ProviderCollega, type ContenutoLibero } from '@/components/marketing/pubblicati/collega'
import { FiltriPubblicatiVista } from '@/components/marketing/pubblicati/filtri-pubblicati'
import { StatoGiroInstagram } from '@/components/marketing/pubblicati/stato-giro'
import { TabellaPubblicati } from '@/components/marketing/pubblicati/tabella-pubblicati'
import { IntestazionePagina } from '@/components/pagina/intestazione'
import { StatoVuoto } from '@/components/stati/stato-vuoto'
import { RUOLI_MARKETING } from '@/lib/auth/roles'
import { requireRuolo } from '@/lib/auth/session'
import { oggiRoma } from '@/lib/date'
import { getLingua } from '@/lib/i18n/server'
import { PUBBLICATI } from '@/lib/i18n/testi/pubblicati'
import { leggiDettaglioContenuto } from '@/lib/marketing/dettaglio'
import { COLONNE_ELENCO } from '@/lib/marketing/elenco'
import { leggiConteggiOpzioni, leggiOpzioni } from '@/lib/marketing/letture'
import { PARAMETRO_CONTENUTO } from '@/lib/marketing/pannello'
import { eliminaContenuti } from '@/lib/marketing/permessi'
import { POST_MAX, leggiPubblicati } from '@/lib/marketing/pubblicati/elenco'
import { filtriDaParametri, sonoFiltriPredefiniti } from '@/lib/marketing/pubblicati/filtri'
import { isUuid } from '@/lib/progetti'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** The contents «Collega» offers: without a post, not Canceled. */
const CONTENUTI_LIBERI_MAX = 500

/** Who starts "Aggiorna da Instagram" (Dany, 09/10/2026); the video editor reads the posts every morning. */
const RUOLI_AGGIORNA = ['admin', 'marketing']

function primo(valore: string | string[] | undefined): string | undefined {
  return Array.isArray(valore) ? valore[0] : valore
}

/**
 * «Pubblicati»: one row per post or reel of the account with what Instagram counted (views, reach, saves, shares,
 * comments) and the content of the Piano editoriale it is linked to, or one discreet «Collega». The scores, the
 * verdicts and Claude's analysis are gone (Dany, 27/12/2026: «tutta la parte dei contenuti suggeriti … è diventata
 * inutile»). The admin, the video editor and marketing; everything read with the session (RLS).
 */
export default async function PubblicatiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const profilo = await requireRuolo(RUOLI_MARKETING)
  const puoAggiornare = RUOLI_AGGIORNA.includes(profilo.ruolo)
  const sp = await searchParams
  const lingua = await getLingua()
  const t = PUBBLICATI[lingua]
  const filtri = filtriDaParametri(sp)
  const contenutoRichiesto = primo(sp[PARAMETRO_CONTENUTO])
  const contenutoId = isUuid(contenutoRichiesto) ? contenutoRichiesto : null
  const supabase = await createClient()

  // the content panel's detail, in parallel with the list; a failed read is the panel's own error
  const dettaglioContenuto: Promise<DettaglioIniziale> = contenutoId
    ? leggiDettaglioContenuto(supabase, contenutoId).then(
        (dettaglio) => ({ id: contenutoId, dettaglio }),
        () => ({ id: contenutoId, errore: true as const }),
      )
    : Promise.resolve(null)

  const [righe, stato, contenutoDettaglio, opzioni, conteggi, liberi] =
    await Promise.all([
      leggiPubblicati(supabase, filtri),
      supabase
        .from('instagram_contenuti_stato')
        .select('account_username, ultimo_giro_il, ultimo_giro_esito, ultimo_giro_motivo, ultimo_giro_letti, campi, ultimo_errore')
        .maybeSingle(),
      dettaglioContenuto,
      leggiOpzioni(supabase),
      leggiConteggiOpzioni(supabase),
      // the contents «Collega» offers (and the content panel's rows)
      supabase
        .from('marketing_contenuti')
        .select(COLONNE_ELENCO)
        .is('url', null)
        .neq('stato', 'canceled')
        .order('post_date', { ascending: false, nullsFirst: false })
        .order('id')
        .limit(CONTENUTI_LIBERI_MAX),
    ])
  if (stato.error || liberi.error) throw new Error(t.errore)

  // the linked contents: the content panel opens at once with their properties
  const idCollegati = [...new Set(righe.map((r) => r.contenuto_id).filter((id): id is string => id !== null))]
  const collegati = idCollegati.length
    ? await supabase.from('marketing_contenuti').select(COLONNE_ELENCO).in('id', idCollegati)
    : { data: [], error: null }
  if (collegati.error) throw new Error(t.errore)

  const contenutiLiberi: ContenutoLibero[] = (liberi.data ?? []).map((c) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
    stato: c.stato,
    post_date: c.post_date,
  }))
  const righeContenuti = [...(liberi.data ?? []), ...(collegati.data ?? [])]

  const s = stato.data
  const oggi = oggiRoma()
  const account = s?.account_username ? `@${s.account_username}` : t.account
  const fallito = s?.ultimo_giro_esito === 'fallito'
  const nomeAccount = s?.account_username ? `@${s.account_username}` : null
  const predefiniti = sonoFiltriPredefiniti(filtri)
  // no post at all on the page and nothing read by the last run (none yet, or it failed)
  const nessunPostLetto = righe.length === 0 && predefiniti && (!s?.ultimo_giro_il || fallito)
  // Instagram did not give the statistics: the numbers stay «–», and the page says why
  const senzaStatistiche = righe.length > 0 && righe.every((r) => r.metriche_stato !== 'lette')

  return (
    <OpzioniProvider opzioni={opzioni} conteggi={conteggi} puoEliminare={eliminaContenuti(profilo.ruolo)}>
      <ProviderCollega contenuti={contenutiLiberi} puoScrivere>
        <PannelloContenuti righe={righeContenuti} iniziale={contenutoDettaglio} puoEliminare={eliminaContenuti(profilo.ruolo)}>
            <div className="space-y-6">
              <IntestazionePagina
                titolo={t.titolo}
                descrizione={t.descrizione(nomeAccount ? t.di(nomeAccount) : account)}
                azione={puoAggiornare ? <AggiornaDaInstagram /> : undefined}
              />

              <div className="space-y-1.5">
                <StatoGiroInstagram stato={s} oggi={oggi} puoAggiornare={puoAggiornare} admin={profilo.ruolo === 'admin'} lingua={lingua} />
                {senzaStatistiche ? (
                  <p className="flex items-start gap-1.5 text-sm text-muted-foreground" data-testid="pubblicati-senza-statistiche">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-warning" aria-hidden />
                    <span>{t.senzaNumeri}</span>
                  </p>
                ) : null}
              </div>

              <FiltriPubblicatiVista filtri={filtri} />

              <section aria-labelledby="titolo-pubblicati" className="@container space-y-3" data-testid="elenco-pubblicati">
                <h2 id="titolo-pubblicati" className="sr-only">
                  {t.elenco}
                </h2>
                {righe.length === 0 ? (
                  nessunPostLetto ? (
                    <StatoVuoto
                      Icona={Images}
                      titolo={fallito ? t.nessunoFallito : t.nessunoLetto}
                      descrizione={
                        fallito
                          ? puoAggiornare
                            ? t.fallitoAggiorna
                            : t.fallitoNotte
                          : puoAggiornare
                            ? t.leggiAdesso
                            : t.domattina
                      }
                      azione={puoAggiornare ? <AggiornaDaInstagram variante="default" /> : undefined}
                    />
                  ) : predefiniti ? (
                    <StatoVuoto
                      Icona={Images}
                      titolo={t.nessunoPeriodo}
                      descrizione={t.periodoLungo}
                    />
                  ) : (
                    <StatoVuoto
                      Icona={SearchX}
                      titolo={t.nessunoFiltri}
                      descrizione={t.cambiaFiltri}
                      azione={
                        <LinkBottone href="/marketing/pubblicati" variant="outline" scroll={false}>
                          {t.togliFiltri}
                        </LinkBottone>
                      }
                    />
                  )
                ) : (
                  <TabellaPubblicati righe={righe} limite={POST_MAX} />
                )}
              </section>
            </div>
        </PannelloContenuti>
      </ProviderCollega>
    </OpzioniProvider>
  )
}
