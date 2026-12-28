import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import * as classifica from '@/lib/mcp/classifica'
import type { ContestoMcp } from '@/lib/mcp/contesto'
import { schemaMcp } from '@/lib/mcp/schema'
import { CAMPI_CLASSIFICA, aggiornaClassificaSchema, allievoClassificaSchema, leggiClassificaSchema } from '@/lib/mcp/schemi-classifica'

import { argomenti, ha, supabaseFinto, type Chiamata, type RispostaFinta } from './helpers/supabase-finto-mcp'

/**
 * The students' leaderboard (1.93.0): aggiorna_classifica and leggi_classifica.
 * Only the fields of the list pass (never weight, measures, photos, notes or
 * answers, never points), a finished week is written through classifica_aggiorna
 * with the admin's token, the read orders by points.
 */

const ALLIEVO = {
  coachplus_client_id: 101,
  nome_visualizzato: 'Stefano T.',
  previsti: 3,
  fatti: 3,
  giornalieri: 6,
}

/** A row of classifica_mensile, as the database computes it from the weeks. */
const MESE = {
  coachplus_client_id: 101,
  nome_visualizzato: 'Stefano T.',
  allenamenti: 8,
  previsti: 8,
  tracciamenti: 21,
  giorni: 28,
  settimane_complete: 4,
  settimane: 4,
  serie: 4,
}

let rispondi: (c: Chiamata) => RispostaFinta
let fake: ReturnType<typeof supabaseFinto>

beforeEach(() => {
  rispondi = () => ({ data: [] })
  fake = supabaseFinto((c) => rispondi(c))
})

const contesto = (): ContestoMcp => ({ db: fake.client as never, ruolo: 'admin', livello: 'admin', persona: 'a', sessione: 's' })

function valida(valore: unknown) {
  return schemaMcp(aggiornaClassificaSchema)['~standard'].validate(valore) as { value?: unknown; issues?: { message: string }[] }
}

describe('gli schemi della classifica', () => {
  it('accettano esattamente i campi della lista', () => {
    expect(Object.keys(allievoClassificaSchema.shape).sort()).toEqual([...CAMPI_CLASSIFICA].sort())
    expect(valida({ settimana: '2026-12-21', allievi: [ALLIEVO] }).value).toBeTruthy()
  })

  it.each(['peso', 'misure', 'foto', 'note', 'risposte', 'punti', 'serie', 'aggiornato_il'])('rifiutano il campo «%s»', (campo) => {
    const esito = valida({ settimana: '2026-12-21', allievi: [{ ...ALLIEVO, [campo]: 1 }] })
    expect(esito.issues?.[0]?.message).toMatch(/Campo non ammesso/)
  })

  it('rifiutano un campo in più accanto a settimana e allievi', () => {
    expect(valida({ settimana: '2026-12-21', allievi: [ALLIEVO], peso: 80 }).issues).toBeTruthy()
  })

  it('vogliono conteggi interi nei loro limiti, niente doppioni, un lunedì AAAA-MM-GG', () => {
    const con = (cambi: Record<string, unknown>) => valida({ settimana: '2026-12-21', allievi: [{ ...ALLIEVO, ...cambi }] })
    expect(con({ fatti: undefined }).issues).toBeTruthy()
    expect(con({ fatti: 1.5 }).issues).toBeTruthy()
    expect(con({ fatti: -1 }).issues).toBeTruthy()
    expect(con({ giornalieri: 8 }).issues).toBeTruthy()
    expect(con({ previsti: 0 }).issues).toBeTruthy()
    // the planned workouts of a week already saved can be left out: the database keeps them
    expect(con({ previsti: undefined }).value).toBeTruthy()
    expect(valida({ settimana: '2026-12-21', allievi: [ALLIEVO, ALLIEVO] }).issues?.[0]?.message).toMatch(/due volte/)
    expect(valida({ settimana: '2026-12', allievi: [ALLIEVO] }).issues).toBeTruthy()
    expect(valida({ settimana: '2026-12-21', allievi: [] }).issues).toBeTruthy()
  })

  it('dicono a Claude che ogni oggetto è chiuso', () => {
    const json = schemaMcp(aggiornaClassificaSchema)['~standard'].jsonSchema.input({ target: 'draft-07' }) as {
      additionalProperties: boolean
      properties: { allievi: { items: { additionalProperties: boolean; required: string[] } } }
    }
    expect(json.additionalProperties).toBe(false)
    expect(json.properties.allievi.items.additionalProperties).toBe(false)
    expect([...json.properties.allievi.items.required].sort()).toEqual(CAMPI_CLASSIFICA.filter((c) => c !== 'previsti').sort())
    expect(leggiClassificaSchema.safeParse({ mese: '2026-12', limite: 3 }).success).toBe(false)
  })
})

