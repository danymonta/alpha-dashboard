import { describe, expect, it } from 'vitest'

import {
  medagliaDi,
  podioClassifica,
  cercaLezioni,
  chiusoPerche,
  compitiDaTesto,
  leggiCampoBase,
  leggiCampoBaseTeam,
  leggiClassifica,
  leggiModulo,
  nodiDaPassi,
  percentualeModulo,
  prossimaLezione,
  resocontoIniziale,
  schedaDa,
  testoTelegram,
} from '@/lib/percorso/campo-base'
import { checkupSchema } from '@/lib/validation/checkup'
import { lezioneSchema, moduloSchema } from '@/lib/validation/aula'

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

describe('tabs of the home base', () => {
  it('lands on the path before the launch and on Home after', () => {
    expect(schedaDa(null, false)).toBe('percorso')
    expect(schedaDa(null, true)).toBe('home')
    expect(schedaDa('aula', false)).toBe('aula')
    expect(schedaDa('nessuna', true)).toBe('home')
  })
})

describe('Aula', () => {
  it('says the progress and why a module is closed', () => {
    expect(percentualeModulo({ totali: 0, completate: 0 })).toBe(0)
    expect(percentualeModulo({ totali: 3, completate: 1 })).toBe(33)
    expect(percentualeModulo({ totali: 2, completate: 5 })).toBe(100)
    expect(chiusoPerche({ stato: 'pubblicato', aperto: true })).toBeNull()
    expect(chiusoPerche({ stato: 'pubblicato', aperto: false })).toBe('dopo_lancio')
    expect(chiusoPerche({ stato: 'prossimamente', aperto: true })).toBe('prossimamente')
    expect(chiusoPerche({ stato: 'bloccato', aperto: false })).toBe('bloccato')
  })

  it('picks the first lesson to do', () => {
    const lezione = (id: number, fatta: boolean) => ({
      id: ID(id),
      titolo: `L${id}`,
      tipo: 'testo' as const,
      obbligatoria: false,
      completataIl: fatta ? '2026-11-10T10:00:00Z' : null,
      percentuale: 0,
      corpo: null,
      youtubeId: null,
      url: null,
    })
    expect(prossimaLezione({ lezioni: [lezione(1, true), lezione(2, false)] })?.titolo).toBe('L2')
    expect(prossimaLezione({ lezioni: [lezione(1, true)] })?.titolo).toBe('L1')
    expect(prossimaLezione({ lezioni: [] })).toBeNull()
  })

  it('searches the lessons of the open modules, without accents or case', () => {
    const lezione = (id: number, titolo: string) => ({
      id: ID(id),
      titolo,
      tipo: 'video' as const,
      obbligatoria: false,
      completataIl: null,
      percentuale: 0,
      corpo: null,
      youtubeId: null,
      url: null,
    })
    const modulo = (id: number, titolo: string, aperto: boolean, lezioni: ReturnType<typeof lezione>[]) =>
      ({ id: ID(id), titolo, aperto, lezioni }) as unknown as Parameters<typeof cercaLezioni>[0][number]
    const aula = [
      modulo(1, 'Come eseguire gli esercizi', true, [lezione(11, 'Piegamenti'), lezione(12, 'Gli errori più comuni')]),
      modulo(2, 'Alimentazione', true, [lezione(21, 'Mangiare fuori')]),
      modulo(3, 'Corso privato', false, [lezione(31, 'Piegamenti avanzati')]),
    ]
    expect(cercaLezioni(aula, 'piegamenti').map((r) => r.lezione.titolo)).toEqual(['Piegamenti'])
    expect(cercaLezioni(aula, '  ERRORI piu comuni ').map((r) => r.lezione.id)).toEqual([ID(12)])
    // the module's title counts too, every word must be there
    expect(cercaLezioni(aula, 'alimentazione fuori')).toHaveLength(1)
    expect(cercaLezioni(aula, 'alimentazione piegamenti')).toHaveLength(0)
    // a closed module never shows its lessons, an empty search finds nothing
    expect(cercaLezioni(aula, 'avanzati')).toHaveLength(0)
    expect(cercaLezioni(aula, '   ')).toEqual([])
  })
})

