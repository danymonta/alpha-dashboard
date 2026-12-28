/**
 * The guides of Impostazioni › Chiavi e collegamenti (1.38.0, Dany
 * 16/10/2026): for each external connection, where to get or regenerate its
 * key, what to paste and where, how to tell it works, what happens when it
 * expires. Words only: no key, no value, no address of a person. A key is
 * never pasted in a chat (CLAUDE.md section 5): the guide of each says so.
 */
export type ChiaveId = 'instagram' | 'fathom' | 'calendario' | 'google'

export type GuidaChiave = {
  id: ChiaveId
  titolo: string
  /** What the key is for, in a sentence. */
  aCosaServe: string
  /** Where to go and what to do, in order. */
  passi: string[]
  /** What to paste and where: Vercel's variables are named by their name, never by a value. */
  doveIncollarla: string
  /** How to tell it works. */
  comeCapireCheFunziona: string
  /** What happens when it expires or stops working. */
  seScade: string
}

export const NON_IN_CHAT = 'Non incollare mai una chiave in chat: solo qui o su Vercel. Se è successo, ruotala.'

export const GUIDE_CHIAVI: Record<ChiaveId, GuidaChiave> = {
  instagram: {
    id: 'instagram',
    titolo: 'Instagram',
    aCosaServe: 'Legge i DM dell’account per il report del setter, e i post e i reel per il calendario dei contenuti.',
    passi: [
      'Apri developers.facebook.com › Le mie app › Alpha DM Reader.',
      'Nel menu a sinistra vai su Instagram › Configurazione API con Business Login.',
      'Al punto «1. Genera token d’accesso» tocca «Genera token» accanto a @_danymonta. Se Instagram lo chiede, accedi con l’account e consenti.',
      'Copia il token che compare.',
      'I permessi devono essere tre: instagram_business_basic, instagram_business_manage_messages e instagram_business_manage_insights. Il terzo (le statistiche dei post) si abilita in Analisi dell’app › Autorizzazioni e funzionalità, con Standard access. Senza, i DM e i post funzionano lo stesso ma mancano views, salvati e condivisioni.',
    ],
    doveIncollarla: 'Nel campo «Token di accesso» qui sotto, poi «Salva il token». Va bene anche con spazi, a capo o virgolette: lo pulisce l’app.',
    comeCapireCheFunziona: 'Sotto compare «Salvato, scade il …» con la data. Poi, in Impostazioni › Instagram, «Ricalcola ieri» rilegge i DM di ieri e dice quante chat ha letto.',
    seScade: 'Il token dura 60 giorni e l’app lo rinnova da sola ogni settimana. Se non ci riesce, o se Meta lo rifiuta (per esempio dopo un cambio di password dell’account), da 7 giorni prima della scadenza vedi l’avviso qui e il giorno stesso compare in rosso: i DM, l’Insight e i post si fermano finché non incolli un token nuovo. Rifai i passi sopra.',
  },
  fathom: {
    id: 'fathom',
    titolo: 'Fathom',
    aCosaServe: 'Trova la registrazione di una call dal link incollato dal closer e ne mostra trascrizione e riassunto nella scheda della call.',
    passi: [
      'Apri Fathom e vai su My Settings › API Access.',
      'Tocca «Generate Api Key».',
      'Copia la chiave. Non serve nessun webhook.',
      'Su Fathom, sempre in My Settings, spegni l’uso dei dati dell’account per migliorare i loro modelli; nella condivisione dei link scegli «Solo le persone aggiunte».',
    ],
    doveIncollarla: 'Nel campo «Chiave API» qui sotto, poi «Salva la chiave».',
    comeCapireCheFunziona: 'L’app prova la chiave subito e scrive «Fathom risponde con questa chiave.». Nello stato compare «Fathom è collegato» con il giorno in cui è stata salvata.',
    seScade: 'Se la chiave viene revocata o non vale più, lo stato mostra l’ultimo errore. Il link incollato nel foglio dell’esito si salva lo stesso, ma senza chiave non si trovano le registrazioni. Generane una nuova e incollala di nuovo.',
  },
  calendario: {
    id: 'calendario',
    titolo: 'Google Calendar (call di vendita)',
    aCosaServe: 'Conta le call di vendita prenotate ogni giorno dal calendario «Dany Discovery Call», con chi è in target (25+ anni e «Sì» al budget del modulo Calendly). Da lì vengono le call prenotate di tutta la dashboard.',
    passi: [
      'Apri Google Calendar dal computer e tocca l’ingranaggio › Impostazioni.',
      'A sinistra, in «Impostazioni dei miei calendari», scegli «Dany Discovery Call».',
      'In «Autorizzazioni di accesso agli eventi» controlla che «Rendi disponibile pubblicamente» sia spento: il calendario ha età, entrate e nomi dei lead.',
      'Scendi fino a «Integra il calendario» e copia l’«Indirizzo segreto in formato iCal» (finisce con basic.ics e contiene «private-»). Non l’indirizzo pubblico.',
    ],
    doveIncollarla: 'Nel campo «Indirizzo segreto iCal» qui sotto, poi «Salva l’indirizzo». Si salva nel Vault e non si mostra più.',
    comeCapireCheFunziona: 'L’app legge il calendario subito e dice quante call ha letto. In Setter › Contatti compare «Calendario letto» con l’ora; ogni mattina e ogni sera si rilegge da solo, e lì c’è «Aggiorna dal calendario».',
    seScade: 'L’indirizzo segreto non scade. Se lo reimposti in Google (o Google smette di darlo) la lettura fallisce e qui compare l’errore: le prenotate restano quelle già lette. Copia l’indirizzo nuovo e incollalo di nuovo.',
  },
  google: {
    id: 'google',
    titolo: 'Google Sheets (questionari dell’onboarding)',
    aCosaServe: 'Scrive una riga sul foglio «questionario-e-mappatura-allievi», scheda «Risposte del modulo», per ogni questionario che un cliente invia, con le stesse colonne del vecchio Google Form; la cancella se il cliente revoca il consenso. È il backup delle risposte.',
    passi: [
      'Apri console.cloud.google.com dal computer e scegli il progetto del login con Google (lo stesso di «Scegli da Drive»).',
      'API e servizi › Libreria: cerca «Google Sheets API» e tocca «Abilita».',
      'IAM e amministrazione › Account di servizio › «Crea account di servizio»: nome «alpha-foglio», nessun ruolo, poi «Fine».',
      'Apri l’account appena creato › scheda «Chiavi» › «Aggiungi chiave» › «Crea nuova chiave» › JSON › «Crea»: il computer scarica un file .json.',
      'Copia l’indirizzo dell’account (finisce con iam.gserviceaccount.com), apri il foglio «questionario-e-mappatura-allievi» › «Condividi», incollalo come Editor e togli la spunta «Invia notifica».',
    ],
    doveIncollarla: 'Qui sotto, in «File della chiave»: scegli il file .json scaricato e tocca «Salva la chiave». Si salva nel Vault e non si mostra più; poi cancella il file dal computer.',
    comeCapireCheFunziona: 'L’app prova subito la chiave e il foglio e scrive «Google risponde e il foglio è condiviso». Qui sotto vedi quante righe sono scritte e quante aspettano; «Scrivi ora sul foglio» manda subito quelle in attesa.',
    seScade: 'La chiave non scade, ma si può revocare in Google Cloud. Se Google la rifiuta o il foglio non è più condiviso, qui compare l’errore e le righe restano in coda: si scrivono da sole appena la chiave o la condivisione tornano a posto.',
  },
}

export const ORDINE_CHIAVI: ChiaveId[] = ['instagram', 'fathom', 'calendario', 'google']
