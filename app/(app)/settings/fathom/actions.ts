'use server'

import { revalidatePath } from 'next/cache'

import { messaggioErrore, negaSeNon } from '@/lib/auth/azioni'
import { provaChiave } from '@/lib/fathom/api'
import { ErroreFathom } from '@/lib/fathom/frasi'
import { pulisciChiave } from '@/lib/fathom/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export type Esito = { ok: true } | { ok: false; errore: string }
/** The key saved; `prova` says whether Fathom answers with it (the key itself never comes back). */
export type EsitoChiave = { ok: true; prova: 'risponde' | { errore: string } } | { ok: false; errore: string }

const CHIAVI = '/settings/chiavi'
const CHIAVE_NON_VALIDA = 'Questa non sembra una chiave di Fathom: copiala di nuovo da Impostazioni › API Access.'
const INCOLLATO_MAX = 2048

/**
 * The admin connects Fathom (Dany, 16/10/2026): the API key pasted from Fathom's panel goes to
 * Vault through public.fathom_imposta_chiave (the admin's own session: the function checks him).
 * It arrives in a FormData (field `chiave`), never as a plain argument: `next dev` logs every
 * server function call with its arguments. It never comes back: not in the answer, not in a log,
 * not in an error. Then the key is tried with GET /meeting_types, which reads no meeting.
 */
export async function salvaChiaveFathom(dati: unknown): Promise<EsitoChiave> {
  const negato = await negaSeNon(['admin'])
  if (negato) return { ok: false, errore: negato }
  const incollato = dati instanceof FormData ? dati.get('chiave') : null
  if (typeof incollato !== 'string' || incollato.length > INCOLLATO_MAX) return { ok: false, errore: CHIAVE_NON_VALIDA }
  const chiave = pulisciChiave(incollato)
  if (!chiave) return { ok: false, errore: 'Incolla la chiave copiata da Fathom.' }

  const supabase = await createClient()
  const { error } = await supabase.rpc('fathom_imposta_chiave', { p_chiave: chiave })
  if (error) return { ok: false, errore: messaggioErrore(error, 'Chiave non salvata. Riprova.') }

  let prova: 'risponde' | { errore: string } = 'risponde'
  const db = createAdminClient()
  try {
    await provaChiave({ chiave })
    await db.rpc('fathom_segna_esito', { p_errore: null as never })
  } catch (e) {
    const errore = e instanceof ErroreFathom ? e : new ErroreFathom('rete')
    prova = { errore: errore.message }
    await db.rpc('fathom_segna_esito', { p_errore: errore.message })
  }
  revalidatePath(CHIAVI)
  return { ok: true, prova }
}

export async function togliChiaveFathom(): Promise<Esito> {
  const negato = await negaSeNon(['admin'])
  if (negato) return { ok: false, errore: negato }
  const supabase = await createClient()
  const { error } = await supabase.rpc('fathom_togli_chiave')
  if (error) return { ok: false, errore: messaggioErrore(error, 'Chiave non tolta. Riprova.') }
  revalidatePath(CHIAVI)
  return { ok: true }
}
