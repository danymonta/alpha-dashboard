import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { FILTRI_PREDEFINITI } from '@/lib/marketing/pubblicati/filtri'
import { leggiPubblicati } from '@/lib/marketing/pubblicati/elenco'

type Chiamata = { vista: string; metodo: string; args: unknown[] }

/** A query builder that records its calls and answers (data, error) per view when awaited. */
function dbFinto(risposte: Record<string, { data: unknown; error: { code: string } | null }>) {
  const chiamate: Chiamata[] = []
  const db = {
    from(vista: string) {
      const catena: Record<string, unknown> = {}
      const proxy: unknown = new Proxy(catena, {
        get(_t, metodo: string) {
          if (metodo === 'then') {
            const r = risposte[vista] ?? { data: [], error: null }
            return (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok)
          }
          return (...args: unknown[]) => {
            chiamate.push({ vista, metodo, args })
            return proxy
          }
        },
      })
      return proxy
    },
  }
  return { db: db as never, chiamate }
}

const OGGI = new Date('2026-10-25T10:00:00Z')

const NUMERI = [
  { media_id: '9001', shortcode: 'A', giorno: '2026-10-10', views: 5000, reel: true, media_type: 'VIDEO' },
  { media_id: '9002', shortcode: 'B', giorno: '2026-10-08', views: 900, reel: false, media_type: 'IMAGE' },
]
const POST = [
  { shortcode: 'A', didascalia: 'Una didascalia 😀' },
  { shortcode: 'B', didascalia: 'Le quinte del workshop' },
]
const CONTENUTI = [
  { id: 'c1', nome: 'Reel sera', stato: 'posted', reel_type: 'education', formato: null, view_count: 5000, view_count_da_instagram: true, instagram_shortcode: 'A' },
]

const di = (c: Chiamata[], vista: string, metodo: string) => c.filter((x) => x.vista === vista && x.metodo === metodo).map((x) => x.args)

const RISPOSTE = {
  v_instagram_numeri: { data: NUMERI, error: null },
  instagram_contenuti: { data: POST, error: null },
  marketing_contenuti: { data: CONTENUTI, error: null },
}

describe('leggiPubblicati', () => {
  it('i post non eliminati degli ultimi 30 giorni, dal più recente, al massimo 200', async () => {
    const { db, chiamate } = dbFinto(RISPOSTE)
    const righe = await leggiPubblicati(db, FILTRI_PREDEFINITI, OGGI)
    expect(righe.map((r) => r.media_id)).toEqual(['9001', '9002'])
    expect(di(chiamate, 'v_instagram_numeri', 'eq')).toEqual([['eliminato', false]])
    expect(di(chiamate, 'v_instagram_numeri', 'gte')).toEqual([['giorno', '2026-09-25']])
    expect(di(chiamate, 'v_instagram_numeri', 'order')).toEqual([['pubblicato_il', { ascending: false }]])
    expect(di(chiamate, 'v_instagram_numeri', 'limit')).toEqual([[200]])
  })

  it('ogni post col suo contenuto del piano e l’inizio della didascalia; senza contenuto null', async () => {
    const { db, chiamate } = dbFinto(RISPOSTE)
    const righe = await leggiPubblicati(db, FILTRI_PREDEFINITI, OGGI)
    expect(righe[0]).toMatchObject({ views: 5000, nome: 'Reel sera', contenuto_id: 'c1', reel_type: 'education', didascalia_inizio: 'Una didascalia 😀' })
    expect(righe[1]).toMatchObject({ contenuto_id: null, nome: null })
    expect(di(chiamate, 'marketing_contenuti', 'in')).toEqual([['instagram_shortcode', ['A', 'B']]])
  })

  it('il periodo e il tipo diventano filtri della query', async () => {
    const caroselli = dbFinto(RISPOSTE)
    await leggiPubblicati(caroselli.db, { ...FILTRI_PREDEFINITI, periodo: 90, tipo: 'carosello' }, OGGI)
    expect(di(caroselli.chiamate, 'v_instagram_numeri', 'gte')).toEqual([['giorno', '2026-07-27']])
    expect(di(caroselli.chiamate, 'v_instagram_numeri', 'eq')).toEqual([['eliminato', false], ['media_type', 'CAROUSEL_ALBUM'], ['reel', false]])
    const reel = dbFinto(RISPOSTE)
    await leggiPubblicati(reel.db, { ...FILTRI_PREDEFINITI, tipo: 'reel' }, OGGI)
    expect(di(reel.chiamate, 'v_instagram_numeri', 'or')).toEqual([['reel.eq.true,media_type.eq.VIDEO']])
  })

  it('«Nel piano», «Non nel piano» e la ricerca nella didascalia', async () => {
    const leggi = async (f: Partial<typeof FILTRI_PREDEFINITI>) =>
      (await leggiPubblicati(dbFinto(RISPOSTE).db, { ...FILTRI_PREDEFINITI, ...f }, OGGI)).map((r) => r.media_id)
    expect(await leggi({ piano: 'nel_piano' })).toEqual(['9001'])
    expect(await leggi({ piano: 'fuori' })).toEqual(['9002'])
    expect(await leggi({ q: 'DIDASCALIA' })).toEqual(['9001'])
  })

  it('nessun post: nessuna altra lettura', async () => {
    const { db, chiamate } = dbFinto({ v_instagram_numeri: { data: [], error: null } })
    expect(await leggiPubblicati(db, FILTRI_PREDEFINITI, OGGI)).toEqual([])
    expect(chiamate.some((c) => c.vista !== 'v_instagram_numeri')).toBe(false)
  })

  it('un errore di lettura: lancia, col codice e mai il messaggio', async () => {
    const { db } = dbFinto({ v_instagram_numeri: { data: null, error: { code: '57014' } } })
    await expect(leggiPubblicati(db, FILTRI_PREDEFINITI, OGGI)).rejects.toThrow('post non letti (57014)')
  })
})
