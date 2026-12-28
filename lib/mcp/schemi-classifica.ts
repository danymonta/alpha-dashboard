import { z } from 'zod'

/**
 * The inputs of the MCP tools on the students' leaderboard (1.93.0, CLAUDE.md
 * section 34): zod 3 like the rest of the app. Claude reads a finished week on
 * CoachPlus (planned, done, days filled in) and writes it with
 * aggiorna_classifica; streaks, points and months are the database's (1.101.0). Every object is strict:
 * a field outside the list (a weight, a measure, a photo, a note, an answer to a
 * questionnaire) is refused, and the SQL function refuses it again.
 */

export const CAMPI_CLASSIFICA = [
  'coachplus_client_id',
  'nome_visualizzato',
  'previsti',
  'fatti',
  'giornalieri',
] as const

const FUORI_LISTA = `Campo non ammesso nella classifica: ogni allievo ha solo ${CAMPI_CLASSIFICA.join(', ')}. I punti li calcola il gestionale. Mai peso, misure, foto, note o risposte ai questionari.`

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
    previsti: conteggio(
      'Gli allenamenti che il suo programma prevedeva in quella settimana, da 1 a 14. Solo per una settimana già salvata si può non scriverlo: resta quello di prima.',
      14,
    )
      .min(1, 'Almeno 1.')
      .optional(),
    fatti: conteggio('Gli allenamenti completati in quella settimana, anche se più dei previsti.', 50),
    giornalieri: conteggio('I giorni di quella settimana con il giornaliero compilato, da 0 a 7.', 7),
  })
  .strict(FUORI_LISTA)

export const aggiornaClassificaSchema = z
  .object({
    settimana: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Settimana non valida: scrivi il suo lunedì come AAAA-MM-GG.')
      .describe('Il lunedì di una settimana già finita, AAAA-MM-GG.'),
    allievi: z
      .array(allievoClassificaSchema)
      .min(1, 'Serve la lista degli allievi della settimana, almeno uno.')
      .max(1000, 'Al massimo 1000 allievi per settimana.')
      .refine(
        (righe) => new Set(righe.map((r) => r.coachplus_client_id)).size === righe.length,
        'Un allievo è nella lista due volte: ogni coachplus_client_id una volta sola.',
      )
      .describe('Tutti gli allievi di quella settimana: la lista sostituisce quella salvata per la stessa settimana.'),
  })
  .strict('Campi ammessi: settimana e allievi.')

export const leggiClassificaSchema = z
  .object({ mese: mese.describe('Il mese della classifica, AAAA-MM.') })
  .strict('Campo ammesso: mese.')

export type AggiornaClassificaInput = z.output<typeof aggiornaClassificaSchema>
export type LeggiClassificaInput = z.output<typeof leggiClassificaSchema>
