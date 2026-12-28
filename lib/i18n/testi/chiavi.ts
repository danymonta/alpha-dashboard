import { GUIDE_CHIAVI, NON_IN_CHAT, type ChiaveId, type GuidaChiave } from '@/lib/impostazioni/chiavi'
import { bilingue } from '@/lib/i18n/lingua'
import { fraseScadePresto } from '@/lib/instagram/stato-token'

/**
 * Impostazioni › Chiavi e collegamenti (1.38.0) in the two languages: the page, the state
 * of every key and the step-by-step guides. The Italian guides are those of
 * lib/impostazioni/chiavi.ts, untouched (tests/chiavi.test.ts reads them); Meta, Fathom,
 * Anthropic, Groq and Vercel are named as their own English menus call them.
 */

const GUIDE_EN: Record<ChiaveId, GuidaChiave> = {
  instagram: {
    id: 'instagram',
    titolo: 'Instagram',
    aCosaServe: 'It reads the account’s DMs for the setter’s report, and the posts and reels for the content calendar.',
    passi: [
      'Open developers.facebook.com › My Apps › Alpha DM Reader.',
      'In the menu on the left go to Instagram › API setup with Instagram business login.',
      'At «1. Generate access tokens» tap «Generate token» next to @_danymonta. If Instagram asks, sign in with the account and allow.',
      'Copy the token that appears.',
      'There must be three permissions: instagram_business_basic, instagram_business_manage_messages and instagram_business_manage_insights. The third (the posts’ statistics) is enabled in App Review › Permissions and features, with Standard access. Without it the DMs and the posts work all the same, but views, saves and shares are missing.',
    ],
    doveIncollarla: 'In the «Access token» field below, then «Save the token». Spaces, line breaks or quotes are fine: the app cleans it.',
    comeCapireCheFunziona:
      'Below appears «Saved, expires on …» with the date. Then, in Settings › Instagram, «Recalculate yesterday» reads yesterday’s DMs again and says how many chats it read.',
    seScade:
      'The token lasts 60 days and the app renews it on its own every week. If it does not manage to, or if Meta refuses it (for example after the account’s password changes), from 7 days before the expiry you see the warning here and on the day itself it turns red: the DMs, the Insight and the posts stop until you paste a new token. Repeat the steps above.',
  },
  fathom: {
    id: 'fathom',
    titolo: 'Fathom',
    aCosaServe: 'It finds a call’s recording from the link the closer pastes and shows its transcript and summary on the call’s card.',
    passi: [
      'Open Fathom and go to My Settings › API Access.',
      'Tap «Generate Api Key».',
      'Copy the key. No webhook is needed.',
      'On Fathom, still in My Settings, turn off the use of the account’s data to improve their models; in link sharing choose «Only people added».',
    ],
    doveIncollarla: 'In the «API key» field below, then «Save the key».',
    comeCapireCheFunziona:
      'The app tries the key right away and writes «Fathom answers with this key.». In the state appears «Fathom is connected» with the day it was saved.',
    seScade:
      'If the key is revoked or no longer valid, the state shows the last error. The link pasted in the outcome sheet is saved all the same, but without a key no recordings are found and no calls are analysed. Generate a new one and paste it again.',
  },
  calendario: {
    id: 'calendario',
    titolo: 'Google Calendar (sales calls)',
    aCosaServe: 'It counts the sales calls booked every day from the calendar «Dany Discovery Call», with who is in target (25+ and «Yes» to the budget of the Calendly form). The booked calls of the whole dashboard come from there.',
    passi: [
      'Open Google Calendar on the computer and tap the gear › Settings.',
      'On the left, in «Settings for my calendars», choose «Dany Discovery Call».',
      'In «Access permissions for events» check that «Make available to public» is off: the calendar has the leads’ ages, incomes and names.',
      'Scroll down to «Integrate calendar» and copy the «Secret address in iCal format» (it ends with basic.ics and contains «private-»). Not the public address.',
    ],
    doveIncollarla: 'In the «Secret iCal address» field below, then «Save the address». It is saved in the Vault and never shown again.',
    comeCapireCheFunziona: 'The app reads the calendar right away and says how many calls it read. In Setter › Contacts appears «Calendar read» with the time; it reads it again every morning and every evening, and there you have «Refresh from the calendar».',
    seScade: 'The secret address does not expire. If you reset it in Google (or Google stops giving it) the reading fails and the error shows here: the booked calls stay the ones already read. Copy the new address and paste it again.',
  },
  google: {
    id: 'google',
    titolo: 'Google Sheets (onboarding questionnaires)',
    aCosaServe: 'It writes a row on the sheet «questionario-e-mappatura-allievi», tab «Risposte del modulo», for every questionnaire a client sends, with the same columns as the old Google Form; it clears it if the client withdraws the consent. It is the backup of the answers.',
    passi: [
      'Open console.cloud.google.com on the computer and choose the project of the Google login (the same as «Choose from Drive»).',
      'APIs & Services › Library: search «Google Sheets API» and tap «Enable».',
      'IAM & Admin › Service accounts › «Create service account»: name «alpha-foglio», no role, then «Done».',
      'Open the account just created › «Keys» tab › «Add key» › «Create new key» › JSON › «Create»: the computer downloads a .json file.',
      'Copy the address of the account (it ends with iam.gserviceaccount.com), open the sheet «questionario-e-mappatura-allievi» › «Share», paste it as Editor and untick «Notify people».',
    ],
    doveIncollarla: 'Below, in «Key file»: choose the downloaded .json file and tap «Save the key». It is saved in the Vault and never shown again; then delete the file from the computer.',
    comeCapireCheFunziona: 'The app tries the key and the sheet right away and writes «Google answers and the sheet is shared». Below you see how many rows are written and how many are waiting; «Write to the sheet now» sends the waiting ones at once.',
    seScade: 'The key does not expire, but it can be revoked in Google Cloud. If Google refuses it or the sheet is no longer shared, the error shows here and the rows stay in the queue: they are written by themselves as soon as the key or the sharing are fixed.',
  },
}

