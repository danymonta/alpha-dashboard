import type { Json } from '@/lib/supabase/database.types'

/**
 * The trend of the business, as andamento_business() and recap_mese() answer it (27/12/2026):
 * average cash per month, active clients, churn, value of a client, and every month. All of it
 * is computed in SQL; here the JSON only gets its types.
 */
export type MeseAndamento = {
  mese: string
  cash: number
  nuovi: number
  /** Active on the first of the month. */
  attivi: number
  usciti: number
  churn: number | null
  finito: boolean
  /** The 30 days a client has to renew are over: the churn of the month no longer changes. */
  definitivo: boolean
}

export type Andamento = {
  mese: string
  media_mese: number | null
  /** How many months the average counts (12, fewer at the beginning). */
  media_mesi: number
  media_delta: number | null
  anni: { anno: number; totale: number; mesi: number; media: number | null }[]
  clienti_attivi: number
  nuovi_mese: number
  usciti_mese: number
  churn_mese: number | null
  churn_medio: number | null
  valore_cliente: number | null
  mesi: MeseAndamento[]
}

export function leggiAndamento(json: Json | undefined): Andamento | null {
  if (json === null || json === undefined || typeof json !== 'object' || Array.isArray(json)) return null
  const a = json as unknown as Andamento
  return Array.isArray(a.mesi) && Array.isArray(a.anni) ? a : null
}
