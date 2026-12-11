'use server'

import { revalidatePath } from 'next/cache'

import { negaPer } from '@/lib/auth/azioni'
import { getProfilo } from '@/lib/auth/session'
import {
  controllaClientiEsistenti,
  importaClientiEsistenti,
  type Controllo,
  type Importazione,
} from '@/lib/percorso/clienti-esistenti'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

/**
 * «Clienti già in percorso» (1.92.0, CLAUDE.md section 34), in Impostazioni › Onboarding: admin only.
 * The clients are read with the admin's cookie session; the service role (the sheet's key, the user of the
 * client, the steps, the path, the questionnaire) is created only after the check. To the browser go only
 * names of clients, counts and the keys of the reasons.
 */

export async function controllaFoglioEsistenti(): Promise<Controllo> {
  const profilo = await getProfilo()
  const negato = negaPer(profilo, ['admin'])
  if (negato) return { ok: false, errore: negato }
  return controllaClientiEsistenti(await createClient(), createAdminClient())
}

export async function importaEsistenti(): Promise<Importazione> {
  const profilo = await getProfilo()
  const negato = negaPer(profilo, ['admin'])
  if (negato || !profilo) return { ok: false, errore: negato ?? 'Sessione scaduta. Rientra e riprova.' }
  const esito = await importaClientiEsistenti(await createClient(), createAdminClient(), profilo.id)
  revalidatePath('/onboarding', 'layout')
  revalidatePath('/settings/onboarding')
  return esito
}
