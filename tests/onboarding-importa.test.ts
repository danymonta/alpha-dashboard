import { describe, expect, it } from 'vitest'

import { mappaColonne } from '@/lib/onboarding/foglio'
import {
  abbinaRighe,
  altezzaPesoDaTesto,
  emailDaTesto,
  giornoDaTesto,
  massimaliDaTesto,
  momentoDaFoglio,
  normalizzaNome,
  opzioneDaTesto,
  risposteDaRiga,
  sceltePiuAltro,
  testiRiga,
  type ClienteAttivo,
  type RigaFoglio,
} from '@/lib/onboarding/importa'
import { DOMANDE, domanda } from '@/lib/percorso/questionario'
import { risposteForma, risposteValide } from '@/lib/validation/questionario'

/**
 * «Clienti già in percorso» (1.92.0): a row of the old Google form becomes the answers of the app, and each
 * row finds its active client. Only invented rows, names and emails: the real sheet has health data.
 */

const INTESTAZIONI = [
  'Informazioni cronologiche',
  'Indirizzo email',
  'Numero di telefono (dove ti darò supporto 24/7) (Telegram)',
  'Nome e Cognome',
  'Altezza / Peso (a digiuno)',
  'Data di nascita',
  'Il tuo obiettivo N°1(Più specifico sei e meglio è)',
  'Occupazione (che lavoro fai, studente etc..)',
  'Da quanto tempo ti alleni (e in quali sport)',
  'Quanti giorni a settimana puoi dedicare all’allenamento?',
  'Hai infortuni / problematiche fisiche particolari da indicare?',
  'Cosa ti ha spinto a farti seguire da me?',
  'Cosa ti piacerebbe ottenere nei prossimi 3-6 mesi?',
  'Di quale attrezzatura disponi per fare esercizio?',
  'Massimo numero di ripetizioni nei seguenti esercizi: piegamenti, trazioni, dip',
  'Esercizi su cui hai maggiore difficoltà ed esercizi su cui invece hai minore difficoltà',
  'Ti senti pronto e motivato?',
  'Quanto ore dormi al giorno circa?',
  'Quanto reputi importante la tecnica nei tuoi allenamenti?',
  'Sei seguito sul piano alimentare?',
  'Organizzi la tua giornata solitamente?',
  'Qual è il tuo livello attuale di attività fisica?',
  'Hai idea di come si mangia bene?',
  'Quali cattive abidutini hai',
  'Cosa vorrebbe dire per te avere successo con questo programma di allenamento?',
  'Quanto tempo puoi dedicare all’allenamento per ogni giorno che hai indicato?',
  'Vuoi aggiungere qualcosa di rilevante?',
  'Su quale aspetto senti il bisogno di maggior assistenza e guida? Puoi scegliere piú di 1',
  'Data Inizio Percorso',
  'Cliente Attivo/Non attivo',
  'Pagamento',
  'Numero del rinnovo',
  'Somma €',
  'Note',
]

const RIGA = [
  '02/03/2026 18.04.12',
  'Prova.Inventata@Example.test',
  '+39 333 000 0000',
  'Paolo Inventato',
  '180 / 75,5',
  '21/03/1996',
  'Fare 10 trazioni',
  'Impiegato',
  'Due anni di palestra',
  '4',
  'Nessuno',
  'I contenuti',
  'Più forza',
  'Sbarra, elastici',
  'Piegamenti: 20, Trazioni: 3, Dip: 8',
  'Le trazioni',
  'Sì, sono pronto a spaccare il mondo!',
  '7',
  'Molto',
  'No, mi affido a voi!',
  'Lavoro 9-18',
  'Attivo (meno di 5h a settimana di attività fisica e/o circa 10.000 passi al giorno)',
  'Abbastanza',
  'Bere alcol, Abuso di stimolanti (caffeina, redbull, monster), Troppi dolci',
  'Sentirmi sicuro',
  'Tra mezz’ora e un’ora',
  'Niente da aggiungere',
  'Alimentazione',
  '05/03/2026',
  'Attivo',
  'Pagato',
  '1',
  '1000',
  'Nota del team',
]