describe('check-ups', () => {
  it('starts the recap like Dany’s model and builds the Telegram text', () => {
    expect(resocontoIniziale('Mario Rossi')).toBe('Mario, grazie della call, oggi abbiamo parlato di questo topic principale: ')
    expect(testoTelegram({ resoconto: 'Mario, grazie della call.', compiti: ['Uno', 'Due'] })).toBe(
      'Mario, grazie della call.\n\nI tuoi compiti entro la nostra prossima call:\n\n- Uno\n- Due',
    )
    expect(testoTelegram({ resoconto: null, compiti: [] })).toBe('')
  })

  it('reads the tasks one per line, at most 20 of 300 characters', () => {
    expect(compitiDaTesto('- uno\n\n2. due\n• tre\n   ')).toEqual(['uno', 'due', 'tre'])
    expect(compitiDaTesto(Array.from({ length: 30 }, (_, i) => `c${i}`).join('\n'))).toHaveLength(20)
    expect(compitiDaTesto('x'.repeat(400))[0]).toHaveLength(300)
  })

  it('the client document never carries the notes', () => {
    const doc = {
      nome: 'Mario',
      lanciato: true,
      checkup: [
        { id: ID(1), giorno: '2026-11-10', argomento: 'a', resoconto: 'r', compiti: ['c'], fathom_url: 'https://fathom.video/share/x' },
      ],
    }
    const campo = leggiCampoBase(doc)!
    expect(campo.checkup[0]).not.toHaveProperty('appunti')
    expect(campo.checkup[0]!.fathomUrl).toBe('https://fathom.video/share/x')
  })

  it('the team document has the notes, and a client in pause is only his name', () => {
    const team = leggiCampoBaseTeam({
      nome: 'Mario',
      cognome: 'Rossi',
      registrato: true,
      checkup: [{ id: ID(1), giorno: '2026-11-10', compiti: [], appunti: 'solo del team' }],
    })!
    expect(team.nomeCliente).toBe('Mario Rossi')
    expect(team.checkup[0]!.appunti).toBe('solo del team')
    const pausa = leggiCampoBaseTeam({ nome: 'Mario', cognome: 'Rossi', in_pausa: true, checkup: [{ id: ID(1) }] })!
    expect(pausa.inPausa).toBe(true)
    expect(pausa.checkup).toEqual([])
  })
})

describe('stages from the steps', () => {
  it('follows the rule of percorso_cliente()', () => {
    const nodi = nodiDaPassi([
      { nodo: 'benvenuto', stato: 'fatto', completato_il: '2026-11-01T10:00:00Z' },
      { nodo: 'preparazione', stato: 'fatto', completato_il: null },
      { nodo: 'preparazione', stato: 'disponibile', completato_il: null },
      { nodo: 'lancio', stato: 'bloccato', completato_il: null },
    ])
    expect(nodi.map((n) => [n.chiave, n.stato])).toEqual([
      ['benvenuto', 'completato'],
      ['preparazione', 'attuale'],
      ['lancio', 'futuro'],
    ])
  })
})

describe('schemas', () => {
  const base = {
    client_id: ID(1),
    id: null,
    giorno: '2026-11-10',
    fathom_url: '',
    argomento: '',
    resoconto: '',
    appunti: '',
    compiti: [],
    call_id: null,
  }

  it('a check-up wants a Fathom link or nothing, and the limits of the table', () => {
    expect(checkupSchema.safeParse(base).success).toBe(true)
    expect(checkupSchema.safeParse({ ...base, fathom_url: 'https://fathom.video/share/x' }).success).toBe(true)
    expect(checkupSchema.safeParse({ ...base, fathom_url: 'https://example.com/x' }).success).toBe(false)
    expect(checkupSchema.safeParse({ ...base, argomento: 'a'.repeat(201) }).success).toBe(false)
    expect(checkupSchema.safeParse({ ...base, compiti: Array(21).fill('c') }).success).toBe(false)
  })

  it('a video lesson wants a YouTube id, a link lesson an https address', () => {
    const lezione = { modulo_id: ID(2), titolo: 'L', ordine: 1 }
    expect(lezioneSchema.safeParse({ ...lezione, tipo: 'video', youtube: 'https://youtu.be/dQw4w9WgXcQ' }).success).toBe(true)
    expect(lezioneSchema.safeParse({ ...lezione, tipo: 'video', youtube: '' }).success).toBe(false)
    expect(lezioneSchema.safeParse({ ...lezione, tipo: 'link', url: 'http://x.it' }).success).toBe(false)
    expect(lezioneSchema.safeParse({ ...lezione, tipo: 'testo', corpo: 'ciao' }).success).toBe(true)
    expect(moduloSchema.safeParse({ titolo: 'M', icona: 'libro', ordine: 1, stato: 'pubblicato' }).success).toBe(true)
  })
})

