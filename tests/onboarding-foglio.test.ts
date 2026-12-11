import { generateKeyPairSync, createVerify } from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { rigaDi } from '@/lib/google/fogli'
import { asserzione, leggiChiave } from '@/lib/google/service-account'
import {
  colonneDellApp,
  giornoFoglio,
  intervalliRiga,
  lettera,
  mappaColonne,
  momentoFoglio,
  normalizzaIntestazione,
  rigaFoglio,
  testoSicuro,
  type ColonnaExtra,
} from '@/lib/onboarding/foglio'
import { lavoraFoglio } from '@/lib/percorso/foglio-lavoro'
import { FRASI_FOGLIO } from '@/lib/percorso/frasi-foglio'
import type { Risposte } from '@/lib/validation/questionario'

/**
 * The onboarding sheet (1.82.0, release C): the row as the columns of Dany's Google form, the
 * signed assertion of the service account, and the queue at work against a fake Google (token
 * and Sheets API) and a fake database: a new row, the same row rewritten, a clear, the errors.
 */

const RISPOSTE: Risposte = {
  email: 'mario@example.test',
  telefono: '+39 333 123 4567',
  nome_cognome: 'Mario Prova',
  altezza_peso: { altezza: 178, peso: 72.5 },
  data_nascita: '1996-03-21',
  obiettivo_principale: '=SOMMA(A1)',
  occupazione: 'Impiegato',
  storia_allenamento: 'Due anni di palestra',
  livello_attivita: 'attivo',
  importanza_tecnica: 'Molto',
  seguito_alimentazione: 'no',
  conoscenza_alimentazione: 'Un po',
  giorni_settimana: 4,
  minuti_giorno: '40_60',
  ore_sonno: '7',
  organizzazione_giornata: 'Lavoro 9-18',
  infortuni: 'Nessuno',
  cattive_abitudini: { scelte: ['alcol', 'altre_sostanze'], altro: 'Troppi dolci' },
  successo: 'Sentirmi sicuro',
  perche_noi: 'I risultati',
  obiettivi_3_6_mesi: '10 trazioni',
  attrezzatura: 'Sbarra',
  massimali: { piegamenti: 20, trazioni: 'non_lo_so', dip: 5 },
  esercizi_difficolta: 'Le trazioni',
  pronto: 'si',
  note: null,
}

