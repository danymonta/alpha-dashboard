/**
 * The students' leaderboard for the admin (1.97.0, Dany 22/12/2026: "dove la vedo?"): the rows of
 * classifica_mensile of a month, as the admin reads them under RLS. The points come from the database (written by
 * aggiorna_classifica); here only the order and the place, with ties sharing it like rank() in classifica_cliente().
 */

export type RigaClassificaTeam = {
  posizione: number
  nome: string
  allenamenti: number
  tracciamenti: number
  questionari: number
  settimaneComplete: number
  punti: number
}

export type RigaSalvata = {
  nome_visualizzato: string
  allenamenti: number
  tracciamenti: number
  questionari: number
  settimane_complete: number
  punti: number | string
}

/** The rows from the highest points, each with its place: equal points, equal place, then a gap (1, 1, 3). */
export function conPosizioni(righe: RigaSalvata[]): RigaClassificaTeam[] {
  const ordinate = [...righe]
    .map((r) => ({ ...r, punti: Number(r.punti) }))
    .sort((a, b) => b.punti - a.punti || a.nome_visualizzato.localeCompare(b.nome_visualizzato, 'it'))
  let posizione = 0
  return ordinate.map((r, i) => {
    if (i === 0 || r.punti !== ordinate[i - 1].punti) posizione = i + 1
    return {
      posizione,
      nome: r.nome_visualizzato,
      allenamenti: r.allenamenti,
      tracciamenti: r.tracciamenti,
      questionari: r.questionari,
      settimaneComplete: r.settimane_complete,
      punti: r.punti,
    }
  })
}