describe('module introduction (1.91.0)', () => {
  const riga = {
    id: '00000000-0000-4000-8000-000000000091',
    titolo: 'Come eseguire gli esercizi',
    stato: 'pubblicato',
    icona: 'manubrio',
    aperto: true,
    lezioni: [],
  }

  it('reads the introduction of a module, and none when empty', () => {
    expect(leggiModulo({ ...riga, introduzione: '## Prima di guardare i video' })?.introduzione).toBe('## Prima di guardare i video')
    expect(leggiModulo({ ...riga, introduzione: '' })?.introduzione).toBeNull()
    expect(leggiModulo(riga)?.introduzione).toBeNull()
  })

  it('the module schema keeps an introduction up to 5000 characters and empties a blank one', () => {
    const modulo = { titolo: 'Esercizi', icona: 'manubrio', ordine: 6, stato: 'bozza' }
    expect(moduloSchema.safeParse({ ...modulo, introduzione: 'x'.repeat(5000) }).success).toBe(true)
    expect(moduloSchema.safeParse({ ...modulo, introduzione: 'x'.repeat(5001) }).success).toBe(false)
    const vuota = moduloSchema.safeParse({ ...modulo, introduzione: '   ' })
    expect(vuota.success && vuota.data.introduzione).toBeNull()
  })
})

describe('leaderboard (1.94.0)', () => {
  it('reads classifica_cliente() as the Community tab shows it', () => {
    const c = leggiClassifica({
      mese: '2026-12',
      aggiornato_il: '2026-12-14T06:40:00Z',
      righe: [
        { posizione: 1, nome: 'Luca R.', allenamenti: 8, previsti: 8, tracciamenti: 24, giorni: 28, settimane_complete: 4, settimane: 4, serie: 4, punti: '258.00', mia: false },
        { posizione: 2, nome: 'Stefano T.', allenamenti: 10, previsti: 12, tracciamenti: 18, giorni: 28, settimane_complete: 3, settimane: 4, serie: 2, punti: 201, mia: true },
        { posizione: 0, nome: 'Scartato', punti: 1 },
        { posizione: 3, nome: '' },
      ],
    })
    expect(c?.mese).toBe('2026-12')
    expect(c?.righe.map((r) => [r.posizione, r.nome, r.punti, r.mia])).toEqual([
      [1, 'Luca R.', 258, false],
      [2, 'Stefano T.', 201, true],
    ])
    expect(c?.righe[1]).toMatchObject({ allenamenti: 10, previsti: 12, giorni: 28, settimaneComplete: 3, settimane: 4, serie: 2 })
  })

  it('is null without a month or without rows, never raw data', () => {
    expect(leggiClassifica({ mese: null, aggiornato_il: null, righe: [] })).toBeNull()
    expect(leggiClassifica({ mese: '2026-12', righe: [] })).toBeNull()
    expect(leggiClassifica({ mese: 'dicembre', righe: [{ posizione: 1, nome: 'A' }] })).toBeNull()
    expect(leggiClassifica(null)).toBeNull()
  })

  it('the home base carries it, empty for the team', () => {
    expect(leggiCampoBase({ nome: 'Mario' })?.classifica).toBeNull()
    expect(
      leggiCampoBase({ nome: 'Mario', classifica: { mese: '2026-12', righe: [{ posizione: 1, nome: 'Mario P.', punti: 10, mia: true }] } })
        ?.classifica?.righe[0].mia,
    ).toBe(true)
  })
})

describe('leaderboard podium (1.96.0)', () => {
  const riga = (posizione: number, nome: string) => ({
    posizione, nome, allenamenti: 0, previsti: 0, tracciamenti: 0, giorni: 0, settimaneComplete: 0, settimane: 0, serie: 0, punti: 10, mia: false,
  })

  it('gold, silver and bronze for the first three places only', () => {
    expect([1, 2, 3, 4, 0].map(medagliaDi)).toEqual(['oro', 'argento', 'bronzo', null, null])
  })

  it('splits the podium from the rest, drawn 2-1-3 only with exactly first, second and third', () => {
    const p = podioClassifica([riga(1, 'A'), riga(2, 'B'), riga(3, 'C'), riga(4, 'D')])
    expect(p.podio.map((r) => r.nome)).toEqual(['A', 'B', 'C'])
    expect(p.resto.map((r) => r.nome)).toEqual(['D'])
    expect(p.classico).toBe(true)
  })

  it('ties share the medal and are not drawn 2-1-3', () => {
    const p = podioClassifica([riga(1, 'A'), riga(1, 'B'), riga(3, 'C'), riga(4, 'D')])
    expect(p.podio.map((r) => r.posizione)).toEqual([1, 1, 3])
    expect(p.classico).toBe(false)
    expect(podioClassifica([riga(1, 'A')]).classico).toBe(false)
  })
})