export const CHIAVI = bilingue(
  {
    errore: 'Impossibile caricare le chiavi e i collegamenti',
    caricamento: 'Caricamento delle chiavi',
    erroreDescrizione: 'Non siamo riusciti a caricare le chiavi e i collegamenti. Riprova fra un momento.',
    titolo: 'Chiavi e collegamenti',
    descrizione:
      'Tutto quello che l’app usa per parlare con Instagram, Fathom e Google: se ognuno funziona, quando scade e, in un pannello, come rigenerare la chiave. Le chiavi non tornano mai nella pagina e non vanno mai incollate in chat.',
    daSistemareScaduto: 'Il token di Instagram è scaduto o non è più valido.',
    daSistemareScadePresto: (giorni: number) => `Il token di Instagram ${fraseScadePresto(giorni).toLowerCase()}.`,
    avvisoScaduto: 'Token Instagram scaduto: generane uno nuovo dal pannello Meta e incollalo qui.',
    // the Instagram token
    nonCollegato: 'Non collegato',
    scaduto: (data: string | null) => `Scaduto${data ? ` il ${data}` : ''}`,
    rifiutato: 'Non più valido: Instagram lo ha rifiutato',
    scadeTra: (giorni: number) => fraseScadePresto(giorni),
    salvato: (data: string | null) => `Salvato${data ? `, scade il ${data}` : ''}`,
    rinnovaPrima: (giorni: number) =>
      `${fraseScadePresto(giorni)}: se non si rinnova da solo, incolla un token nuovo prima di allora.`,
    account: 'Account',
    primoCalcolo: 'Si legge dal token al primo calcolo',
    ultimoErrore: 'Ultimo errore',
    nessuno: 'Nessuno',
    notaInstagram:
      'Si salva cifrato, non si mostra più e si rinnova da solo ogni settimana finché resta valido. Chi lavora i DM, le chat escluse e «Ricalcola ieri» stanno in',
    instagramMessenger: 'Impostazioni › Instagram',
    // Fathom
    fathomNonRisponde: 'Non risponde bene',
    fathomCollegato: (data: string | null) => `Fathom è collegato${data ? `: chiave salvata il ${data}` : ''}.`,
    fathomNonCollegato:
      'Non collegato: senza la chiave l’app non trova le registrazioni. Il link incollato nel foglio dell’esito si salva lo stesso.',
    // the guide beside every key
    guida: {
      apri: 'Come si genera o si rigenera la chiave',
      comeFare: 'Come fare',
      doveIncollarla: 'Dove incollarla',
      comeCapire: 'Come capire che funziona',
      seScade: 'Cosa succede quando scade',
      nonInChat: NON_IN_CHAT,
      guide: GUIDE_CHIAVI,
    },
  },
  {
    errore: 'The keys and connections could not be loaded',
    caricamento: 'Loading the keys',
    erroreDescrizione: 'We could not load the keys and connections. Try again in a moment.',
    titolo: 'Keys and connections',
    descrizione:
      'Everything the app uses to talk to Instagram, Fathom and Google: whether each one works, when it expires and, in a panel, how to renew the key. Keys never come back to the page and must never be pasted in a chat.',
    daSistemareScaduto: 'The Instagram token has expired or is no longer valid.',
    daSistemareScadePresto: (giorni: number) => `The Instagram token expires in ${giorni === 1 ? '1 day' : `${giorni} days`}.`,
    avvisoScaduto: 'Instagram token expired: generate a new one from the Meta panel and paste it here.',
    nonCollegato: 'Not connected',
    scaduto: (data: string | null) => `Expired${data ? ` on ${data}` : ''}`,
    rifiutato: 'No longer valid: Instagram refused it',
    scadeTra: (giorni: number) => `Expires in ${giorni === 1 ? '1 day' : `${giorni} days`}`,
    salvato: (data: string | null) => `Saved${data ? `, expires on ${data}` : ''}`,
    rinnovaPrima: (giorni: number) =>
      `Expires in ${giorni === 1 ? '1 day' : `${giorni} days`}: if it does not renew on its own, paste a new token before then.`,
    account: 'Account',
    primoCalcolo: 'Read from the token at the first calculation',
    ultimoErrore: 'Last error',
    nessuno: 'None',
    notaInstagram:
      'It is saved encrypted, never shown again and renews on its own every week while it stays valid. Who works the DMs, the excluded chats and «Recalculate yesterday» are in',
    instagramMessenger: 'Settings › Instagram',
    fathomNonRisponde: 'Not answering properly',
    fathomCollegato: (data: string | null) => `Fathom is connected${data ? `: key saved on ${data}` : ''}.`,
    fathomNonCollegato:
      'Not connected: without the key the app cannot find the recordings. The link pasted in the outcome sheet is saved all the same.',
    guida: {
      apri: 'How to generate or renew the key',
      comeFare: 'How to do it',
      doveIncollarla: 'Where to paste it',
      comeCapire: 'How to tell it works',
      seScade: 'What happens when it expires',
      nonInChat: 'Never paste a key in a chat: only here or on Vercel. If it happened, rotate it.',
      guide: GUIDE_EN,
    },
  },
)
