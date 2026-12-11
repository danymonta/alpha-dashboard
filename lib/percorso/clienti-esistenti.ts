import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { leggiRighe, type Foglio } from '@/lib/google/fogli'
import { ErroreGoogle, leggiChiave, tokenServizio } from '@/lib/google/service-account'
import { colonneExtra, mappaColonne } from '@/lib/onboarding/foglio'
import {
  abbinaRighe,
  emailDaTesto,
  momentoDaFoglio,
  risposteDaRiga,
  testiExtra,
  testiRiga,
  type ClienteAttivo,
  type RigaFoglio,
} from '@/lib/onboarding/importa'
import { FRASI_FOGLIO } from '@/lib/percorso/frasi-foglio'
import { DOMANDE, domandeDaRighe, type RigaDomanda } from '@/lib/percorso/questionario'
import type { Database, Json } from '@/lib/supabase/database.types'
import { risposteForma } from '@/lib/validation/questionario'

/**
 * «Clienti già in percorso» (1.92.0, CLAUDE.md section 34): once, the active clients who entered with the
 * old Google form get their client area as if they had done the onboarding, with the email of the form and
 * the old answers. Everything on the server: the sheet read with the service account, the clients read
 * with the admin's session, the start of the onboarding with the admin's session (avvia_onboarding), the
 * user and the rest (account, steps, path, questionnaire, tasks) with the service role, only after the
 * admin check of the action. To the browser go only names of clients, counts and fixed reasons: never an
 * answer, a phone number, an email or a value of health. In the logs only counts.
 */

type Db = SupabaseClient<Database>

export const STATI_ATTIVI = ['attivo', 'in_scadenza', 'da_iniziare'] as const

/** Why a client is skipped: a key, worded on the page in its language (ONBOARDING.impostazioni.esistenti.motivi). */
export const MOTIVI = [
  'accesso',
  'onboarding',
  'vendita',
  'email',
  'emailTeam',
  'emailCliente',
  'emailUtente',
  'responsabile',
  'avvio',
  'utente',
  'completa',
] as const
export type Motivo = (typeof MOTIVI)[number]

export type StatoAbbinato = 'pronto' | 'importato' | 'da_completare' | 'saltato'

export type Abbinato = {
  clientId: string
  nome: string
  stato: StatoAbbinato
  motivo?: Motivo
  /** The client has no email in the card: the form's goes there. */
  emailDalFoglio: boolean
  /** The client has another email in the card: the access uses the form's. */
  emailDiversa: boolean
}

export type Controllo =
  | {
      ok: true
      abbinati: Abbinato[]
      /** Names of the active clients without a row of the form. */
      senzaRiga: string[]
      /** Rows that found no client (or more than one): only how many. */
      nonAbbinate: number
      /** Older rows of a client with a more recent one. */
      superate: number
      /** Rows already written by the app (they have the reference). */
      giaDellApp: number
    }
  | { ok: false; errore: string }

export type Importazione =
  | {
      ok: true
      importati: string[]
      giaImportati: string[]
      saltati: { nome: string; motivo: Motivo }[]
      emailDiverse: string[]
    }
  | { ok: false; errore: string }

const ERRORE_LETTURA = 'Il foglio non si legge adesso: riprova tra poco.'
const ERRORE_INTESTAZIONI = 'La riga 1 del foglio non ha le intestazioni delle domande: controlla la scheda in Impostazioni › Chiavi e collegamenti.'
const ERRORE_CLIENTI = 'I clienti non si leggono adesso: riprova tra poco.'

function frase(e: unknown): string {
  if (e instanceof ErroreGoogle) {
    if (e.tipo === 'chiave') return FRASI_FOGLIO.chiave
    if (e.tipo === 'permesso') return FRASI_FOGLIO.permesso
    if (e.tipo === 'non_trovato') return FRASI_FOGLIO.nonTrovato
  }
  return FRASI_FOGLIO.rete
}

function nomeDi(c: { nome: string | null; cognome: string | null }): string {
  return [c.nome, c.cognome].map((x) => x?.trim()).filter(Boolean).join(' ') || 'Cliente senza nome'
}

type Lettura = {
  riga: string[]
  email: string | null
  momento: string | null
  cliente: ClienteAttivo
  perEmail: boolean
}

type Analisi = {
  abbinati: (Abbinato & { lettura: Lettura; saleId: string | null })[]
  senzaRiga: string[]
  nonAbbinate: number
  superate: number
  giaDellApp: number
  mappa: ReturnType<typeof mappaColonne>
  domande: ReturnType<typeof domandeDaRighe>
}