describe('dai testi del vecchio modulo alle risposte dell’app', () => {
  it('momenti, giorni, email e nomi', () => {
    expect(momentoDaFoglio('02/03/2026 18.04.12')).toBe('2026-03-02T17:04:12.000Z')
    expect(momentoDaFoglio('2/7/2026 8:05:00')).toBe('2026-07-02T06:05:00.000Z')
    expect(momentoDaFoglio('31/02/2026 10.00.00')).toBeNull()
    expect(giornoDaTesto('21/3/1996')).toBe('1996-03-21')
    expect(giornoDaTesto('1996-03-21')).toBe('1996-03-21')
    expect(giornoDaTesto('marzo 96')).toBeNull()
    expect(emailDaTesto(' Prova@Example.TEST ')).toBe('prova@example.test')
    expect(emailDaTesto('non è una email')).toBeNull()
    expect(normalizzaNome("  D'Angelo  Niccolò ")).toBe('d angelo niccolo')
  })

  it('altezza e peso solo con due numeri nei loro limiti, in qualsiasi ordine', () => {
    expect(altezzaPesoDaTesto('180 / 75,5')).toEqual({ altezza: 180, peso: 75.5 })
    expect(altezzaPesoDaTesto('1,78 m 72 kg')).toEqual({ altezza: 178, peso: 72 })
    expect(altezzaPesoDaTesto('72kg 175cm')).toEqual({ altezza: 175, peso: 72 })
    expect(altezzaPesoDaTesto('circa 80 kg')).toBeNull()
    expect(altezzaPesoDaTesto('500 / 900')).toBeNull()
  })

  it('i massimali solo con tre numeri', () => {
    expect(massimaliDaTesto('Piegamenti: 20, Trazioni: 3, Dip: 8')).toEqual({ piegamenti: 20, trazioni: 3, dip: 8 })
    expect(massimaliDaTesto('15 2 10')).toEqual({ piegamenti: 15, trazioni: 2, dip: 10 })
    expect(massimaliDaTesto('dip 4, piegamenti 30, trazioni 0')).toEqual({ piegamenti: 30, trazioni: 0, dip: 4 })
    expect(massimaliDaTesto('non lo so')).toBeNull()
    expect(massimaliDaTesto('20 e 3')).toBeNull()
  })

  it('una scelta solo quando il testo è l’etichetta di un’opzione', () => {
    const livello = domanda(DOMANDE, 'livello_attivita')!
    if (livello.tipo !== 'scelta') throw new Error('tipo')
    expect(opzioneDaTesto(livello.opzioni, 'Molto attivo (più di 5h a settimana)')?.valore).toBe('molto_attivo')
    expect(opzioneDaTesto(livello.opzioni, 'Attivo')?.valore).toBe('attivo')
    expect(opzioneDaTesto(livello.opzioni, 'Sedentaio (meno di 2h)')).toBeNull()
  })

  it('le scelte multiple tra le virgole delle etichette, e il resto in «Altro»', () => {
    const abitudini = domanda(DOMANDE, 'cattive_abitudini')!
    if (abitudini.tipo !== 'abitudini') throw new Error('tipo')
    expect(sceltePiuAltro(abitudini.opzioni, 'Bere alcol, Abuso di stimolanti (caffeina, redbull, monster), Troppi dolci')).toEqual({
      scelte: ['alcol', 'stimolanti'],
      altro: 'Troppi dolci',
    })
    expect(sceltePiuAltro(abitudini.opzioni, 'Nessuna')).toEqual({ scelte: [], altro: 'Nessuna' })
  })

  it('una riga intera diventa risposte valide, e quello che non si legge va nelle note', () => {
    const mappa = mappaColonne(INTESTAZIONI)
    const testi = testiRiga(RIGA, mappa)
    expect(testi.data_inizio).toBe('05/03/2026')
    const r = risposteDaRiga(testi, DOMANDE)
    expect(risposteForma(r)).toBe(true)
    expect(risposteValide(r, DOMANDE)).toBe(true)
    expect(r.email).toBe('prova.inventata@example.test')
    expect(r.altezza_peso).toEqual({ altezza: 180, peso: 75.5 })
    expect(r.data_nascita).toBe('1996-03-21')
    expect(r.giorni_settimana).toBe(4)
    expect(r.massimali).toEqual({ piegamenti: 20, trazioni: 3, dip: 8 })
    expect(r.pronto).toBe('si')
    expect(r.seguito_alimentazione).toBe('no')
    expect(r.livello_attivita).toBe('attivo')
    expect(r.cattive_abitudini).toEqual({ scelte: ['alcol', 'stimolanti'], altro: 'Troppi dolci' })
    // «Tra mezz’ora e un’ora» is no label of the app: no answer, and the words go in the notes
    expect(r.minuti_giorno).toBeUndefined()
    expect(r.note).toContain('Niente da aggiungere')
    expect(r.note).toContain('Dal vecchio modulo, Quanto tempo puoi dedicare all’allenamento per ogni giorno che hai indicato?: Tra mezz’ora e un’ora')
    // the team's columns and AB are never answers
    expect(JSON.stringify(r)).not.toContain('Nota del team')
    expect(JSON.stringify(r)).not.toContain('Alimentazione')
  })

  it('un testo più lungo del limite si taglia', () => {
    const r = risposteDaRiga({ obiettivo_principale: 'x'.repeat(2500) }, DOMANDE)
    expect((r.obiettivo_principale as string).length).toBe(2000)
  })
})

describe('quale cliente è una riga', () => {
  const clienti: ClienteAttivo[] = [
    { id: 'c1', nome: 'Paolo', cognome: 'Inventato', email: null },
    { id: 'c2', nome: 'Luca', cognome: 'Finto', email: 'luca.finto@example.test' },
    { id: 'c3', nome: 'Marco', cognome: 'Doppio', email: null },
    { id: 'c4', nome: 'Marco', cognome: 'Doppio', email: null },
    { id: 'c5', nome: 'Nessuna', cognome: 'Riga', email: null },
  ]
  const righe: RigaFoglio[] = [
    { indice: 2, momento: '2026-01-10T10:00:00.000Z', email: 'altra@example.test', nome: 'Inventato Paolo' },
    { indice: 3, momento: '2026-02-10T10:00:00.000Z', email: 'paolo@example.test', nome: 'Paolo  Inventato' },
    { indice: 4, momento: '2026-01-01T10:00:00.000Z', email: 'luca.finto@example.test', nome: 'Luca F.' },
    { indice: 5, momento: '2026-01-01T10:00:00.000Z', email: null, nome: 'Marco Doppio' },
    { indice: 6, momento: null, email: null, nome: 'Sconosciuto Qualunque' },
  ]

  it('per email, poi per nome anche invertito; vince la riga più recente; un nome di due clienti si salta', () => {
    const esito = abbinaRighe(righe, clienti)
    expect(esito.abbinati.sort((a, b) => a.clientId.localeCompare(b.clientId))).toEqual([
      { clientId: 'c1', indice: 3, perEmail: false },
      { clientId: 'c2', indice: 4, perEmail: true },
    ])
    expect(esito.superate).toBe(1)
    expect(esito.nonAbbinate).toBe(2)
    expect(esito.senzaRiga.sort()).toEqual(['c3', 'c4', 'c5'])
  })
})