describe('aggiorna_classifica', () => {
  it('scrive la settimana con classifica_aggiorna e dice quante righe ha salvato', async () => {
    rispondi = () => ({ data: { settimana: '2026-12-21', mese: '2026-12', salvate: 1, escluse: 1, in_classifica: 1, aggiornato_il: '2026-12-12T10:00:00Z' } })
    const esito = await classifica.aggiornaClassifica({ settimana: '2026-12-21', allievi: [ALLIEVO] }, contesto())
    const c = fake.chiamate.find((x) => x.tipo === 'rpc')!
    expect(c.nome).toBe('classifica_aggiorna')
    expect(argomenti(c, 'args')?.[0]).toEqual({ p_settimana: '2026-12-21', p_righe: [ALLIEVO] })
    expect(esito).toMatchObject({ ok: true, dati: { mese: '2026-12', salvate: 1, escluse: 1, aggiornato_il: '2026-12-12T10:00:00Z' } })
    // the week is replaced by the SQL function, never deleted from here
    expect(fake.chiamate.some((x) => ha(x, 'delete'))).toBe(false)
  })

  it('le regole del database tornano con le sue parole', async () => {
    rispondi = () => ({ error: { code: '22023', message: 'Allievo 1: il campo «peso» non è ammesso nella classifica.' } })
    expect(await classifica.aggiornaClassifica({ settimana: '2026-12-21', allievi: [ALLIEVO] }, contesto())).toEqual({
      ok: false,
      messaggio: 'Allievo 1: il campo «peso» non è ammesso nella classifica.',
    })
    rispondi = () => ({ error: { code: '42501', message: 'no' } })
    expect(await classifica.aggiornaClassifica({ settimana: '2026-12-21', allievi: [ALLIEVO] }, contesto())).toMatchObject({ ok: false })
  })
})

describe('leggi_classifica', () => {
  it('legge il mese dai punti più alti, con la posizione', async () => {
    rispondi = () => ({
      data: [
        { ...MESE, punti: '430.00', aggiornato_il: '2026-12-12T10:00:00Z' },
        { ...MESE, coachplus_client_id: 102, nome_visualizzato: 'Marco R.', punti: '50.00', aggiornato_il: '2026-12-12T10:00:00Z' },
      ],
    })
    const esito = await classifica.leggiClassifica({ mese: '2026-12' }, contesto())
    const c = fake.chiamate[0]!
    expect(c.nome).toBe('classifica_mensile')
    expect(ha(c, 'eq', 'mese', '2026-12-01')).toBe(true)
    expect(ha(c, 'order', 'punti', { ascending: false })).toBe(true)
    expect(esito).toMatchObject({
      ok: true,
      dati: { allievi: 2, aggiornato_il: '2026-12-12T10:00:00Z', classifica: [{ posizione: 1, allenamenti: 8, previsti: 8, giornalieri: 21, giorni: 28, serie: 4, punti: 430 }, { posizione: 2, nome_visualizzato: 'Marco R.' }] },
    })
  })

  it('un mese senza classifica lo dice', async () => {
    expect(await classifica.leggiClassifica({ mese: '2026-11' }, contesto())).toMatchObject({ ok: true, dati: { allievi: 0, nota: 'Nessuna classifica salvata per 2026-11.' } })
  })
})