async function analizza(sessione: Db, admin: Db): Promise<{ ok: true; analisi: Analisi } | { ok: false; errore: string }> {
  // the sheet: the key from Vault, the tab of the settings, all its rows
  const [{ data: testo }, { data: imp }] = await Promise.all([
    admin.rpc('google_chiave'),
    admin.from('onboarding_impostazioni').select('foglio_id, foglio_scheda').maybeSingle(),
  ])
  const chiave = leggiChiave(typeof testo === 'string' ? testo : null)
  if (!chiave || !imp) return { ok: false, errore: FRASI_FOGLIO.senzaChiave }

  const { data: righeDomande, error: erroreDomande } = await admin.from('onboarding_domande').select('*')
  if (erroreDomande) return { ok: false, errore: ERRORE_LETTURA }
  const tutte = (righeDomande ?? []) as RigaDomanda[]
  const domande = tutte.length > 0 ? domandeDaRighe(tutte.map((r) => ({ ...r, attiva: true }))) : [...DOMANDE]

  let righe: string[][]
  try {
    const token = await tokenServizio(chiave)
    const foglio: Foglio = { id: imp.foglio_id, scheda: imp.foglio_scheda, token }
    righe = await leggiRighe(foglio)
  } catch (e) {
    console.error('[clienti-esistenti] lettura del foglio', e instanceof ErroreGoogle ? e.tipo : 'errore')
    return { ok: false, errore: frase(e) }
  }
  const mappa = mappaColonne(righe[0] ?? [], colonneExtra(tutte))
  if (mappa.storica || mappa.campi.momento === undefined || mappa.campi.nome_cognome === undefined) {
    return { ok: false, errore: ERRORE_INTESTAZIONI }
  }

  // the rows of the old form: never one the app wrote (it has the reference)
  let giaDellApp = 0
  const lette: (RigaFoglio & { riga: string[] })[] = []
  righe.slice(1).forEach((riga, i) => {
    if ((riga[mappa.rif] ?? '').trim()) {
      giaDellApp++
      return
    }
    const t = testiRiga(riga, mappa)
    if (!t.momento && !t.nome_cognome && !t.email) return
    lette.push({ indice: i + 2, momento: momentoDaFoglio(t.momento), email: emailDaTesto(t.email), nome: t.nome_cognome ?? '', riga })
  })

  // the active clients, with the admin's session
  const { data: stati, error: erroreStati } = await sessione
    .from('v_client_status')
    .select('client_id')
    .in('stato', [...STATI_ATTIVI])
  if (erroreStati) return { ok: false, errore: ERRORE_CLIENTI }
  const ids = (stati ?? []).map((s) => s.client_id)
  const clienti: ClienteAttivo[] = []
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await sessione.from('clients').select('id, nome, cognome, email').in('id', ids.slice(i, i + 200))
    if (error) return { ok: false, errore: ERRORE_CLIENTI }
    clienti.push(...(data ?? []))
  }
  const perId = new Map(clienti.map((c) => [c.id, c]))

  const esito = abbinaRighe(lette, clienti)
  const perIndice = new Map(lette.map((l) => [l.indice, l]))
  const abbinatiIds = esito.abbinati.map((a) => a.clientId)

  // what each matched client has already: account, onboarding, the import, a «nuovo» sale
  const [account, inviti, eventi, vendite] = await Promise.all([
    sessione.from('clienti_account').select('client_id').in('client_id', abbinatiIds),
    sessione.from('onboarding_inviti').select('client_id').in('client_id', abbinatiIds).in('stato', ['in_attesa_pagamento', 'attivo', 'usato']),
    sessione.from('onboarding_eventi').select('client_id').in('client_id', abbinatiIds).eq('tipo', 'importato'),
    sessione
      .from('sales')
      .select('id, client_id, data_vendita')
      .in('client_id', abbinatiIds)
      .eq('tipo', 'nuovo')
      .order('data_vendita', { ascending: false }),
  ])
  if (account.error || inviti.error || eventi.error || vendite.error) return { ok: false, errore: ERRORE_CLIENTI }
  const { data: percorsi, error: errorePercorsi } = await sessione
    .from('onboarding_percorsi')
    .select('client_id, stato')
    .in('client_id', abbinatiIds)
  if (errorePercorsi) return { ok: false, errore: ERRORE_CLIENTI }
  const conAccount = new Set((account.data ?? []).map((r) => r.client_id))
  const conInvito = new Set((inviti.data ?? []).map((r) => r.client_id))
  const importati = new Set((eventi.data ?? []).map((r) => r.client_id))
  const completati = new Set((percorsi ?? []).filter((p) => p.stato === 'completato').map((p) => p.client_id))
  const vendita = new Map<string, string>()
  for (const v of vendite.data ?? []) if (!vendita.has(v.client_id)) vendita.set(v.client_id, v.id)

  const abbinati: Analisi['abbinati'] = []
  for (const a of esito.abbinati) {
    const cliente = perId.get(a.clientId)!
    const l = perIndice.get(a.indice)!
    const emailScheda = (cliente.email ?? '').trim().toLowerCase()
    const base = {
      clientId: a.clientId,
      nome: nomeDi(cliente),
      emailDalFoglio: !emailScheda && l.email !== null,
      emailDiversa: !!emailScheda && l.email !== null && emailScheda !== l.email,
      lettura: { riga: l.riga, email: l.email, momento: l.momento, cliente, perEmail: a.perEmail },
      saleId: vendita.get(a.clientId) ?? null,
    }
    let stato: StatoAbbinato = 'pronto'
    let motivo: Motivo | undefined
    if (conAccount.has(a.clientId)) {
      if (importati.has(a.clientId)) stato = completati.has(a.clientId) ? 'importato' : 'da_completare'
      else {
        stato = 'saltato'
        motivo = 'accesso'
      }
    } else if (conInvito.has(a.clientId)) {
      stato = 'saltato'
      motivo = 'onboarding'
    } else if (!base.saleId) {
      stato = 'saltato'
      motivo = 'vendita'
    } else if (!l.email) {
      stato = 'saltato'
      motivo = 'email'
    } else {
      const { data: occupata, error } = await admin.rpc('onboarding_importa_email', { p_email: l.email, p_client_id: a.clientId })
      if (error) return { ok: false, errore: ERRORE_CLIENTI }
      if (occupata) {
        stato = 'saltato'
        motivo = occupata === 'team' ? 'emailTeam' : occupata === 'cliente' ? 'emailCliente' : occupata === 'vuota' ? 'email' : 'emailUtente'
      }
    }
    abbinati.push({ ...base, stato, ...(motivo ? { motivo } : {}) })
  }
  abbinati.sort((x, y) => x.nome.localeCompare(y.nome, 'it'))

  return {
    ok: true,
    analisi: {
      abbinati,
      senzaRiga: esito.senzaRiga.map((id) => nomeDi(perId.get(id)!)).sort((x, y) => x.localeCompare(y, 'it')),
      nonAbbinate: esito.nonAbbinate,
      superate: esito.superate,
      giaDellApp,
      mappa,
      domande,
    },
  }
}