describe('la riga del foglio', () => {
  it('ha le 29 colonne A-AC del Google Form, nel loro ordine e col loro formato', () => {
    const riga = rigaFoglio(RISPOSTE, '2026-11-13T14:04:12Z', '2026-11-20')
    expect(riga).toHaveLength(29)
    expect(riga[0]).toBe('13/11/2026 15.04.12') // A, ora di Roma
    expect(riga[1]).toBe('mario@example.test')
    expect(riga[2]).toBe("'+39 333 123 4567") // il «+» non diventa una formula
    expect(riga[3]).toBe('Mario Prova')
    expect(riga[4]).toBe('178 cm / 72,5 kg')
    expect(riga[5]).toBe('21/03/1996')
    expect(riga[6]).toBe("'=SOMMA(A1)") // mai una formula
    expect(riga[9]).toBe(4) // J
    expect(riga[14]).toBe('Piegamenti: 20, Trazioni: non lo so, Dip: 5') // O
    expect(riga[16]).toBe('Sì, sono pronto a spaccare il mondo!') // Q
    expect(riga[19]).toBe('No, mi affido a voi!') // T
    expect(riga[21]).toMatch(/^Attivo \(meno di 5h/) // V, con le parole tra parentesi del modulo
    expect(riga[23]).toBe('Bere alcol, Altre sostanze, Altro: Troppi dolci') // X
    expect(riga[25]).toBe('40-60 minuti') // Z
    expect(riga[26]).toBe('') // AA, facoltativa
    expect(riga[27]).toBe('20/11/2026') // AB
    expect(riga[28]).toBe('Attivo') // AC
  })

  it('testi, giorni e momenti', () => {
    expect(testoSicuro('-5 kg')).toBe("'-5 kg")
    expect(testoSicuro('@mario')).toBe("'@mario")
    expect(testoSicuro('ciao\r\nmondo ')).toBe('ciao\nmondo')
    expect(giornoFoglio(null)).toBe('')
    expect(giornoFoglio('2026-01-05')).toBe('05/01/2026')
    expect(momentoFoglio('2026-07-01T06:00:00Z')).toBe('01/07/2026 08.00.00')
    expect(rigaDi("'Risposte del modulo'!A92:AH92")).toBe(92)
    expect(rigaDi('nulla')).toBeNull()
  })
})

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const CHIAVE = JSON.stringify({ client_email: 'alpha-foglio@progetto.iam.gserviceaccount.com', private_key: PEM })

describe('il service account', () => {
  it('legge solo una chiave ben fatta', () => {
    expect(leggiChiave(CHIAVE)?.client_email).toBe('alpha-foglio@progetto.iam.gserviceaccount.com')
    expect(leggiChiave('{}')).toBeNull()
    expect(leggiChiave('non json')).toBeNull()
    expect(leggiChiave(null)).toBeNull()
  })

  it('firma un JWT RS256 con scope spreadsheets, valido un’ora', () => {
    const jwt = asserzione(leggiChiave(CHIAVE)!, Date.UTC(2026, 10, 13, 12))
    const [testa, corpo, firma] = jwt.split('.')
    expect(JSON.parse(Buffer.from(testa, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' })
    const claims = JSON.parse(Buffer.from(corpo, 'base64url').toString())
    expect(claims.scope).toBe('https://www.googleapis.com/auth/spreadsheets')
    expect(claims.exp - claims.iat).toBe(3600)
    expect(createVerify('RSA-SHA256').update(`${testa}.${corpo}`).verify(publicKey, Buffer.from(firma, 'base64url'))).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// The queue at work: a fake Google and a fake database
// ---------------------------------------------------------------------------
type Chiamata = { metodo: string; percorso: string; corpo: unknown }
let server: Server
let base = ''
const chiamate: Chiamata[] = []
let colonnaAH: string[] = []
let intestazioni: string[] = []
let rifiutaToken = false
let permessoNegato = false

async function leggiCorpo(req: IncomingMessage): Promise<string> {
  let s = ''
  for await (const c of req) s += c
  return s
}

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const corpoTesto = await leggiCorpo(req)
    const url = req.url ?? ''
    let corpo: unknown = corpoTesto
    try {
      corpo = JSON.parse(corpoTesto)
    } catch {
      // the token request is form-encoded
    }
    chiamate.push({ metodo: req.method ?? '', percorso: decodeURIComponent(url), corpo })
    res.setHeader('content-type', 'application/json')
    if (url === '/token') {
      if (rifiutaToken) {
        res.statusCode = 400
        res.end('{"error":"invalid_grant"}')
        return
      }
      res.end(JSON.stringify({ access_token: 'token-finto', expires_in: 3600 }))
      return
    }
    if (permessoNegato) {
      res.statusCode = 403
      res.end('{}')
      return
    }
    if (url.includes(':append')) {
      res.end(JSON.stringify({ updates: { updatedRange: `'Risposte del modulo'!A${colonnaAH.length + 1}:AH${colonnaAH.length + 1}` } }))
      return
    }
    if (req.method === 'GET' && url.includes('majorDimension=ROWS')) {
      res.end(JSON.stringify(intestazioni.length > 0 ? { values: [intestazioni] } : {}))
      return
    }
    if (req.method === 'GET') {
      res.end(JSON.stringify({ values: [colonnaAH] }))
      return
    }
    res.end('{}')
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

type Lavoro = { client_id: string; rif: string; azione: 'scrivi' | 'svuota'; risposte: unknown; inviato_il: string | null; data_inizio: string | null }

function dbFinto(opz: { chiave?: string | null; lavori: Lavoro[]; domande?: Record<string, unknown>[] }) {
  const esiti: Record<string, unknown>[] = []
  const errori: string[] = []
  const db = {
    rpc: async (nome: string, args: Record<string, unknown>) => {
      if (nome === 'google_chiave') return { data: opz.chiave ?? null, error: null }
      if (nome === 'onboarding_foglio_prendi') {
        return { data: { foglio_id: 'foglio-di-prova-1234567890', scheda: 'Risposte del modulo', lavori: opz.lavori }, error: null }
      }
      if (nome === 'onboarding_foglio_esito') {
        esiti.push(args)
        return { data: null, error: null }
      }
      if (nome === 'google_segna_errore') {
        errori.push(String(args.p_errore))
        return { data: null, error: null }
      }
      throw new Error(`rpc inattesa ${nome}`)
    },
    from: (tabella: string) =>
      tabella === 'onboarding_domande'
        ? { select: async () => ({ data: opz.domande ?? [], error: null }) }
        : { select: () => ({ in: async () => ({ count: opz.lavori.length, error: null }) }) },
  }
  return { db: db as never, esiti, errori }
}

const basi = () => ({ token: `${base}/token`, fogli: `${base}/v4` })

/** The value of one cell («AI3») among the ranges written («'Risposte del modulo'!AH3:AJ3»). */
function indiceColonna(l: string): number {
  return [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
}
function valoreCella(dati: { range: string; values: unknown[][] }[], cella: string): unknown {
  const [, col, riga] = /^([A-Z]+)(\d+)$/.exec(cella)!
  for (const d of dati) {
    const m = /!([A-Z]+)(\d+)(?::([A-Z]+)\d+)?$/.exec(d.range)
    if (!m || m[2] !== riga) continue
    const da = indiceColonna(m[1])
    const a = m[3] ? indiceColonna(m[3]) : da
    const i = indiceColonna(col)
    if (i >= da && i <= a) return d.values[0]?.[i - da]
  }
  return undefined
}

/** The headings of Dany's sheet (row 1 of «Risposte del modulo»), 34 columns A to AH. */
const INTESTAZIONI_DANY = [
  'Informazioni cronologiche',
  'Indirizzo email',
  'Numero di telefono (dove ti darò supporto 24/7) (Telegram)',
  'Nome e Cognome',
  'Altezza / Peso (a digiuno)',
  'Data di nascita',
  'Il tuo obiettivo N°1(Più specifico sei e meglio è)',
  'Occupazione (che lavoro fai, studente etc..)',
  'Da quanto tempo ti alleni (e in quali sport)',
  'Quanti giorni a settimana puoi dedicare all\'allenamento?',
  'Hai infortuni / problematiche fisiche particolari da indicare?',
  'Cosa ti ha spinto a farti seguire da me?',
  'Cosa ti piacerebbe ottenere nei prossimi 3-6 mesi? (obiettivi di forza specifici, risultati estetici specifici, etc)',
  'Di quale attrezzatura disponi per fare esercizio? (mandami una foto anche su telegram)',
  'Massimo numero di ripetizioni nei seguenti esercizi: piegamenti, trazioni, dip',
  'Esercizi su cui hai maggiore difficoltà ed esercizi su cui invece hai minore difficoltà (se hai una vecchia scheda mandamela su telegram)',
  'Ti senti pronto e motivato?',
  'Quanto ore dormi al giorno circa?',
  'Quanto reputi importante la tecnica nei tuoi allenamenti?',
  'Sei seguito sul piano alimentare? (se sì mandami il piano su telegram)',
  'Organizzi la tua giornata solitamente? (Se sì, come strutturi i tuoi impegni principali?)',
  'Qual è il tuo livello attuale di attività fisica?',
  'Hai idea di come si mangia bene?',
  'Quali cattive abidutini hai (tra quelle elencate)',
  'Cosa vorrebbe dire per te avere successo con questo programma di allenamento? (scrivilo come una frase)',
  'Quanto tempo puoi dedicare all\'allenamento per ogni giorno che hai indicato?',
  'Vuoi aggiungere qualcosa di rilevante (sulla tua situazione o motivazione)?',
  'Su quale aspetto senti il bisogno di maggior assistenza e guida? Puoi scegliere piú di 1',
  'Data Inizio Percorso',
  'Cliente Attivo/Non attivo',
  'Pagamento',
  'Numero del rinnovo',
  'Somma €',
  'Note',
]

const DOMANDA_AB: ColonnaExtra = {
  colonna: 34,
  lettera: 'AI',
  intestazione: 'Su quale aspetto senti il bisogno di maggior assistenza e guida?',
  domanda: { chiave: 'assistenza_a1', schermata: 4, tipo: 'testo', testo: 'Su quale aspetto senti il bisogno di maggior assistenza e guida?' },
  chiave: 'assistenza_a1',
}

describe('le colonne dalle intestazioni della riga 1 (1.92.0)', () => {
  it('normalizza le intestazioni', () => {
    expect(normalizzaIntestazione('  Quanto ore DORMI al giorno circa? ')).toBe('quanto ore dormi al giorno circa')
    expect(normalizzaIntestazione('Qual è il tuo livello')).toBe('qual e il tuo livello')
  })

  it('sul foglio di Dany: le risposte A-AA, la data in AC, «Attivo» in AD, il codice in AI; mai AB e le colonne del team', () => {
    const m = mappaColonne(INTESTAZIONI_DANY)
    expect(m.storica).toBe(false)
    expect(m.campi.momento).toBe(0)
    expect(m.campi.email).toBe(1)
    expect(m.campi.note).toBe(26)
    expect(m.campi.ore_sonno).toBe(17)
    expect(m.campi.cattive_abitudini).toBe(23)
    expect(m.campi.successo).toBe(24)
    expect(m.campi.data_inizio).toBe(28)
    expect(m.campi.attivo).toBe(29)
    expect(m.rif).toBe(34)
    expect(m.intestazioni).toEqual([{ colonna: 34, valore: 'ID Alpha (non modificare)' }])
    const app = colonneDellApp(m)
    for (const team of [27, 30, 31, 32, 33]) expect(app).not.toContain(team)
    expect(intervalliRiga(app, 5)).toEqual(['A5:AA5', 'AC5:AD5', 'AI5'])
  })

  it('una domanda aggiunta con il testo di AB va in AB, trovata per testo', () => {
    const m = mappaColonne(INTESTAZIONI_DANY, [DOMANDA_AB])
    expect(m.extra.get('assistenza_a1')).toBe(27)
    expect(m.rif).toBe(34)
    expect(m.intestazioni).toEqual([{ colonna: 34, valore: 'ID Alpha (non modificare)' }])
  })

  it('con le colonne in un altro ordine trova ogni campo, e il codice dove è già scritto', () => {
    const mescolate = [...INTESTAZIONI_DANY].reverse()
    mescolate.splice(3, 0, 'ID Alpha (non modificare)')
    const m = mappaColonne(mescolate)
    expect(mescolate[m.campi.email!]).toBe('Indirizzo email')
    expect(mescolate[m.campi.data_inizio!]).toBe('Data Inizio Percorso')
    expect(mescolate[m.campi.minuti_giorno!]).toMatch(/^Quanto tempo puoi dedicare/)
    expect(m.rif).toBe(3)
    expect(m.intestazioni).toEqual([])
    expect(Object.keys(m.campi)).toHaveLength(29)
  })

  it('un campo senza la sua colonna non si scrive', () => {
    const m = mappaColonne(['Informazioni cronologiche', 'Indirizzo email', 'Note'])
    expect(m.campi).toEqual({ momento: 0, email: 1 })
    expect(m.rif).toBe(3)
  })

  it('con la riga 1 vuota resta la disposizione di prima: A-AC e il codice in AH', () => {
    const m = mappaColonne([])
    expect(m.storica).toBe(true)
    expect(m.campi.momento).toBe(0)
    expect(m.campi.attivo).toBe(28)
    expect(m.rif).toBe(33)
    expect(lettera(m.rif)).toBe('AH')
    expect(intervalliRiga(colonneDellApp(m), 2)).toEqual(['A2:AC2', 'AH2'])
  })
})

describe('la coda del foglio', () => {
  it('una riga nuova: append A-AH con le colonne del team vuote e il codice in AH, e l’intestazione di AH', async () => {
    chiamate.length = 0
    colonnaAH = ['', '', '']
    intestazioni = []
    rifiutaToken = false
    permessoNegato = false
    const { db, esiti } = dbFinto({
      chiave: CHIAVE,
      lavori: [{ client_id: 'c1', rif: 'rif-uno', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T14:04:12Z', data_inizio: null }],
    })
    const esito = await lavoraFoglio(db, { basi: basi() })
    expect(esito).toMatchObject({ scritte: 1, svuotate: 0, errori: 0 })
    const append = chiamate.find((c) => c.percorso.includes(':append'))!
    expect(append.percorso).toContain("'Risposte del modulo'!A:AH")
    const valori = (append.corpo as { values: unknown[][] }).values[0]
    expect(valori).toHaveLength(34)
    expect(valori.slice(29, 33)).toEqual(['', '', '', ''])
    expect(valori[33]).toBe('rif-uno')
    const intestazione = chiamate.find((c) => c.percorso.endsWith('values:batchUpdate'))!
    expect(JSON.stringify(intestazione.corpo)).toContain('ID Alpha (non modificare)')
    expect(esiti[0]).toMatchObject({ p_client: 'c1', p_azione: 'scrivi', p_riga: 4, p_errore: null })
  })

  it('la stessa riga si riscrive, mai le colonne AD-AG del team', async () => {
    chiamate.length = 0
    colonnaAH = ['ID Alpha (non modificare)', '', 'rif-uno']
    intestazioni = []
    const { db, esiti } = dbFinto({
      chiave: CHIAVE,
      lavori: [{ client_id: 'c1', rif: 'rif-uno', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T14:04:12Z', data_inizio: null }],
    })
    await lavoraFoglio(db, { basi: basi() })
    expect(chiamate.some((c) => c.percorso.includes(':append'))).toBe(false)
    const scrittura = chiamate.find((c) => c.percorso.endsWith('values:batchUpdate'))!
    const intervalli = (scrittura.corpo as { data: { range: string }[] }).data.map((d) => d.range)
    expect(intervalli).toEqual(["'Risposte del modulo'!A3:AC3", "'Risposte del modulo'!AH3"])
    expect(esiti[0]).toMatchObject({ p_riga: 3, p_errore: null })
  })

  it('una domanda aggiunta da Impostazioni va nella sua colonna dopo AH, con la domanda come intestazione (1.88.0)', async () => {
    chiamate.length = 0
    colonnaAH = ['ID Alpha (non modificare)', '', 'rif-uno']
    intestazioni = []
    const { db } = dbFinto({
      chiave: CHIAVE,
      domande: [
        { chiave: 'sport_a1', tipo: 'scelte', sezione: 4, ordine: 30, testo: 'Quali sport fai?', obbligatoria: true, attiva: true,
          opzioni: [{ valore: 'calcio', etichetta: 'Calcio' }, { valore: 'nuoto', etichetta: 'Nuoto' }], sistema: false, colonna: 34 },
        { chiave: 'chili_a1', tipo: 'numero', sezione: 4, ordine: 31, testo: '=Quanti chili?', obbligatoria: true, attiva: false, sistema: false, colonna: 35 },
      ],
      lavori: [
        {
          client_id: 'c1',
          rif: 'rif-uno',
          azione: 'scrivi',
          risposte: { ...RISPOSTE, sport_a1: ['calcio', 'nuoto'], chili_a1: 4.5 },
          inviato_il: '2026-11-13T14:04:12Z',
          data_inizio: null,
        },
      ],
    })
    await lavoraFoglio(db, { basi: basi() })
    const scritture = chiamate.filter((c) => c.percorso.endsWith('values:batchUpdate'))
    const dati = scritture.flatMap((c) => (c.corpo as { data: { range: string; values: unknown[][] }[] }).data)
    const cella = (r: string) => valoreCella(dati, r)
    expect(cella('AI3')).toBe('Calcio, Nuoto')
    expect(cella('AJ3')).toBe(4.5)
    expect(cella('AI1')).toBe('Quali sport fai?')
    // a heading that starts like a formula never becomes one
    expect(cella('AJ1')).toBe("'=Quanti chili?")
  })

  it('sul foglio di Dany una riga nuova scrive A-AA, AC, AD e il codice in AI, vuote AB e le colonne del team', async () => {
    chiamate.length = 0
    intestazioni = INTESTAZIONI_DANY
    colonnaAH = []
    const { db, esiti } = dbFinto({
      chiave: CHIAVE,
      lavori: [{ client_id: 'c1', rif: 'rif-uno', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T14:04:12Z', data_inizio: '2026-11-20' }],
    })
    await lavoraFoglio(db, { basi: basi() })
    // the column of the reference is read where the reference goes (AI), never AH, the team's notes
    expect(chiamate.some((c) => c.metodo === 'GET' && c.percorso.includes("'Risposte del modulo'!AI:AI"))).toBe(true)
    const append = chiamate.find((c) => c.percorso.includes(':append'))!
    expect(append.percorso).toContain("'Risposte del modulo'!A:AI")
    const valori = (append.corpo as { values: unknown[][] }).values[0]
    expect(valori).toHaveLength(35)
    expect(valori[0]).toBe('13/11/2026 15.04.12')
    expect(valori[17]).toBe('7') // R, ore di sonno
    expect(valori[27]).toBe('') // AB: nessuna domanda dell'app
    expect(valori[28]).toBe('20/11/2026') // AC, Data Inizio Percorso
    expect(valori[29]).toBe('Attivo') // AD
    expect(valori.slice(30, 34)).toEqual(['', '', '', '']) // pagamento, rinnovo, somma, note
    expect(valori[34]).toBe('rif-uno')
    const intestazione = chiamate.filter((c) => c.percorso.endsWith('values:batchUpdate')).at(-1)!
    expect((intestazione.corpo as { data: { range: string }[] }).data.map((d) => d.range)).toEqual(["'Risposte del modulo'!AI1"])
    expect(esiti[0]).toMatchObject({ p_azione: 'scrivi', p_errore: null })
  })

  it('sul foglio di Dany la riscrittura e la revoca toccano solo le colonne dell’app', async () => {
    chiamate.length = 0
    intestazioni = [...INTESTAZIONI_DANY, 'ID Alpha (non modificare)']
    colonnaAH = ['ID Alpha (non modificare)', '', '', 'rif-uno', 'rif-due']
    const { db } = dbFinto({
      chiave: CHIAVE,
      lavori: [
        { client_id: 'c1', rif: 'rif-uno', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T14:04:12Z', data_inizio: null },
        { client_id: 'c2', rif: 'rif-due', azione: 'svuota', risposte: null, inviato_il: null, data_inizio: null },
      ],
    })
    const esito = await lavoraFoglio(db, { basi: basi() })
    expect(esito).toMatchObject({ scritte: 1, svuotate: 1, errori: 0 })
    expect(chiamate.some((c) => c.percorso.includes(':append'))).toBe(false)
    const scrittura = chiamate.find((c) => c.percorso.endsWith('values:batchUpdate'))!
    const intervalli = (scrittura.corpo as { data: { range: string }[] }).data.map((d) => d.range)
    expect(intervalli).toEqual(["'Risposte del modulo'!A4:AA4", "'Risposte del modulo'!AC4:AD4", "'Risposte del modulo'!AI4"])
    const svuota = chiamate.find((c) => c.percorso.endsWith('values:batchClear'))!
    expect((svuota.corpo as { ranges: string[] }).ranges).toEqual([
      "'Risposte del modulo'!A5:AA5",
      "'Risposte del modulo'!AC5:AD5",
      "'Risposte del modulo'!AI5",
    ])
    // the heading of the reference is there already: never written again
    expect(chiamate.filter((c) => c.percorso.endsWith('values:batchUpdate'))).toHaveLength(1)
  })

  it('una revoca svuota A-AC e AH della sua riga', async () => {
    chiamate.length = 0
    colonnaAH = ['ID Alpha (non modificare)', 'rif-due']
    intestazioni = []
    const { db, esiti } = dbFinto({
      chiave: CHIAVE,
      lavori: [{ client_id: 'c2', rif: 'rif-due', azione: 'svuota', risposte: null, inviato_il: null, data_inizio: null }],
    })
    const esito = await lavoraFoglio(db, { basi: basi() })
    expect(esito.svuotate).toBe(1)
    const svuota = chiamate.find((c) => c.percorso.endsWith('values:batchClear'))!
    expect((svuota.corpo as { ranges: string[] }).ranges).toEqual(["'Risposte del modulo'!A2:AC2", "'Risposte del modulo'!AH2"])
    expect(esiti[0]).toMatchObject({ p_azione: 'svuota', p_errore: null })
  })

  it('senza chiave non chiama Google e lo dice all’admin', async () => {
    chiamate.length = 0
    const { db, errori } = dbFinto({ chiave: null, lavori: [{ client_id: 'c3', rif: 'r', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T10:00:00Z', data_inizio: null }] })
    const esito = await lavoraFoglio(db, { basi: basi() })
    expect(esito.motivo).toBe('senza_chiave')
    expect(chiamate).toHaveLength(0)
    expect(errori).toEqual([FRASI_FOGLIO.senzaChiave])
  })

  it('la chiave rifiutata e il foglio non condiviso diventano frasi, e la riga riprova più tardi', async () => {
    rifiutaToken = true
    const primo = dbFinto({ chiave: CHIAVE, lavori: [] })
    expect((await lavoraFoglio(primo.db, { basi: basi() })).motivo).toBe('chiave')
    expect(primo.errori).toEqual([FRASI_FOGLIO.chiave])

    rifiutaToken = false
    permessoNegato = true
    const secondo = dbFinto({
      chiave: CHIAVE,
      lavori: [{ client_id: 'c4', rif: 'r4', azione: 'scrivi', risposte: RISPOSTE, inviato_il: '2026-11-13T10:00:00Z', data_inizio: null }],
    })
    const esito = await lavoraFoglio(secondo.db, { basi: basi() })
    expect(esito.errori).toBe(1)
    expect(secondo.esiti[0]).toMatchObject({ p_client: 'c4', p_errore: FRASI_FOGLIO.permesso })
    permessoNegato = false
  })
})
