import { DOMANDE, domanda, domandaDaRiga, ETICHETTE_ESERCIZI, rispostaInParole, type Domanda, type RigaDomanda } from '@/lib/percorso/questionario'
import { ESERCIZI_MASSIMALI, NON_LO_SO, type Risposte } from '@/lib/validation/questionario'

/**
 * The row of a sent questionnaire on Dany's sheet «questionario-e-mappatura-allievi», tab
 * «Risposte del modulo» (1.82.0, docs/onboarding/specifica-v7.md section 6): the columns of the
 * Google form, the columns of the team (payment, renewal, sum, notes) left alone, and a column with the
 * opaque reference that finds the row again. From 1.88.0 a question the admin adds has its own column, with
 * its words in row 1. From 1.92.0 every column is found from the headings of row 1 (mappaColonne), never
 * from its position: Dany's sheet has its own order. Pure: tests/onboarding-foglio.test.ts.
 */

/**
 * The first layout (1.82.0): A to AC and the reference in AH. From 1.92.0 the columns come from the headings
 * of row 1 (mappaColonne): these are the fallback of a sheet without headings.
 */
export const COLONNE_RISPOSTE = 'A:AC'
export const COLONNA_RIF = 'AH'
export const INTESTAZIONE_RIF = 'ID Alpha (non modificare)'

/** A text never starts a formula in the sheet (USER_ENTERED): «=», «+», «-», «@» get an apostrophe. */
export function testoSicuro(v: string | null | undefined): string {
  const s = (v ?? '').replace(/\r\n?/g, '\n').trim()
  return /^[=+\-@]/.test(s) ? `'${s}` : s
}

const fuso = 'Europe/Rome'

function parti(d: Date): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('it-IT', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  return Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
}

/** «13/11/2026 15.04.12», as the form writes «Informazioni cronologiche». */
export function momentoFoglio(iso: string): string {
  const p = parti(new Date(iso))
  return `${p.day}/${p.month}/${p.year} ${p.hour}.${p.minute}.${p.second}`
}