/** «Controlla il foglio»: who matches and in what state. Nothing is written. */
export async function controllaClientiEsistenti(sessione: Db, admin: Db): Promise<Controllo> {
  const r = await analizza(sessione, admin)
  if (!r.ok) return r
  const { analisi } = r
  console.info('[clienti-esistenti] controllo', {
    abbinati: analisi.abbinati.length,
    senzaRiga: analisi.senzaRiga.length,
    nonAbbinate: analisi.nonAbbinate,
  })
  return {
    ok: true,
    abbinati: analisi.abbinati.map(({ clientId, nome, stato, motivo, emailDalFoglio, emailDiversa }) => ({
      clientId,
      nome,
      stato,
      ...(motivo ? { motivo } : {}),
      emailDalFoglio,
      emailDiversa,
    })),
    senzaRiga: analisi.senzaRiga,
    nonAbbinate: analisi.nonAbbinate,
    superate: analisi.superate,
    giaDellApp: analisi.giaDellApp,
  }
}

async function attivi(sessione: Db, ids: (string | null | undefined)[]): Promise<Set<string>> {
  const voluti = ids.filter((x): x is string => !!x)
  if (voluti.length === 0) return new Set()
  const { data } = await sessione.from('profiles').select('id, attivo, ruolo').in('id', voluti)
  return new Set((data ?? []).filter((p) => p.attivo && p.ruolo !== 'business_coach').map((p) => p.id))
}

/**
 * The people of the onboarding without changing the project: the coach is the project's, the responsible
 * the project's (or the default, or the admin who imports), the reviewer the default only when already in
 * the project (the link turning active makes every person in charge a member).
 */
async function incarichi(sessione: Db, clientId: string, io: string) {
  const [{ data: progetto }, { data: imp }] = await Promise.all([
    sessione.from('pm_progetti').select('id, coach_id, responsabile_id').eq('client_id', clientId).maybeSingle(),
    sessione.from('onboarding_impostazioni').select('responsabile_predefinito_id, revisore_predefinito_id').maybeSingle(),
  ])
  const ok = await attivi(sessione, [progetto?.coach_id, progetto?.responsabile_id, imp?.responsabile_predefinito_id, io])
  const coach = progetto?.coach_id && ok.has(progetto.coach_id) ? progetto.coach_id : null
  const responsabile =
    (progetto?.responsabile_id && ok.has(progetto.responsabile_id) && progetto.responsabile_id) ||
    (imp?.responsabile_predefinito_id && ok.has(imp.responsabile_predefinito_id) && imp.responsabile_predefinito_id) ||
    (ok.has(io) ? io : null)
  let revisore: string | null = null
  if (progetto?.id && imp?.revisore_predefinito_id) {
    const { data: membro } = await sessione
      .from('pm_membri')
      .select('profile_id')
      .eq('progetto_id', progetto.id)
      .eq('profile_id', imp.revisore_predefinito_id)
      .maybeSingle()
    if (membro && (await attivi(sessione, [membro.profile_id])).has(membro.profile_id)) revisore = membro.profile_id
  }
  return { coach, responsabile, revisore }
}

