import { describe, expect, it } from 'vitest'

import { conPosizioni } from '@/lib/classifica/team'

const riga = (nome: string, punti: number | string) => ({
  nome_visualizzato: nome,
  allenamenti: 1,
  previsti: 2,
  tracciamenti: 2,
  giorni: 7,
  settimane_complete: 0,
  settimane: 1,
  serie: 3,
  punti,
})

describe('classifica allievi del team (1.97.0)', () => {
  it('ordina dai punti più alti e a pari punti dà lo stesso posto, poi salta', () => {
    const r = conPosizioni([riga('Corrado S.', 176), riga('Stefano T.', 190), riga('Daniele D.', '190.00'), riga('Gianni V.', 155)])
    expect(r.map((x) => [x.posizione, x.nome, x.punti])).toEqual([
      [1, 'Daniele D.', 190],
      [1, 'Stefano T.', 190],
      [3, 'Corrado S.', 176],
      [4, 'Gianni V.', 155],
    ])
    expect(r[0]).toMatchObject({ allenamenti: 1, previsti: 2, tracciamenti: 2, giorni: 7, serie: 3, mia: false })
  })

  it('senza righe non c’è nessuno', () => {
    expect(conPosizioni([])).toEqual([])
  })
})
