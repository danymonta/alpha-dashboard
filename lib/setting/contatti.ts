import type { Json } from '@/lib/supabase/database.types'

/**
 * What setting_contatti() answers (20261107090000): counts and ratios from SQL. Here they
 * only get their types; the page formats them.
 */
export type ValoriContatti = {
  dm_outbound: number
  dm_inbound: number
  follow_up: number
  dm_totali: number
  conversazioni: number
  call_proposte: number
  prenotate: number
  in_target: number
  cancellate: number
  svolte: number
  no_show: number
  chiuse: number
  tasso_conversazione: number | null
  dm_per_prenotata: number | null
  quota_in_target: number | null
  show_rate: number | null
  close_rate: number | null
}

export type GiornoContatti = {
  giorno: string
  dm_outbound: number
  dm_inbound: number
  follow_up: number
  /** outbound + inbound + follow-up, as the column of the reports */
  dm_totali: number
  conversazioni: number
  call_proposte: number
  prenotate: number
  svolte: number
  chiuse: number
}

export type CalendarioContatti = {
  collegato: boolean
  dal: string | null
  ultimo_sync_il: string | null
  ultimo_esito: 'ok' | 'fallito' | null
  ultimo_errore: string | null
  eventi_letti: number | null
}

export type Contatti = {
  valori: ValoriContatti
  delta: Record<string, number | null>
  /** The most recent day first. */
  giorni: GiornoContatti[]
  calendario: CalendarioContatti | null
}

export function leggiContatti(json: Json): Contatti {
  const r = json as unknown as Omit<Contatti, 'giorni'> & { giorni: Omit<GiornoContatti, 'dm_totali'>[] }
  return {
    valori: r.valori,
    delta: r.delta ?? {},
    giorni: r.giorni.map((g) => ({ ...g, dm_totali: g.dm_outbound + g.dm_inbound + g.follow_up })).reverse(),
    calendario: r.calendario,
  }
}