/**
 * «Importa»: every matched client without an access or an onboarding gets them, as if the onboarding were
 * done; one whose import stopped halfway is completed. Idempotent: a second run finds them imported.
 */
export async function importaClientiEsistenti(sessione: Db, admin: Db, io: string): Promise<Importazione> {
  const r = await analizza(sessione, admin)
  if (!r.ok) return r
  const { analisi } = r
  const importati: string[] = []
  const giaImportati: string[] = []
  const saltati: { nome: string; motivo: Motivo }[] = []
  const emailDiverse: string[] = []

  for (const a of analisi.abbinati) {
    if (a.stato === 'importato') {
      giaImportati.push(a.nome)
      continue
    }
    if (a.stato === 'saltato') {
      saltati.push({ nome: a.nome, motivo: a.motivo ?? 'avvio' })
      continue
    }

    const l = a.lettura
    const risposte = risposteDaRiga(testiRiga(l.riga, analisi.mappa), analisi.domande, testiExtra(l.riga, analisi.mappa))

    if (a.stato === 'pronto') {
      const persone = await incarichi(sessione, a.clientId, io)
      if (!persone.responsabile) {
        saltati.push({ nome: a.nome, motivo: 'responsabile' })
        continue
      }
      // the start with the admin's own session: the same function of «Avvia onboarding»
      const { data: avvio, error: erroreAvvio } = await sessione.rpc('avvia_onboarding', {
        p_sale_id: a.saleId!,
        // nobody for the coach or the reviewer: the function takes null
        p_coach: persone.coach as string,
        p_revisore: persone.revisore as string,
        p_responsabile: persone.responsabile,
        // the contacts and Telegram stay as they are
        p_contatti: null,
        p_telegram: null as unknown as string,
        p_minorenne: false,
      })
      const invito = (avvio as { invito_id?: unknown } | null)?.invito_id
      if (erroreAvvio || typeof invito !== 'string') {
        console.error('[clienti-esistenti] avvio', erroreAvvio?.code ?? 'senza invito')
        saltati.push({ nome: a.nome, motivo: 'avvio' })
        continue
      }

      // the user, with the id the database reserves for this import
      const annulla = async () => {
        const { error } = await sessione.rpc('onboarding_elimina', { p_client_id: a.clientId })
        if (error) console.error('[clienti-esistenti] annullamento', error.code)
      }
      const { data: utente, error: errorePrepara } = await admin.rpc('onboarding_importa_prepara', {
        p_invito: invito,
        p_email: l.email!,
      })
      if (errorePrepara || typeof utente !== 'string') {
        console.error('[clienti-esistenti] prepara', errorePrepara?.code ?? 'senza id')
        await annulla()
        saltati.push({ nome: a.nome, motivo: 'utente' })
        continue
      }
      const { error: erroreUtente } = await admin.auth.admin.createUser({
        id: utente,
        email: l.email!,
        email_confirm: true,
        app_metadata: { tipo: 'cliente' },
      })
      if (erroreUtente) {
        console.error('[clienti-esistenti] utente', erroreUtente.code ?? erroreUtente.status)
        await annulla()
        saltati.push({ nome: a.nome, motivo: 'utente' })
        continue
      }
    }

    const { error: erroreCompleta } = await admin.rpc('onboarding_importa_completa', {
      p_client_id: a.clientId,
      p_inviato_il: l.momento ?? new Date().toISOString(),
      p_risposte: (risposteForma(risposte) ? risposte : null) as unknown as Json,
    })
    if (erroreCompleta) {
      console.error('[clienti-esistenti] completamento', erroreCompleta.code)
      saltati.push({ nome: a.nome, motivo: 'completa' })
      continue
    }

    // the card gets the form's email only when it has none; a different one stays (the access uses the form's)
    if (a.emailDalFoglio && l.email) {
      const { error } = await sessione.from('clients').update({ email: l.email }).eq('id', a.clientId).is('email', null)
      if (error) console.error('[clienti-esistenti] email della scheda', error.code)
    }
    if (a.emailDiversa) emailDiverse.push(a.nome)
    importati.push(a.nome)
  }

  console.info('[clienti-esistenti] importazione', {
    importati: importati.length,
    gia: giaImportati.length,
    saltati: saltati.length,
  })
  return { ok: true, importati, giaImportati, saltati, emailDiverse }
}
