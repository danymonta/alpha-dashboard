import { bilingue, type Lingua } from '@/lib/i18n/lingua'

/**
 * The students' leaderboard (1.97.0; on constancy since 1.101.0): the admin's page and, in `vista`, the podium and
 * the rows, the same the students see (always in Italian for them). The names stay as they are saved.
 */
export const CLASSIFICA = bilingue(
  {
    titolo: 'Classifica allievi',
    descrizione:
      'Chi è più costante sul proprio programma, come lo vedono gli allievi nella scheda Community. Si aggiorna ogni lunedì da CoachPlus.',
    errore: 'Impossibile caricare la classifica',
    aggiornata: (giorno: string, ora: string) => `Aggiornata il ${giorno} alle ${ora}`,
    allievi: (n: number) => `${n} ${n === 1 ? 'allievo' : 'allievi'}`,
    vuotoTitolo: (mese: string) => `Nessuna classifica per ${mese}`,
    vuotoDescrizione:
      'La classifica la scrive ogni lunedì l’attività pianificata di Claude, con la settimana appena finita su CoachPlus.',
    vuotoAzione: 'Mese corrente',
    vista: {
      podio: 'Il podio',
      resto: 'Gli altri allievi',
      punti: 'punti',
      tu: 'Tu',
      posizione: (n: number) => `${n}° posto`,
      medaglia: (n: number, medaglia: 'oro' | 'argento' | 'bronzo') =>
        `${n}° posto, medaglia ${medaglia === 'oro' ? 'd’oro' : medaglia === 'argento' ? 'd’argento' : 'di bronzo'}`,
      serie: (n: number) =>
        n === 0 ? 'nessuna settimana completa di fila' : n === 1 ? '1 settimana completa' : `${n} settimane complete di fila`,
      allenamenti: (fatti: number, previsti: number) => `${fatti} allenamenti su ${previsti}`,
      giornalieri: (fatti: number, giorni: number) => `${fatti} giornalieri su ${giorni}`,
      regoleTitolo: 'Come si contano i punti',
      regole: [
        { titolo: 'Ogni settimana vale fino a 100 punti.', testo: 'Uguale per tutti, che il programma abbia 2 allenamenti o 4.' },
        { titolo: '70 per gli allenamenti.', testo: 'Li prendi tutti se completi quelli del tuo programma. Farne di più non dà punti in più.' },
        { titolo: '30 per il giornaliero.', testo: 'Li prendi tutti se lo compili 7 giorni su 7.' },
        {
          titolo: 'La serie.',
          testo:
            'Ogni settimana completa di fila aggiunge 10 punti, poi 20, 30 e al massimo 40. Se ne fai almeno metà la serie resta ferma, sotto la metà riparte da zero.',
        },
        { titolo: 'Il mese.', testo: 'È la somma delle settimane, da lunedì a domenica, che finiscono in quel mese.' },
      ],
    },
  },
  {
    titolo: 'Student leaderboard',
    descrizione:
      'Who is most consistent on their own programme, as the students see it in the Community tab. Updated every Monday from CoachPlus.',
    errore: 'Couldn’t load the leaderboard',
    aggiornata: (giorno: string, ora: string) => `Updated on ${giorno} at ${ora}`,
    allievi: (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`,
    vuotoTitolo: (mese: string) => `No leaderboard for ${mese}`,
    vuotoDescrizione: 'Claude’s scheduled task writes the leaderboard every Monday, with the week just finished on CoachPlus.',
    vuotoAzione: 'Current month',
    vista: {
      podio: 'The podium',
      resto: 'The other students',
      punti: 'points',
      tu: 'You',
      posizione: (n: number) => `Place ${n}`,
      medaglia: (n: number, medaglia: 'oro' | 'argento' | 'bronzo') =>
        `Place ${n}, ${medaglia === 'oro' ? 'gold' : medaglia === 'argento' ? 'silver' : 'bronze'} medal`,
      serie: (n: number) =>
        n === 0 ? 'no complete week in a row' : n === 1 ? '1 complete week' : `${n} complete weeks in a row`,
      allenamenti: (fatti: number, previsti: number) => `${fatti} workouts out of ${previsti}`,
      giornalieri: (fatti: number, giorni: number) => `${fatti} daily check-ins out of ${giorni}`,
      regoleTitolo: 'How points are counted',
      regole: [
        { titolo: 'Each week is worth up to 100 points.', testo: 'The same for everybody, whether the programme has 2 workouts or 4.' },
        { titolo: '70 for the workouts.', testo: 'All of them for completing your own programme. Doing more gives no extra points.' },
        { titolo: '30 for the daily check-in.', testo: 'All of them for filling it in 7 days out of 7.' },
        {
          titolo: 'The streak.',
          testo:
            'Each complete week in a row adds 10 points, then 20, 30 and at most 40. Doing at least half keeps the streak still, less than half starts it again.',
        },
        { titolo: 'The month.', testo: 'It is the sum of the weeks, Monday to Sunday, that end in that month.' },
      ],
    },
  },
)

export type TestiClassifica = (typeof CLASSIFICA)[Lingua]['vista']
