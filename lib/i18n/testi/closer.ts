import { bilingue } from '@/lib/i18n/lingua'
import type { Lingua } from '@/lib/i18n/lingua'

/**
 * A content's name as call_numeri_periodo writes it in Italian («Reel del 03/10 · Name», «Contenuto
 * non riconosciuto»), in the page's language; the Name is the team's and stays.
 */
export function etichettaContenuto(etichetta: string, lingua: Lingua): string {
  if (lingua === 'it') return etichetta
  if (etichetta === 'Contenuto non riconosciuto') return 'Content not recognised'
  return etichetta.replace(/^(Reel|Post) del /, '$1 of ')
}

/** The Closer page and «Dalle call registrate» (1.53.0). */
export const CLOSER = bilingue(
  {
    titolo: 'Closer',
    titoloCloser: 'I miei numeri',
    errore: 'Impossibile caricare i closer',
    erroreGiornate: 'Impossibile caricare le giornate del closer',
    caricamento: 'Caricamento dei numeri del closer',
    descrizione: {
      admin:
        'Le tue call da registrare in cima, poi le call e le vendite del closer giorno per giorno: si calcolano dagli esiti delle call e dalle vendite registrate.',
      adminAltroCloser:
        'Le call e le vendite del closer scelto, giorno per giorno: si calcolano dagli esiti delle call e dalle vendite registrate.',
      closer:
        'Le tue call da registrare in cima, poi le tue call e le tue vendite giorno per giorno: si calcolano dagli esiti delle call e dalle vendite registrate.',
      setter:
        'Le call e le vendite del closer, di tutti i setter, giorno per giorno: si calcolano dagli esiti delle call e dalle vendite registrate.',
    },
    colonne: {
      call: 'Svolte',
      qualificate: 'Qualificate',
      no_show: 'No show',
      cancellate: 'Cancellate',
      chiuse: 'Chiuse',
      cash: 'Cash',
      revenue: 'Revenue',
    },
    tuttoZero: 'Tutto a zero',
    totalePeriodo: 'Totale del periodo',
    giorno: 'Giorno',
    giorniPeriodo: 'Giorni del periodo',
    apriGiornata: 'Apri la giornata',
    apriGiornataDi: (giorno: string) => `${giorno}: apri la giornata`,
    compila: 'Compila la giornata',
    filtro: 'Closer',
    tutti: 'Tutti i closer',
    vuoto: 'Nessuna call o vendita in questo periodo',
    vuotoSetter: (frase: string) => `I numeri compaiono quando il closer registra l’esito di una call o una vendita ${frase}.`,
    vuotoAltri: (frase: string) => `I numeri compaiono quando si registra l’esito di una call o una vendita ${frase}.`,
    vaiMieiNumeri: 'Vai ai miei numeri',
    totali: (frase: string) => `Totali ${frase}`,
    cashNota: (frase: string) => `Prima rata dei nuovi clienti chiusi ${frase}, sul giorno della vendita`,
    revenueNota: (frase: string) => `Contratti dei nuovi clienti firmati ${frase}`,
    giornoPerGiorno: (n: number) => `Giorno per giorno (${n})`,
    caption: (frase: string) => `Giornate del closer ${frase}`,
    totale: 'Totale',
    notaSetter:
      'Svolte, qualificate, no show, follow up, cancellate e chiuse vengono dall’esito che il closer registra su ogni call, di tutti i setter; cash e revenue solo dai clienti nuovi (prima rata e contratto), mai rate successive o rinnovi.',
    notaAltri:
      'Svolte, qualificate, no show, follow up, cancellate e chiuse vengono dall’esito registrato su ogni call, in «Le mie call» o in «Compila la giornata» (tocca un giorno per aprirla); cash e revenue solo dai clienti nuovi (prima rata e contratto), mai rate successive o rinnovi.',
    daRegistrare: {
      titolo: (n: string) => `Da registrare (${n})`,
      titoloSr: 'Da registrare',
      piuVecchie: (n: string) =>
        `Le tue call già passate senza esito: qui le ${n} più vecchie. Finché restano qui, i numeri del periodo non tornano.`,
      tutte: 'Le tue call già passate senza esito, dalla più vecchia. Finché restano qui, i numeri del periodo non tornano.',
      nessuno: 'Nessun esito da registrare.',
      oggi: (n: string) => `Oggi (${n})`,
    },
  },
  {
    titolo: 'Closer',
    titoloCloser: 'My numbers',
    errore: 'The closers could not be loaded',
    erroreGiornate: 'The closer’s days could not be loaded',
    caricamento: 'Loading the closer’s numbers',
    descrizione: {
      admin:
        'Your calls to record at the top, then the closer’s calls and sales day by day: they come from the outcomes of the calls and from the sales recorded.',
      adminAltroCloser:
        'The calls and sales of the chosen closer, day by day: they come from the outcomes of the calls and from the sales recorded.',
      closer:
        'Your calls to record at the top, then your calls and your sales day by day: they come from the outcomes of the calls and from the sales recorded.',
      setter:
        'The closer’s calls and sales, from every setter, day by day: they come from the outcomes of the calls and from the sales recorded.',
    },
    colonne: {
      call: 'Held',
      qualificate: 'Qualified',
      no_show: 'No show',
      cancellate: 'Cancelled',
      chiuse: 'Closed',
      cash: 'Cash',
      revenue: 'Revenue',
    },
    tuttoZero: 'All zero',
    totalePeriodo: 'Total of the period',
    giorno: 'Day',
    giorniPeriodo: 'Days of the period',
    apriGiornata: 'Open the day',
    apriGiornataDi: (giorno: string) => `${giorno}: open the day`,
    compila: 'Fill in the day',
    filtro: 'Closer',
    tutti: 'All closers',
    vuoto: 'No calls or sales in this period',
    vuotoSetter: (frase: string) => `The numbers appear when the closer records the outcome of a call or a sale ${frase}.`,
    vuotoAltri: (frase: string) => `The numbers appear when the outcome of a call or a sale is recorded ${frase}.`,
    vaiMieiNumeri: 'Go to my numbers',
    totali: (frase: string) => `Totals ${frase}`,
    cashNota: (frase: string) => `First instalment of the new clients closed ${frase}, on the day of the sale`,
    revenueNota: (frase: string) => `Contracts of the new clients signed ${frase}`,
    giornoPerGiorno: (n: number) => `Day by day (${n})`,
    caption: (frase: string) => `The closer’s days ${frase}`,
    totale: 'Total',
    notaSetter:
      'Held, qualified, no show, follow up, cancelled and closed come from the outcome the closer records on each call, from every setter; cash and revenue only from new clients (first instalment and contract), never later instalments or renewals.',
    notaAltri:
      'Held, qualified, no show, follow up, cancelled and closed come from the outcome recorded on each call, in «My calls» or in «Fill in the day» (tap a day to open it); cash and revenue only from new clients (first instalment and contract), never later instalments or renewals.',
    daRegistrare: {
      titolo: (n: string) => `To record (${n})`,
      titoloSr: 'To record',
      piuVecchie: (n: string) =>
        `Your past calls without an outcome: here the ${n} oldest. While they stay here, the period’s numbers do not add up.`,
      tutte: 'Your past calls without an outcome, oldest first. While they stay here, the period’s numbers do not add up.',
      nessuno: 'No outcomes to record.',
      oggi: (n: string) => `Today (${n})`,
    },
  },
)

