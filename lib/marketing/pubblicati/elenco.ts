import 'server-only'

import { aggiungiGiorni, oggiRoma } from '@/lib/date'
import type { FiltriPubblicati } from '@/lib/marketing/pubblicati/filtri'
import type { Database } from '@/lib/supabase/database.types'
import type { createClient } from '@/lib/supabase/server'

type Db = Awaited<ReturnType<typeof createClient>>

/** The posts the page lists at most. */
export const POST_MAX = 200

type Numeri = Database['public']['Views']['v_instagram_numeri']['Row']

const COLONNE = [
  'media_id', 'shortcode', 'permalink', 'copertina_url', 'giorno', 'durata_ms', 'media_type', 'reel', 'metriche_stato',
  'views', 'reach', 'saved', 'shares', 'comments', 'comments_count',
] as const

/** One post of the account with its numbers and the content of the plan it is linked to. */
export type PostPubblicato = Pick<Numeri, (typeof COLONNE)[number]> & {
  didascalia_inizio: string | null
  contenuto_id: string | null
  nome: string | null
  reel_type: string | null
  formato: string | null
}

/**
 * The posts of the period with the filters, the most recent first: at most 200, those not on Instagram any more
 * left out. Plain reads (v_instagram_numeri, the captions, the linked contents): only what Instagram counted, no
 * score and no verdict (1.100.0). A number not read stays null, never 0. Throws on a read error.
 */
export async function leggiPubblicati(db: Db, f: FiltriPubblicati, adesso: Date = new Date()): Promise<PostPubblicato[]> {
  const dal = aggiungiGiorni(oggiRoma(adesso), -f.periodo)
  let q = db.from('v_instagram_numeri').select(COLONNE.join(', ')).eq('eliminato', false).gte('giorno', dal)
  if (f.tipo === 'reel') q = q.or('reel.eq.true,media_type.eq.VIDEO')
  else if (f.tipo === 'carosello') q = q.eq('media_type', 'CAROUSEL_ALBUM').eq('reel', false)
  else if (f.tipo === 'foto') q = q.eq('media_type', 'IMAGE').eq('reel', false)
  const { data, error } = await q.order('pubblicato_il', { ascending: false }).limit(POST_MAX)
  if (error) throw new Error(`post non letti (${error.code ?? 'errore'})`)
  const numeri = (data ?? []) as unknown as Pick<Numeri, (typeof COLONNE)[number]>[]
  if (numeri.length === 0) return []

  const codici = numeri.map((n) => n.shortcode as string)
  const [post, contenuti] = await Promise.all([
    db.from('instagram_contenuti').select('shortcode, didascalia').in('shortcode', codici),
    db.from('marketing_contenuti').select('id, nome, reel_type, formato, instagram_shortcode').in('instagram_shortcode', codici),
  ])
  if (post.error || contenuti.error) throw new Error(`post non letti (${(post.error ?? contenuti.error)?.code ?? 'errore'})`)
  const didascalie = new Map((post.data ?? []).map((p) => [p.shortcode, p.didascalia]))
  const perCodice = new Map((contenuti.data ?? []).map((c) => [c.instagram_shortcode, c]))

  const cerca = f.q?.toLowerCase()
  return numeri
    .filter((n) => !cerca || (didascalie.get(n.shortcode as string) ?? '').toLowerCase().includes(cerca))
    .map((n) => {
      const c = perCodice.get(n.shortcode as string)
      const didascalia = didascalie.get(n.shortcode as string) ?? null
      return {
        ...n,
        didascalia_inizio: didascalia ? [...didascalia].slice(0, 140).join('') : null,
        contenuto_id: c?.id ?? null,
        nome: c?.nome ?? null,
        reel_type: c?.reel_type ?? null,
        formato: c?.formato ?? null,
      }
    })
    .filter((r) => (f.piano === 'nel_piano' ? r.contenuto_id !== null : f.piano === 'fuori' ? r.contenuto_id === null : true))
}
