import { bilingue } from '@/lib/i18n/lingua'

/** Classifica allievi, the admin's page (1.97.0). The students' names stay as they are saved. */
export const CLASSIFICA = bilingue(
  {
    titolo: 'Classifica allievi',
    descrizione:
      'Gli allievi del percorso per punti del mese, come la vedono nella scheda Community della loro area. Si aggiorna ogni lunedì da CoachPlus.',
    errore: 'Impossibile caricare la classifica',
    aggiornata: (giorno: string, ora: string) => `Aggiornata il ${giorno} alle ${ora}`,
    allievi: (n: number) => `${n} ${n === 1 ? 'allievo' : 'allievi'}`,
    vuotoTitolo: (mese: string) => `Nessuna classifica per ${mese}`,
    vuotoDescrizione:
      'La classifica del mese la scrive ogni lunedì l’attività pianificata di Claude, con i numeri di CoachPlus.',
    vuotoAzione: 'Mese corrente',
    podio: 'Il podio',
    medaglia: (n: number, medaglia: 'oro' | 'argento' | 'bronzo') =>
      `${n}° posto, medaglia ${medaglia === 'oro' ? 'd’oro' : medaglia === 'argento' ? 'd’argento' : 'di bronzo'}`,
    punti: 'punti',
    tabella: 'La classifica completa',
    colonne: {
      posizione: 'Posizione',
      allievo: 'Allievo',
      allenamenti: 'Allenamenti',
      giornalieri: 'Giornalieri',
      questionari: 'Questionari',
      settimane: 'Settimane complete',
      punti: 'Punti',
    },
    dettaglio: (r: { allenamenti: number; tracciamenti: number; questionari: number; settimane: number }) =>
      `${r.allenamenti} allenamenti · ${r.tracciamenti} giornalieri · ${r.questionari} questionari · ${r.settimane} settimane complete`,
    regole: 'Allenamento 10 punti, giornaliero compilato 2, questionario 5, settimana completa 20.',
  },
  {
    titolo: 'Student leaderboard',
    descrizione:
      'The students of the programme by points of the month, as they see it in the Community tab of their area. Updated every Monday from CoachPlus.',
    errore: 'Couldn’t load the leaderboard',
    aggiornata: (giorno: string, ora: string) => `Updated on ${giorno} at ${ora}`,
    allievi: (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`,
    vuotoTitolo: (mese: string) => `No leaderboard for ${mese}`,
    vuotoDescrizione: 'Claude’s scheduled task writes the month’s leaderboard every Monday, with the numbers from CoachPlus.',
    vuotoAzione: 'Current month',
    podio: 'The podium',
    medaglia: (n: number, medaglia: 'oro' | 'argento' | 'bronzo') =>
      `Place ${n}, ${medaglia === 'oro' ? 'gold' : medaglia === 'argento' ? 'silver' : 'bronze'} medal`,
    punti: 'points',
    tabella: 'The full leaderboard',
    colonne: {
      posizione: 'Place',
      allievo: 'Student',
      allenamenti: 'Workouts',
      giornalieri: 'Daily check-ins',
      questionari: 'Surveys',
      settimane: 'Complete weeks',
      punti: 'Points',
    },
    dettaglio: (r: { allenamenti: number; tracciamenti: number; questionari: number; settimane: number }) =>
      `${r.allenamenti} workouts · ${r.tracciamenti} daily check-ins · ${r.questionari} surveys · ${r.settimane} complete weeks`,
    regole: 'Workout 10 points, daily check-in 2, survey 5, complete week 20.',
  },
)