/** «Compila la giornata» (/setting/closer/giorno, 1.53.0): the closer's day, filled from the outcomes. */
export const GIORNATA_CLOSER = bilingue(
  {
    titolo: 'Compila la giornata',
    indietroAdmin: 'Closer',
    indietroCloser: 'I miei numeri',
    descrizione: 'Registra l’esito di ogni call del giorno: la riga del closer si compila da sola.',
    aggiungi: 'Aggiungi una call',
    cambiaGiorno: 'Cambia giorno',
    giornoPrecedente: 'Giorno precedente',
    giornoSuccessivo: 'Giorno successivo',
    unAltroGiorno: 'Un altro giorno',
    scegliGiorno: 'Scegli il giorno da compilare',
    closer: 'Closer',
    tu: (nome: string) => `${nome} (tu)`,
    rigaDelGiorno: 'La riga del giorno',
    notaRiga:
      'I numeri vengono dagli esiti registrati su ogni call qui sotto; cash e revenue dalla vendita che registri quando una call è chiusa.',
    callDelGiorno: (n: number) => `Le call del giorno (${n})`,
    vuoto: 'Nessuna call in questo giorno',
    vuotoAdmin: 'Una call fatta che qui non c’è? Aggiungila: poi ne registri l’esito da qui.',
    vuotoCloser: 'Le call che ti assegnano compaiono qui, con l’esito da registrare.',
    vaiCall: 'Vai alle mie call',
    errore: 'Impossibile caricare la giornata',
    erroreCloser: 'Impossibile caricare i closer',
    caricamento: 'Caricamento della giornata',
  },
  {
    titolo: 'Fill in the day',
    indietroAdmin: 'Closer',
    indietroCloser: 'My numbers',
    descrizione: 'Record the outcome of every call of the day: the closer’s row fills in by itself.',
    aggiungi: 'Add a call',
    cambiaGiorno: 'Change day',
    giornoPrecedente: 'Previous day',
    giornoSuccessivo: 'Next day',
    unAltroGiorno: 'Another day',
    scegliGiorno: 'Choose the day to fill in',
    closer: 'Closer',
    tu: (nome: string) => `${nome} (you)`,
    rigaDelGiorno: 'The day’s row',
    notaRiga:
      'The numbers come from the outcomes recorded on each call below; cash and revenue from the sale you record when a call is closed.',
    callDelGiorno: (n: number) => `The day’s calls (${n})`,
    vuoto: 'No calls on this day',
    vuotoAdmin: 'A call that was held and is not here? Add it: then you record its outcome from here.',
    vuotoCloser: 'The calls assigned to you appear here, with the outcome to record.',
    vaiCall: 'Go to my calls',
    errore: 'The day could not be loaded',
    erroreCloser: 'The closers could not be loaded',
    caricamento: 'Loading the day',
  },
)
