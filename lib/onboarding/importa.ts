import { istanteRoma } from '@/lib/date'
import { CAMPI_FOGLIO, type CampoFoglio, type MappaColonne } from '@/lib/onboarding/foglio'
import { domanda as trovaDomanda, type Domanda, type Opzione } from '@/lib/percorso/questionario'
import {
  ALTEZZA,
  dataValida,
  EMAIL_MAX,
  ESERCIZI_MASSIMALI,
  PESO,
  RIPETIZIONI,
  rispostaValida,
  TESTO_MAX,
  type Risposte,
} from '@/lib/validation/questionario'

/**
 * «Clienti già in percorso» (1.92.0, CLAUDE.md section 34): the rows of the old Google form on
 * Dany's sheet, read once, become the answers of the questionnaire of the app, and each row finds
 * its active client. Pure: tests/onboarding-importa.test.ts, with invented rows only (the sheet has
 * health data and nobody of us reads it). The answers never leave the server.
 */

/** A row of the sheet by field, as text (the formatted values of the sheet). */
export type TestiRiga = Partial<Record<CampoFoglio, string>>

/** The cells of a row by field, from the map of the columns (lib/onboarding/foglio.ts). */
export function testiRiga(riga: readonly string[], mappa: MappaColonne): TestiRiga {
  const fuori: TestiRiga = {}
  for (const campo of CAMPI_FOGLIO) {
    const i = mappa.campi[campo]
    if (i === undefined) continue
    const v = (riga[i] ?? '').trim()
    if (v) fuori[campo] = v
  }
  return fuori
}

/** The text of a question added by the admin found on the row (its column from the map). */
export function testiExtra(riga: readonly string[], mappa: MappaColonne): Map<string, string> {
  const fuori = new Map<string, string>()
  for (const [chiave, i] of mappa.extra) {
    const v = (riga[i] ?? '').trim()
    if (v) fuori.set(chiave, v)
  }
  return fuori
}

/**
 * «13/11/2026 15.04.12» (the form's «Informazioni cronologiche», Rome time) as an instant; «13/11/2026»
 * alone is midnight. null when it does not read.
 */
export function momentoDaFoglio(testo: string | null | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,T]+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?)?/.exec((testo ?? '').trim())
  if (!m) return null
  const giorno = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
  if (!dataValida(giorno)) return null
  const ore = Number(m[4] ?? 0)
  const minuti = Number(m[5] ?? 0)
  const secondi = Number(m[6] ?? 0)
  if (ore > 23 || minuti > 59 || secondi > 59) return null
  const iso = istanteRoma(giorno, `${String(ore).padStart(2, '0')}:${String(minuti).padStart(2, '0')}`)
  return new Date(Date.parse(iso) + secondi * 1000).toISOString()
}

