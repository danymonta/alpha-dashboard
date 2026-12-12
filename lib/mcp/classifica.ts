import 'server-only'

import type { EsitoStrumento } from './contenuti'
import type { ContestoMcp } from './contesto'
import type { AggiornaClassificaInput, LeggiClassificaInput } from './schemi-classifica'

/**
 * What the MCP tools on the students' leaderboard do (1.93.0, CLAUDE.md
 * section 34). Both go through ctx.db, the admin's own OAuth token: the filter
 * admits classifica_mensile in GET and rpc/classifica_aggiorna in POST, RLS
 * and the restrictive policies decide. The excluded CoachPlus clients
 * (classifica_esclusi) are skipped by the database; Claude never reads them.
 */

type Errore = { code?: string; message?: string } | null

function rifiuto(errore: NonNullable<Errore>): EsitoStrumento {
  // the function's own words (22023: a field out of the list, a duplicate, a month that is not valid)
  if (errore.code === '22023' && errore.message) return { ok: false, messaggio: errore.message }
  if (errore.code === '42501') return { ok: false, messaggio: 'La classifica la aggiorna e la legge solo l’admin.' }
  throw new Error(`classifica: ${errore.code ?? 'errore'}`)
}

export async function aggiornaClassifica(input: AggiornaClassificaInput, ctx: ContestoMcp): Promise<EsitoStrumento> {
  const { data, error } = await ctx.db.rpc('classifica_aggiorna', { p_mese: input.mese, p_righe: input.allievi })
  if (error) return rifiuto(error)
  const r = (data ?? {}) as { salvate?: number; escluse?: number; aggiornato_il?: string }
  const salvate = r.salvate ?? 0
  const escluse = r.escluse ?? 0
  return {
    ok: true,
    esito: 'salvata',
    dati: {
      mese: input.mese,
      salvate,
      escluse,
      aggiornato_il: r.aggiornato_il ?? null,
      nota:
        `La classifica di ${input.mese} ora ha ${salvate} allievi: quella di prima è stata sostituita.` +
        (escluse > 0 ? ` ${escluse} della lista sono tra gli esclusi (account di prova, team, chi ha chiesto di non comparire) e non sono stati salvati.` : ''),
    },
  }
}

export async function leggiClassifica(input: LeggiClassificaInput, ctx: ContestoMcp): Promise<EsitoStrumento> {
  const { data, error } = await ctx.db
    .from('classifica_mensile')
    .select('coachplus_client_id, nome_visualizzato, allenamenti, tracciamenti, questionari, settimane_complete, punti, aggiornato_il')
    .eq('mese', `${input.mese}-01`)
    .order('punti', { ascending: false })
    .order('nome_visualizzato')
    .limit(1000)
  if (error) return rifiuto(error)
  const righe = data ?? []
  return {
    ok: true,
    dati: {
      mese: input.mese,
      allievi: righe.length,
      aggiornato_il: righe.reduce<string | null>((max, r) => (max === null || r.aggiornato_il > max ? r.aggiornato_il : max), null),
      classifica: righe.map((r, i) => ({
        posizione: i + 1,
        coachplus_client_id: r.coachplus_client_id,
        nome_visualizzato: r.nome_visualizzato,
        allenamenti: r.allenamenti,
        tracciamenti: r.tracciamenti,
        questionari: r.questionari,
        settimane_complete: r.settimane_complete,
        punti: Number(r.punti),
      })),
      ...(righe.length === 0 ? { nota: `Nessuna classifica salvata per ${input.mese}.` } : {}),
    },
  }
}
