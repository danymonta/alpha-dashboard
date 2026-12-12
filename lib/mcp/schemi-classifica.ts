import { z } from 'zod'

/**
 * The inputs of the MCP tools on the students' leaderboard (1.93.0, CLAUDE.md
 * section 34): zod 3 like the rest of the app. Claude reads the month's numbers
 * on CoachPlus and writes them with aggiorna_classifica. Every object is strict:
 * a field outside the list (a weight, a measure, a photo, a note, an answer to a
 * questionnaire) is refused, and the SQL function refuses it again.
 */

export const CAMPI_CLASSIFICA = [
  'coachplus_client_id',
  'nome_visualizzato',
  'allenamenti',
  'tracciamenti',
  'questionari',
  'settimane_complete',
  'punti',
] as const

const FUORI_LISTA = `Campo non ammesso nella classifica: ogni allievo ha solo ${CAMPI_CLASSIFICA.join(', ')}. Mai peso, misure, foto, note o risposte ai questionari.`

const mese = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mese non valido: scrivilo come AAAA-MM.')

const conteggio = (descrizione: string, massimo = 10_000) =>
  z
    .number({ invalid_type_error: 'Un numero intero.' })
    .int('Un numero intero.')
    .min(0, 'Non può essere negativo.')
    .max(massimo, `Al massimo ${massimo}.`)
    .describe(descrizione)

export const allievoClassificaSchema = z
  .object({
    coachplus_client_id: z
      .number({ invalid_type_error: 'L’id del cliente su CoachPlus, un numero intero.' })
      .int('L’id del cliente su CoachPlus, un numero intero.')
      .positive('L’id del cliente su CoachPlus, un numero intero.')
      .describe('L’id del cliente su CoachPlus (un numero intero).'),
    nome_visualizzato: z
      .string()
      .trim()
      .min(1, 'Serve il nome da mostrare.')
      .max(60, 'Al massimo 60 caratteri.')
      .refine((v) => !/[\p{Cc}]/u.test(v), 'Il nome va su una riga sola.')
      .describe('Il nome da mostrare: nome e iniziale del cognome, come «Stefano T.»; con due allievi uguali la seconda o la terza lettera del cognome, come «Andrea Bo.» e «Andrea Ba.». Due nomi uguali nella stessa lista sono rifiutati.'),
    allenamenti: conteggio('Gli allenamenti completati nel mese.'),
    tracciamenti: conteggio('I giorni del mese in cui l’allievo ha compilato il giornaliero.'),
    questionari: conteggio('I questionari compilati nel mese (solo quanti, mai le risposte).'),
    settimane_complete: conteggio('Le settimane complete del mese, da 0 a 6.', 6),
    punti: z
      .number({ invalid_type_error: 'I punti, un numero.' })
      .min(0, 'Non può essere negativo.')
      .max(99_999_999, 'Troppi punti: controlla il calcolo.')
      .describe('I punti del mese.'),
  })
  .strict(FUORI_LISTA)

export const aggiornaClassificaSchema = z
  .object({
    mese: mese.describe('Il mese della classifica, AAAA-MM.'),
    allievi: z
      .array(allievoClassificaSchema)
      .min(1, 'Serve la lista degli allievi del mese, almeno uno.')
      .max(1000, 'Al massimo 1000 allievi per mese.')
      .refine(
        (righe) => new Set(righe.map((r) => r.coachplus_client_id)).size === righe.length,
        'Un allievo è nella lista due volte: ogni coachplus_client_id una volta sola.',
      )
      .describe('Tutti gli allievi del mese: la lista sostituisce quella salvata per quel mese.'),
  })
  .strict('Campi ammessi: mese e allievi.')

export const leggiClassificaSchema = z
  .object({ mese: mese.describe('Il mese della classifica, AAAA-MM.') })
  .strict('Campo ammesso: mese.')

export type AggiornaClassificaInput = z.output<typeof aggiornaClassificaSchema>
export type LeggiClassificaInput = z.output<typeof leggiClassificaSchema>