/** «1996-03-21» → «21/03/1996». */
export function giornoFoglio(giorno: string | null | undefined): string {
  if (!giorno) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(giorno)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function etichetta(domande: readonly Domanda[], chiave: string, valore: unknown): string {
  if (valore == null || valore === '') return ''
  if (typeof valore !== 'string' && typeof valore !== 'number') return ''
  const d = domanda(domande, chiave)
  if (d && (d.tipo === 'scelta' || d.tipo === 'scelte' || d.tipo === 'abitudini')) {
    const o = d.opzioni.find((x) => x.valore === String(valore))
    if (o) return o.dettaglio ? `${o.etichetta} ${o.dettaglio}` : o.etichetta
  }
  return String(valore)
}

function testo(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function numeroIt(n: number): string {
  return String(n).replace('.', ',')
}

function altezzaPeso(r: Risposte): string {
  const a = r.altezza_peso?.altezza
  const p = r.altezza_peso?.peso
  if (a == null && p == null) return ''
  return `${a != null ? `${a} cm` : '-'} / ${p != null ? `${numeroIt(p)} kg` : '-'}`
}

function massimali(r: Risposte): string {
  const m = r.massimali
  if (!m) return ''
  return ESERCIZI_MASSIMALI.map((e) => {
    const v = m[e]
    const testo = v === NON_LO_SO ? 'non lo so' : v == null ? '-' : String(v)
    return `${ETICHETTE_ESERCIZI[e]}: ${testo}`
  }).join(', ')
}

function abitudini(domande: readonly Domanda[], r: Risposte): string {
  const scelte = (r.cattive_abitudini?.scelte ?? []).map((s) => etichetta(domande, 'cattive_abitudini', s))
  const altro = r.cattive_abitudini?.altro?.trim()
  return [...scelte, ...(altro ? [`Altro: ${altro}`] : [])].join(', ')
}

/**
 * The cells the app writes on a row, by field (1.92.0: the columns are found from the headings of row 1,
 * never from their position). The 27 answers of the form, the start of the path of the sale and «Attivo».
 */
export const CAMPI_FOGLIO = [
  'momento', // Informazioni cronologiche
  'email', // Indirizzo email
  'telefono', // Numero di telefono (Telegram)
  'nome_cognome', // Nome e Cognome
  'altezza_peso', // Altezza / Peso
  'data_nascita', // Data di nascita
  'obiettivo_principale', // Il tuo obiettivo N°1
  'occupazione', // Occupazione
  'storia_allenamento', // Da quanto tempo ti alleni
  'giorni_settimana', // Quanti giorni a settimana
  'infortuni', // Infortuni
  'perche_noi', // Cosa ti ha spinto
  'obiettivi_3_6_mesi', // Prossimi 3-6 mesi
  'attrezzatura', // Attrezzatura
  'massimali', // Massimo numero di ripetizioni
  'esercizi_difficolta', // Esercizi più e meno difficili
  'pronto', // Pronto e motivato
  'ore_sonno', // Ore di sonno
  'importanza_tecnica', // Importanza della tecnica
  'seguito_alimentazione', // Piano alimentare
  'organizzazione_giornata', // Organizzazione della giornata
  'livello_attivita', // Livello di attività
  'conoscenza_alimentazione', // Come si mangia bene
  'cattive_abitudini', // Cattive abitudini
  'successo', // Successo
  'minuti_giorno', // Tempo per ogni giorno
  'note', // Note del cliente
  'data_inizio', // Data Inizio Percorso
  'attivo', // Cliente Attivo/Non attivo
] as const
export type CampoFoglio = (typeof CAMPI_FOGLIO)[number]

/**
 * The cells of a questionnaire by field. `dataInizio` is the start of the path of the sale; «attivo» is
 * «Attivo». The labels of the options are the ones of the questions as they are now (the admin can rename them).
 */
export function celleFoglio(
  r: Risposte,
  inviatoIl: string,
  dataInizio: string | null,
  domande: readonly Domanda[] = DOMANDE,
): Record<CampoFoglio, string | number> {
  const t = (v: unknown) => testoSicuro(testo(v))
  const etichetta_ = (chiave: string, v: unknown) => etichetta(domande, chiave, v)
  return {
    momento: momentoFoglio(inviatoIl),
    email: t(r.email),
    telefono: t(r.telefono),
    nome_cognome: t(r.nome_cognome),
    altezza_peso: altezzaPeso(r),
    data_nascita: giornoFoglio(testo(r.data_nascita)),
    obiettivo_principale: t(r.obiettivo_principale),
    occupazione: t(r.occupazione),
    storia_allenamento: t(r.storia_allenamento),
    giorni_settimana: r.giorni_settimana ?? '',
    infortuni: t(r.infortuni),
    perche_noi: t(r.perche_noi),
    obiettivi_3_6_mesi: t(r.obiettivi_3_6_mesi),
    attrezzatura: t(r.attrezzatura),
    massimali: massimali(r),
    esercizi_difficolta: t(r.esercizi_difficolta),
    pronto: etichetta_('pronto', r.pronto),
    ore_sonno: t(r.ore_sonno),
    importanza_tecnica: t(r.importanza_tecnica),
    seguito_alimentazione: etichetta_('seguito_alimentazione', r.seguito_alimentazione),
    organizzazione_giornata: t(r.organizzazione_giornata),
    livello_attivita: etichetta_('livello_attivita', r.livello_attivita),
    conoscenza_alimentazione: t(r.conoscenza_alimentazione),
    cattive_abitudini: t(abitudini(domande, r)),
    successo: t(r.successo),
    minuti_giorno: etichetta_('minuti_giorno', r.minuti_giorno),
    note: t(r.note),
    data_inizio: giornoFoglio(dataInizio),
    attivo: 'Attivo',
  }
}

/**
 * The 29 cells in the order of the first layout (A to AC): the fallback when row 1 of the sheet is empty.
 */
export function rigaFoglio(
  r: Risposte,
  inviatoIl: string,
  dataInizio: string | null,
  domande: readonly Domanda[] = DOMANDE,
): (string | number)[] {
  const celle = celleFoglio(r, inviatoIl, dataInizio, domande)
  return CAMPI_FOGLIO.map((c) => celle[c])
}

// ---------------------------------------------------------------------------
// The columns from the headings of row 1 (1.92.0)
// ---------------------------------------------------------------------------

/** A heading as it is compared: lowercase, without accents, punctuation and double spaces. */
export function normalizzaIntestazione(v: string | null | undefined): string {
  return (v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * How the heading of each field starts (normalized), in the words of the Google form and of the
 * questionnaire of the app: the sheet keeps the form's own words, typos included.
 */
const INIZI: Record<CampoFoglio, RegExp> = {
  momento: /^(informazioni cronologiche|timestamp|data e ora)/,
  email: /^(indirizzo e ?mail|e ?mail$|e ?mail )/,
  telefono: /^numero di telefono/,
  nome_cognome: /^nome e cognome/,
  altezza_peso: /^altezza/,
  data_nascita: /^data di nascita/,
  obiettivo_principale: /^il tuo obiettivo n/,
  occupazione: /^occupazione/,
  storia_allenamento: /^da quanto tempo ti alleni/,
  giorni_settimana: /^quanti giorni a settimana/,
  infortuni: /^hai infortuni/,
  perche_noi: /^cosa ti ha spinto/,
  obiettivi_3_6_mesi: /^cosa ti piacerebbe ottenere/,
  attrezzatura: /^di quale attrezzatura/,
  massimali: /^massimo numero di ripetizioni/,
  esercizi_difficolta: /^esercizi su cui hai maggiore/,
  pronto: /^ti senti pronto/,
  ore_sonno: /^quant[oe] ore dormi/,
  importanza_tecnica: /^quanto reputi importante la tecnica/,
  seguito_alimentazione: /^sei (gia )?seguito/,
  organizzazione_giornata: /^organizzi la tua giornata/,
  livello_attivita: /^qual e il tuo livello/,
  conoscenza_alimentazione: /^hai idea di come si mangia/,
  cattive_abitudini: /^quali cattive/,
  successo: /^cosa (vorrebbe dire|significherebbe) per te avere successo/,
  minuti_giorno: /^quanto tempo puoi dedicare/,
  note: /^vuoi aggiungere qualcosa/,
  data_inizio: /^data (di )?inizio( del)? percorso/,
  attivo: /^cliente attivo/,
}

const INIZIO_RIF = /^id alpha/

/** The first layout (1.82.0): A to AC, the reference in AH. Used when row 1 is empty. */
const COLONNA_RIF_STORICA = 33

/** Where every field, every question added by the admin and the reference go on the sheet (0-based columns). */
export type MappaColonne = {
  campi: Partial<Record<CampoFoglio, number>>
  /** The questions added by the admin, by key. */
  extra: Map<string, number>
  rif: number
  /** The headings the app writes in row 1: the reference and the questions given a column of their own. */
  intestazioni: { colonna: number; valore: string }[]
  /** Row 1 was empty: the first layout. */
  storica: boolean
}

function dopo(occupate: Set<number>, da: number): number {
  let i = da
  while (occupate.has(i)) i++
  return i
}

/**
 * The columns of the sheet from the headings of its row 1. A field takes the first heading that starts with
 * its words; a question added by the admin the heading with its text, otherwise its own column when that is
 * free (or already headed by it), otherwise the first free column after the headings; the reference the
 * column headed «ID Alpha (non modificare)», otherwise the first free column after the last heading (the
 * heading is written). A column that matches nothing (the team's: payment, renewal, sum, notes) is never
 * touched. Row 1 empty: the first layout (A to AC, the reference in AH, the questions in their columns).
 */
export function mappaColonne(intestazioni: readonly (string | null | undefined)[], extra: readonly ColonnaExtra[] = []): MappaColonne {
  const norme = intestazioni.map(normalizzaIntestazione)
  const ultima = norme.reduce((u, n, i) => (n ? i : u), -1)

  if (ultima < 0) {
    const campi = Object.fromEntries(CAMPI_FOGLIO.map((c, i) => [c, i])) as Record<CampoFoglio, number>
    return {
      campi,
      extra: new Map(extra.map((c) => [c.chiave, c.colonna])),
      rif: COLONNA_RIF_STORICA,
      intestazioni: [
        { colonna: COLONNA_RIF_STORICA, valore: INTESTAZIONE_RIF },
        ...extra.map((c) => ({ colonna: c.colonna, valore: c.intestazione })),
      ],
      storica: true,
    }
  }

  const occupate = new Set<number>()
  const campi: Partial<Record<CampoFoglio, number>> = {}
  for (const campo of CAMPI_FOGLIO) {
    const i = norme.findIndex((n, j) => n !== '' && !occupate.has(j) && INIZI[campo].test(n))
    if (i >= 0) {
      campi[campo] = i
      occupate.add(i)
    }
  }

  const daIntestare: { colonna: number; valore: string }[] = []
  let rif = norme.findIndex((n, j) => !occupate.has(j) && INIZIO_RIF.test(n))
  if (rif >= 0) occupate.add(rif)

  const perExtra = new Map<string, number>()
  const senzaIntestazione: ColonnaExtra[] = []
  for (const c of extra) {
    const testo = normalizzaIntestazione(c.domanda?.testo ?? c.intestazione.replace(/^'/, ''))
    const i =
      testo.length >= 8
        ? norme.findIndex((n, j) => n !== '' && !occupate.has(j) && (n === testo || n.startsWith(`${testo} `) || testo.startsWith(`${n} `)))
        : -1
    if (i >= 0) {
      perExtra.set(c.chiave, i)
      occupate.add(i)
    } else {
      senzaIntestazione.push(c)
    }
  }
  for (const c of senzaIntestazione) {
    // its own column: free, or after the first layout's reference (AH) with the old words of a renamed question
    const libera = !occupate.has(c.colonna) && (!norme[c.colonna] || c.colonna > COLONNA_RIF_STORICA)
    const colonna = libera ? c.colonna : dopo(occupate, ultima + 1)
    perExtra.set(c.chiave, colonna)
    occupate.add(colonna)
    daIntestare.push({ colonna, valore: c.intestazione })
  }

  if (rif < 0) {
    rif = dopo(occupate, ultima + 1)
    occupate.add(rif)
    daIntestare.unshift({ colonna: rif, valore: INTESTAZIONE_RIF })
  }

  return { campi, extra: perExtra, rif, intestazioni: daIntestare, storica: false }
}

/** The cells of a row the app writes, by column: the mapped fields, the questions added, the reference. */
export function celleMappate(
  mappa: MappaColonne,
  campi: Record<CampoFoglio, string | number>,
  extra: readonly { chiave: string; valore: string | number }[],
  rif: string,
): Map<number, string | number> {
  const celle = new Map<number, string | number>()
  for (const campo of CAMPI_FOGLIO) {
    const i = mappa.campi[campo]
    if (i !== undefined) celle.set(i, campi[campo])
  }
  for (const e of extra) {
    const i = mappa.extra.get(e.chiave)
    if (i !== undefined) celle.set(i, e.valore)
  }
  celle.set(mappa.rif, rif)
  return celle
}

/** The columns the app writes and clears on a row (never the team's). */
export function colonneDellApp(mappa: MappaColonne): number[] {
  const tutte = new Set<number>([...Object.values(mappa.campi), ...mappa.extra.values(), mappa.rif])
  return [...tutte].sort((a, b) => a - b)
}

/** Consecutive columns grouped in runs: [[0, 26], [28, 29], [34, 34]]. */
export function tratti(colonne: readonly number[]): [number, number][] {
  const ordinate = [...new Set(colonne)].sort((a, b) => a - b)
  const fuori: [number, number][] = []
  for (const c of ordinate) {
    const ultimo = fuori.at(-1)
    if (ultimo && c === ultimo[1] + 1) ultimo[1] = c
    else fuori.push([c, c])
  }
  return fuori
}

/** The ranges of a row («A3:AA3», «AC3:AD3») of some columns. */
export function intervalliRiga(colonne: readonly number[], riga: number): string[] {
  return tratti(colonne).map(([da, a]) => (da === a ? `${lettera(da)}${riga}` : `${lettera(da)}${riga}:${lettera(a)}${riga}`))
}

/** A new row: every column up to the last one written, empty where the app does not write. */
export function rigaNuova(celle: Map<number, string | number>): (string | number)[] {
  const fino = Math.max(...celle.keys())
  return Array.from({ length: fino + 1 }, (_, i) => celle.get(i) ?? '')
}

/** A rewrite: the ranges of the mapped cells only, each with its values. */
export function scrittureRiga(celle: Map<number, string | number>, riga: number): { celle: string; valori: (string | number)[] }[] {
  return tratti([...celle.keys()]).map(([da, a]) => ({
    celle: da === a ? `${lettera(da)}${riga}` : `${lettera(da)}${riga}:${lettera(a)}${riga}`,
    valori: Array.from({ length: a - da + 1 }, (_, k) => celle.get(da + k) ?? ''),
  }))
}

/** A column of the sheet from its 0-based index: 0 = A, 25 = Z, 26 = AA, 34 = AI. */
export function lettera(indice: number): string {
  let n = indice + 1
  let fuori = ''
  while (n > 0) {
    const resto = (n - 1) % 26
    fuori = String.fromCharCode(65 + resto) + fuori
    n = Math.floor((n - 1) / 26)
  }
  return fuori
}

/** A question added by the admin, with its column of the sheet. */
export type ColonnaExtra = { colonna: number; lettera: string; intestazione: string; domanda: Domanda | null; chiave: string }

/** The columns after AH of the questions added by the admin (hidden ones too: a column is never reused), in order. */
export function colonneExtra(righe: readonly RigaDomanda[]): ColonnaExtra[] {
  return righe
    .filter((r): r is RigaDomanda & { colonna: number } => typeof r.colonna === 'number' && !r.sistema)
    .sort((a, b) => a.colonna - b.colonna)
    .map((r) => ({
      colonna: r.colonna,
      lettera: lettera(r.colonna),
      intestazione: testoSicuro(r.testo),
      domanda: domandaDaRiga(r),
      chiave: r.chiave,
    }))
}

/** The answer of a question added by the admin, as a cell: its words (a choice by its label, a day as 21/03/1996). */
export function cellaExtra(c: ColonnaExtra, r: Risposte): string | number {
  const v = r[c.chiave]
  if (v === null || v === undefined || !c.domanda) return ''
  if (c.domanda.tipo === 'numero') return typeof v === 'number' ? v : ''
  if (c.domanda.tipo === 'data') return giornoFoglio(testo(v))
  if (c.domanda.tipo === 'scelte' && Array.isArray(v)) {
    return testoSicuro(v.map((x) => etichetta([c.domanda!], c.chiave, x)).join(', '))
  }
  return testoSicuro(rispostaInParole(c.domanda, v) ?? '')
}