/** «21/03/1996», «21-3-1996», «21.03.1996» (four digits for the year) or «1996-03-21»; null when it is not a day. */
export function giornoDaTesto(testo: string | null | undefined): string | null {
  const s = (testo ?? '').trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  const g = iso ? `${iso[1]}-${iso[2]!.padStart(2, '0')}-${iso[3]!.padStart(2, '0')}` : it ? `${it[3]}-${it[2]!.padStart(2, '0')}-${it[1]!.padStart(2, '0')}` : null
  return g && dataValida(g) ? g : null
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** The email of the form, lowercase, when it is one. */
export function emailDaTesto(testo: string | null | undefined): string | null {
  const s = (testo ?? '').trim().toLowerCase()
  return s.length <= EMAIL_MAX && EMAIL.test(s) ? s : null
}

/** A name as it is compared: lowercase, without accents, apostrophes and double spaces. */
export function normalizzaNome(v: string | null | undefined): string {
  return (v ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function numeri(testo: string): number[] {
  return [...testo.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))
}

/** «178 / 72,5», «1,78 m 72 kg», «72kg 178cm»: two numbers, a height and a weight in their ranges. */
export function altezzaPesoDaTesto(testo: string): { altezza: number; peso: number } | null {
  const n = numeri(testo)
  if (n.length !== 2) return null
  const comeAltezza = (x: number) => (x > 0 && x < 3 ? Math.round(x * 100) : Math.round(x))
  const prova = (a: number, p: number) => {
    const altezza = comeAltezza(a)
    const peso = Math.round(p * 10) / 10
    return altezza >= ALTEZZA.min && altezza <= ALTEZZA.max && peso >= PESO.min && peso <= PESO.max ? { altezza, peso } : null
  }
  return prova(n[0]!, n[1]!) ?? prova(n[1]!, n[0]!)
}

/** «Piegamenti: 20, Trazioni: 5, Dip: 10», or three numbers in the order of the question. */
export function massimaliDaTesto(testo: string): Record<(typeof ESERCIZI_MASSIMALI)[number], number> | null {
  const s = normalizzaNome(testo)
  const perNome = {
    piegamenti: /piegament\w*\D{0,12}?(\d+)/.exec(s),
    trazioni: /trazion\w*\D{0,12}?(\d+)/.exec(s),
    dip: /\bdips?\b\D{0,12}?(\d+)/.exec(s),
  }
  let valori: number[] | null = null
  if (perNome.piegamenti && perNome.trazioni && perNome.dip) {
    valori = [Number(perNome.piegamenti[1]), Number(perNome.trazioni[1]), Number(perNome.dip[1])]
  } else {
    const n = numeri(testo)
    if (n.length === 3) valori = n
  }
  if (!valori || !valori.every((v) => Number.isInteger(v) && v >= RIPETIZIONI.min && v <= RIPETIZIONI.max)) return null
  return { piegamenti: valori[0]!, trazioni: valori[1]!, dip: valori[2]! }
}

function testoOpzione(o: Opzione): string {
  return normalizzaNome(o.dettaglio ? `${o.etichetta} ${o.dettaglio}` : o.etichetta)
}

/**
 * The option whose label is the text: the label, the label with its words in brackets, or (for an option
 * with words in brackets) the text starting with the label. The longest label wins.
 */
export function opzioneDaTesto(opzioni: readonly Opzione[], testo: string): Opzione | null {
  const t = normalizzaNome(testo)
  if (!t) return null
  const candidate = opzioni.filter((o) => {
    const e = normalizzaNome(o.etichetta)
    return t === e || t === testoOpzione(o) || (o.dettaglio !== undefined && t.startsWith(`${e} `))
  })
  return candidate.sort((a, b) => b.etichetta.length - a.etichetta.length)[0] ?? null
}

/** A text normalized character by character (same length): lowercase, without accents. */
function piega(s: string): string {
  return [...s]
    .map((c) => {
      const p = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      return p.length === 1 ? p : c.toLowerCase()
    })
    .join('')
}

/**
 * The options of a multiple choice found in a text («Bere alcol, Fumo, Troppi dolci»: Google joins them with
 * commas, and a label can have commas of its own), and what is left, in the words of the text.
 */
export function sceltePiuAltro(opzioni: readonly Opzione[], testo: string): { scelte: string[]; altro: string } {
  let resto = testo
  const scelte: string[] = []
  for (const o of [...opzioni].sort((a, b) => b.etichetta.length - a.etichetta.length)) {
    const etichetta = piega(o.etichetta)
    const i = piega(resto).indexOf(etichetta)
    if (i < 0) continue
    scelte.push(o.valore)
    resto = `${resto.slice(0, i)},${resto.slice(i + etichetta.length)}`
  }
  const ordine = new Map(opzioni.map((o, i) => [o.valore, i]))
  const altro = resto
    .split(',')
    .map((x) => x.trim().replace(/^altro\s*:\s*/i, '').trim())
    .filter((x) => x && !/^[()\s.;]+$/.test(x))
    .join(', ')
  return { scelte: scelte.sort((a, b) => ordine.get(a)! - ordine.get(b)!), altro }
}

const MAX = (s: string) => s.slice(0, TESTO_MAX)

/** The keys of the questions of the form on the sheet, field by field (the four that are not answers out). */
const CHIAVI: Partial<Record<CampoFoglio, string>> = Object.fromEntries(
  CAMPI_FOGLIO.filter((c) => c !== 'momento' && c !== 'data_inizio' && c !== 'attivo').map((c) => [c, c]),
)

/**
 * The answers of the app from a row of the old form. A text is kept as it is (cut to the limit); a choice
 * only when the text is the label of an option; height and weight only when two numbers read; the date of
 * birth only when it is a day; the three maximums only when three numbers read. What does not become an
 * answer goes at the end of the notes, «Dal vecchio modulo, <domanda>: <testo>». Every answer is checked
 * against its question (the same rules as the save of the page): one that does not hold is dropped.
 */
export function risposteDaRiga(
  testi: TestiRiga,
  domande: readonly Domanda[],
  extra: ReadonlyMap<string, string> = new Map(),
): Risposte {
  const r: Record<string, unknown> = {}
  const daNote: string[] = []
  const nelleNote = (chiave: string, testo: string) => {
    const d = trovaDomanda(domande, chiave)
    daNote.push(`Dal vecchio modulo, ${d?.testo ?? chiave}: ${testo}`)
  }

  const valore = (d: Domanda, testo: string): unknown => {
    switch (d.tipo) {
      case 'testo':
        return MAX(testo)
      case 'email':
        return emailDaTesto(testo) ?? undefined
      case 'data':
        return giornoDaTesto(testo) ?? undefined
      case 'altezza_peso':
        return altezzaPesoDaTesto(testo) ?? undefined
      case 'massimali':
        return massimaliDaTesto(testo) ?? undefined
      case 'numero': {
        const n = numeri(testo)
        return n.length === 1 ? n[0] : undefined
      }
      case 'scelta': {
        // «4» or «4 giorni»: the one number is the label of an option of a numeric choice
        const n = numeri(testo)
        const o =
          opzioneDaTesto(d.opzioni, testo) ??
          (d.numerica && n.length === 1 ? (d.opzioni.find((x) => x.valore === String(n[0])) ?? null) : null)
        if (!o) return undefined
        return d.numerica ? Number(o.valore) : o.valore
      }
      case 'scelte': {
        const { scelte, altro } = sceltePiuAltro(d.opzioni, testo)
        if (altro) nelleNote(d.chiave, altro)
        return scelte.length > 0 ? scelte : undefined
      }
      case 'abitudini': {
        const { scelte, altro } = sceltePiuAltro(d.opzioni, testo)
        return { scelte, altro: altro ? MAX(altro) : null }
      }
      default:
        return undefined
    }
  }

  const metti = (chiave: string, testo: string | undefined) => {
    if (!testo) return
    const d = trovaDomanda(domande, chiave)
    if (!d) {
      nelleNote(chiave, testo)
      return
    }
    const v = valore(d, testo)
    if (v !== undefined && rispostaValida(d, v)) r[chiave] = v
    else if (d.tipo !== 'scelte') nelleNote(chiave, testo)
  }

  for (const [campo, chiave] of Object.entries(CHIAVI) as [CampoFoglio, string][]) {
    if (chiave === 'note') continue
    metti(chiave, testi[campo])
  }
  for (const [chiave, testo] of extra) metti(chiave, testo)

  const note = [testi.note ?? '', ...daNote].filter(Boolean).join('\n\n')
  if (note) {
    const d = trovaDomanda(domande, 'note')
    if (d && rispostaValida(d, MAX(note))) r.note = MAX(note)
  }
  return r as Risposte
}

// ---------------------------------------------------------------------------
// Which client a row is
// ---------------------------------------------------------------------------

export type RigaFoglio = { indice: number; momento: string | null; email: string | null; nome: string }
export type ClienteAttivo = { id: string; nome: string | null; cognome: string | null; email: string | null }
export type Abbinamento = { clientId: string; indice: number; perEmail: boolean }
export type EsitoAbbinamento = {
  abbinati: Abbinamento[]
  /** The active clients without a row of the form. */
  senzaRiga: string[]
  /** The rows that found no client (or more than one): only how many. */
  nonAbbinate: number
  /** The older rows of a client who has a more recent one. */
  superate: number
}

function chiaviNome(c: ClienteAttivo): string[] {
  const n = normalizzaNome(c.nome)
  const k = normalizzaNome(c.cognome)
  return [...new Set([`${n} ${k}`.trim(), `${k} ${n}`.trim()].filter(Boolean))]
}

/**
 * Every row of the form to its active client: by email first (the row's email is the client's), then by
 * name (the row's «Nome e Cognome» is the client's name and surname, in either order). A name that is more
 * than one client's is ambiguous and the row is left out. Several rows of one client: the most recent wins
 * (the moment of the form, then the lower row).
 */
export function abbinaRighe(righe: readonly RigaFoglio[], clienti: readonly ClienteAttivo[]): EsitoAbbinamento {
  const perEmail = new Map<string, string[]>()
  const perNome = new Map<string, string[]>()
  for (const c of clienti) {
    const e = (c.email ?? '').trim().toLowerCase()
    if (e) perEmail.set(e, [...(perEmail.get(e) ?? []), c.id])
    for (const k of chiaviNome(c)) perNome.set(k, [...new Set([...(perNome.get(k) ?? []), c.id])])
  }

  const migliore = new Map<string, { riga: RigaFoglio; perEmail: boolean }>()
  let nonAbbinate = 0
  let superate = 0
  for (const riga of righe) {
    const conEmail = riga.email ? (perEmail.get(riga.email) ?? []) : []
    let id: string | null = null
    let viaEmail = false
    if (conEmail.length === 1) {
      id = conEmail[0]!
      viaEmail = true
    } else if (conEmail.length === 0) {
      const conNome = perNome.get(normalizzaNome(riga.nome)) ?? []
      if (conNome.length === 1) id = conNome[0]!
    }
    if (!id) {
      nonAbbinate++
      continue
    }
    const prima = migliore.get(id)
    const tempo = (r: RigaFoglio) => (r.momento ? Date.parse(r.momento) : -Infinity)
    if (!prima || tempo(riga) > tempo(prima.riga) || (tempo(riga) === tempo(prima.riga) && riga.indice > prima.riga.indice)) {
      if (prima) superate++
      migliore.set(id, { riga, perEmail: viaEmail })
    } else {
      superate++
    }
  }

  const abbinati = [...migliore.entries()].map(([clientId, m]) => ({ clientId, indice: m.riga.indice, perEmail: m.perEmail }))
  const conRiga = new Set(abbinati.map((a) => a.clientId))
  return { abbinati, senzaRiga: clienti.filter((c) => !conRiga.has(c.id)).map((c) => c.id), nonAbbinate, superate }
}
