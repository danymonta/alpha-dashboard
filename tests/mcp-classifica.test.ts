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
 * answers), the month is replaced through classifica_aggiorna with the admin's
 * token, the read orders by points.
 */

const ALLIEVO = {
  coachplus_client_id: 101,
  nome_visualizzato: 'Stefano T.',
  allenamenti: 12,
  tracciamenti: 20,
  questionari: 4,
  settimane_complete: 4,
  punti: 88.5,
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
    expect(valida({ mese: '2026-12', allievi: [ALLIEVO] }).value).toBeTruthy()
  })

  it.each(['peso', 'misure', 'foto', 'note', 'risposte', 'aggiornato_il'])('rifiutano il campo «%s»', (campo) => {
    const esito = valida({ mese: '2026-12', allievi: [{ ...ALLIEVO, [campo]: 1 }] })
    expect(esito.issues?.[0]?.message).toMatch(/Campo non ammesso/)
  })

  it('rifiutano un campo in più accanto a mese e allievi', () => {
    expect(valida({ mese: '2026-12', allievi: [ALLIEVO], peso: 80 }).issues).toBeTruthy()
  })

  it('vogliono ogni campo, interi dove sono conteggi, niente negativi, niente doppioni, un mese AAAA-MM', () => {
    const senzaPunti: Record<string, unknown> = { ...ALLIEVO }
    delete senzaPunti.punti
    expect(valida({ mese: '2026-12', allievi: [senzaPunti] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [{ ...ALLIEVO, allenamenti: 1.5 }] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [{ ...ALLIEVO, tracciamenti: -1 }] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [{ ...ALLIEVO, settimane_complete: 7 }] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [ALLIEVO, ALLIEVO] }).issues?.[0]?.message).toMatch(/due volte/)
    expect(valida({ mese: '2026-13', allievi: [ALLIEVO] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [] }).issues).toBeTruthy()
    expect(valida({ mese: '2026-12', allievi: [{ ...ALLIEVO, punti: 12.25 }] }).value).toBeTruthy()
  })

  it('dicono a Claude che ogni oggetto è chiuso', () => {
    const json = schemaMcp(aggiornaClassificaSchema)['~standard'].jsonSchema.input({ target: 'draft-07' }) as {
      additionalProperties: boolean
      properties: { allievi: { items: { additionalProperties: boolean; required: string[] } } }
    }
    expect(json.additionalProperties).toBe(false)
    expect(json.properties.allievi.items.additionalProperties).toBe(false)
    expect([...json.properties.allievi.items.required].sort()).toEqual([...CAMPI_CLASSIFICA].sort())
    expect(leggiClassificaSchema.safeParse({ mese: '2026-12', limite: 3 }).success).toBe(false)
  })
})

describe('aggiorna_classifica', () => {
  it('sostituisce il mese con classifica_aggiorna e dice quante righe ha salvato', async () => {
    rispondi = () => ({ data: { mese: '2026-12', salvate: 1, escluse: 1, aggiornato_il: '2026-12-12T10:00:00Z' } })
    const esito = await classifica.aggiornaClassifica({ mese: '2026-12', allievi: [ALLIEVO] }, contesto())
    const c = fake.chiamate.find((x) => x.tipo === 'rpc')!
    expect(c.nome).toBe('classifica_aggiorna')
    expect(argomenti(c, 'args')?.[0]).toEqual({ p_mese: '2026-12', p_righe: [ALLIEVO] })
    expect(esito).toMatchObject({ ok: true, dati: { salvate: 1, escluse: 1, aggiornato_il: '2026-12-12T10:00:00Z' } })
    // the month is replaced by the SQL function, never deleted from here
    expect(fake.chiamate.some((x) => ha(x, 'delete'))).toBe(false)
  })

  it('le regole del database tornano con le sue parole', async () => {
    rispondi = () => ({ error: { code: '22023', message: 'Allievo 1: il campo «peso» non è ammesso nella classifica.' } })
    expect(await classifica.aggiornaClassifica({ mese: '2026-12', allievi: [ALLIEVO] }, contesto())).toEqual({
      ok: false,
      messaggio: 'Allievo 1: il campo «peso» non è ammesso nella classifica.',
    })
    rispondi = () => ({ error: { code: '42501', message: 'no' } })
    expect(await classifica.aggiornaClassifica({ mese: '2026-12', allievi: [ALLIEVO] }, contesto())).toMatchObject({ ok: false })
  })
})

describe('leggi_classifica', () => {
  it('legge il mese dai punti più alti, con la posizione', async () => {
    rispondi = () => ({
      data: [
        { ...ALLIEVO, punti: '88.50', aggiornato_il: '2026-12-12T10:00:00Z' },
        { ...ALLIEVO, coachplus_client_id: 102, nome_visualizzato: 'Marco R.', punti: '50.00', aggiornato_il: '2026-12-12T10:00:00Z' },
      ],
    })
    const esito = await classifica.leggiClassifica({ mese: '2026-12' }, contesto())
    const c = fake.chiamate[0]!
    expect(c.nome).toBe('classifica_mensile')
    expect(ha(c, 'eq', 'mese', '2026-12-01')).toBe(true)
    expect(ha(c, 'order', 'punti', { ascending: false })).toBe(true)
    expect(esito).toMatchObject({
      ok: true,
      dati: { allievi: 2, aggiornato_il: '2026-12-12T10:00:00Z', classifica: [{ posizione: 1, punti: 88.5 }, { posizione: 2, nome_visualizzato: 'Marco R.' }] },
    })
  })

  it('un mese senza classifica lo dice', async () => {
    expect(await classifica.leggiClassifica({ mese: '2026-11' }, contesto())).toMatchObject({ ok: true, dati: { allievi: 0, nota: 'Nessuna classifica salvata per 2026-11.' } })
  })
})
