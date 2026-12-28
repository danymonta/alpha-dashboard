import { aggiungiGiorni, giornoEsteso, oggiRoma } from '@/lib/date'
import { formato, GIORNI_EN, parseDataISO } from '@/lib/format'
import { bilingue, type Lingua } from '@/lib/i18n/lingua'

/**
 * Impostazioni › Instagram in the two languages: the page, the token and the exclusion
 * forms, «Ricalcola ieri». The usernames and the reasons are the team's own and stay as written.
 */

/** "ieri, mercoledì 07/10/2026" (giornoEsteso); "yesterday, Wednesday 07 Oct 2026". */
export function giornoEstesoIn(iso: string, lingua: Lingua, oggi: string = oggiRoma()): string {
  if (lingua === 'it') return giornoEsteso(iso, oggi)
  const relativo = iso === oggi ? 'today, ' : iso === aggiungiGiorni(oggi, -1) ? 'yesterday, ' : ''
  return `${relativo}${GIORNI_EN[parseDataISO(iso).getDay()]} ${formato('en').formatData(iso)}`
}

const chatLetteIt = (n: number) => (n === 1 ? '1 chat letta' : `${n} chat lette`)
const incerteIt = (n: number) =>
  n === 0 ? '' : `, ${n === 1 ? '1 letta' : `${n} lette`} solo in parte (Instagram dà gli ultimi 20 messaggi di ogni chat)`
const chatLetteEn = (n: number) => (n === 1 ? '1 chat read' : `${n} chats read`)
const incerteEn = (n: number) =>
  n === 0 ? '' : `, ${n === 1 ? '1' : `${n}`} read only in part (Instagram gives the last 20 messages of each chat)`


export const INSTAGRAM_IMPOSTAZIONI = bilingue(
  {
    pagina: {
      errore: 'Impossibile caricare il collegamento di Instagram',
      erroreDescrizione: 'Non siamo riusciti a caricare il collegamento di Instagram. Riprova fra un momento.',
      personaEliminata: 'Persona eliminata',
      titolo: 'Instagram',
      descrizione:
        'Ogni notte, dopo mezzanotte, i DM dell’account precompilano il report del giorno prima. Il setter lo conferma o lo corregge in Oggi, e puoi farlo anche tu nella pagina Setter: vale la prima scelta.',
      vaiAChiavi: 'Vai a Chiavi e collegamenti: il token si incolla lì, con la guida per generarlo.',
      collegamento: 'Collegamento',
      token: 'Token',
      ultimoCalcolo: 'Ultimo calcolo',
      chatLette: chatLetteIt,
      ancoraNessuno: 'Ancora nessuno',
      postEReel: 'Post e reel',
      pubblicati: 'Pubblicati',
      lettiOgniNotte: 'Letti ogni notte per il calendario dei contenuti',
      ultimaLettura: (quando: string, letti: number | null) =>
        `(ultimo: ${quando}${letti !== null ? `, ${letti} post` : ''})`,
      nessunaLettura: ' (ancora nessuna lettura)',
      tokenDescrizione:
        'Il token di Instagram si incolla, e si rigenera quando scade, in',
      chiaviECollegamenti: 'Chiavi e collegamenti',
      conGuida: ', con la guida passo passo.',
      chiLavora: 'Chi lavora i DM',
      chiLavoraDescrizione: 'I numeri calcolati ogni notte vanno a questa persona da confermare.',
      nessunSetter: 'Nel team non c’è un setter attivo: invitalo da',
      team: 'Team',
      poiSceglilo: ', poi sceglilo qui.',
      escluse: 'Chat escluse',
      escluseDescrizione:
        'Le chat Instagram con questi account (personale, team, clienti, amici) non contano mai nella proposta.',
      nessunaEsclusa: 'Nessuna chat esclusa: contano tutte le chat dell’account.',
      ricalcola: 'Ricalcola ieri',
      ricalcolaDescrizione:
        'Rilegge i DM di ieri e rifà la proposta, per esempio dopo un token nuovo. I numeri qui non compaiono: la proposta la trovi in',
      daApprovare: 'Setter › Tracciamento da approvare',
      eInOggi: (chi: string) => `e ${chi} in Oggi: vale la prima scelta, tua o sua.`,
      ilSetterScelto: 'il setter scelto',
      primaToken: 'Prima salva il token.',
      primaSetter: 'Prima scegli chi lavora i DM.',
      primaSetterAttivo: 'Prima scegli un setter attivo per i DM.',
    },
    token: {
      incolla: 'Incolla il token copiato dal pannello Meta.',
      salvato: (data: string | null) => (data ? `Token salvato, scade il ${data}` : 'Token salvato'),
      nuovo: 'Token nuovo',
      accesso: 'Token di accesso',
      sostituisci: 'Incolla qui per sostituirlo',
      incollaQui: 'Incolla qui il token',
      salva: 'Salva il token',
      cosa: 'il token di Instagram',
      tolto: 'Token tolto',
      togli: 'Togli il token',
      conseguenze: [
        'La proposta di ogni notte si ferma finché non incolli un token nuovo, e con lei la lettura dei post per il calendario dei contenuti.',
        'Chi lavora i DM e le chat escluse restano come sono.',
      ],
    },
    setter: {
      setter: 'Setter',
      nessuno: 'Nessuno: la proposta si ferma',
      nonAttivo: (nome: string) => `${nome} (non è più un setter attivo)`,
      avviso: (nome: string) =>
        `${nome} non è più un setter attivo: la proposta non parte finché non scegli un altro setter.`,
      salva: 'Salva la scelta',
      lavora: (nome: string) => `I DM di Instagram li lavora ${nome}`,
      nessunoLavora: 'Nessuno lavora i DM: la proposta si ferma',
    },
    esclusione: {
      cosa: (username: string) => `l’esclusione di @${username}`,
      nonPiu: (username: string) => `@${username} non è più esclusa`,
      conseguenza: 'Le sue chat tornano a contare nella proposta, dalla notte dopo.',
      esclusa: (username: string) => `@${username} esclusa: le sue chat non contano`,
      form: 'Escludi una chat',
      username: 'Username',
      esempioUsername: 'nome.utente',
      motivo: 'Motivo (facoltativo)',
      esempioMotivo: 'Es. cliente, amico, account del team',
      escludi: 'Escludi la chat',
    },
    ricalcolo: {
      ilSetter: 'il setter',
      bottone: 'Ricalcola ieri',
      leggo: (giorno: string) => `Leggo i DM di ${giorno}: può volerci qualche minuto.`,
      giaDecisa: (giorno: string, lette: number, incerte: number) =>
        `La proposta di ${giorno} era già stata confermata o scartata: resta com’è. ${chatLetteIt(lette)}${incerteIt(incerte)}.`,
      ricalcolata: (giorno: string, chi: string, lette: number, incerte: number) =>
        `Proposta di ${giorno} ricalcolata per ${chi}: ${chatLetteIt(lette)}${incerteIt(incerte)}.`,
    },
  },
  {
    pagina: {
      errore: 'The Instagram connection could not be loaded',
      erroreDescrizione: 'We could not load the Instagram connection. Try again in a moment.',
      personaEliminata: 'Deleted person',
      titolo: 'Instagram',
      descrizione:
        'Every night, after midnight, the account’s DMs prefill the report of the day before. The setter confirms or corrects it in Today, and you can do it too on the Setter page: the first choice counts. The DMs of the last 24 hours of Instagram and Messenger also go into the Insight: Claude analyses them and the back office keeps them for at most 30 days.',
      vaiAChiavi: 'Go to Keys and connections: the token is pasted there, with the guide to generate it.',
      collegamento: 'Connection',
      token: 'Token',
      ultimoCalcolo: 'Last calculation',
      chatLette: chatLetteEn,
      ancoraNessuno: 'None yet',
      postEReel: 'Posts and reels',
      pubblicati: 'Published',
      lettiOgniNotte: 'Read every night for the content calendar',
      ultimaLettura: (quando: string, letti: number | null) =>
        `(last: ${quando}${letti !== null ? `, ${letti} ${letti === 1 ? 'post' : 'posts'}` : ''})`,
      nessunaLettura: ' (no reading yet)',
      tokenDescrizione:
        'The Instagram token is pasted, and renewed when it expires, in',
      chiaviECollegamenti: 'Keys and connections',
      conGuida: ', with the step-by-step guide.',
      chiLavora: 'Who works the DMs',
      chiLavoraDescrizione: 'The numbers calculated every night go to this person to confirm.',
      nessunSetter: 'There is no active setter in the team: invite one from',
      team: 'Team',
      poiSceglilo: ', then choose them here.',
      escluse: 'Excluded chats',
      escluseDescrizione:
        'The Instagram chats with these accounts (personal, team, clients, friends) never count in the proposal.',
      nessunaEsclusa: 'No excluded chats: every chat of the account counts.',
      ricalcola: 'Recalculate yesterday',
      ricalcolaDescrizione:
        'It reads yesterday’s DMs again and redoes the proposal, for example after a new token. The numbers do not appear here: you find the proposal in',
      daApprovare: 'Setter › Tracking to approve',
      eInOggi: (chi: string) => `and ${chi} in Today: the first choice counts, yours or theirs.`,
      ilSetterScelto: 'the chosen setter',
      primaToken: 'Save the token first.',
      primaSetter: 'Choose who works the DMs first.',
      primaSetterAttivo: 'Choose an active setter for the DMs first.',
    },
    token: {
      incolla: 'Paste the token copied from the Meta panel.',
      salvato: (data: string | null) => (data ? `Token saved, expires on ${data}` : 'Token saved'),
      nuovo: 'New token',
      accesso: 'Access token',
      sostituisci: 'Paste here to replace it',
      incollaQui: 'Paste the token here',
      salva: 'Save the token',
      cosa: 'the Instagram token',
      tolto: 'Token removed',
      togli: 'Remove the token',
      conseguenze: [
        'The nightly proposal stops until you paste a new token, and with it the reading of the posts for the content calendar.',
        'Who works the DMs and the excluded chats stay as they are.',
      ],
    },
    setter: {
      setter: 'Setter',
      nessuno: 'Nobody: the proposal stops',
      nonAttivo: (nome: string) => `${nome} (no longer an active setter)`,
      avviso: (nome: string) => `${nome} is no longer an active setter: the proposal does not start until you choose another setter.`,
      salva: 'Save the choice',
      lavora: (nome: string) => `${nome} works the Instagram DMs`,
      nessunoLavora: 'Nobody works the DMs: the proposal stops',
    },
    esclusione: {
      cosa: (username: string) => `the exclusion of @${username}`,
      nonPiu: (username: string) => `@${username} is no longer excluded`,
      conseguenza: 'Their chats count again in the proposal, from the next night.',
      esclusa: (username: string) => `@${username} excluded: their chats do not count`,
      form: 'Exclude a chat',
      username: 'Username',
      esempioUsername: 'user.name',
      motivo: 'Reason (optional)',
      esempioMotivo: 'E.g. client, friend, team account',
      escludi: 'Exclude the chat',
    },
    ricalcolo: {
      ilSetter: 'the setter',
      bottone: 'Recalculate yesterday',
      leggo: (giorno: string) => `Reading the DMs of ${giorno}: it may take a few minutes.`,
      giaDecisa: (giorno: string, lette: number, incerte: number) =>
        `The proposal of ${giorno} was already confirmed or discarded: it stays as it is. ${chatLetteEn(lette)}${incerteEn(incerte)}.`,
      ricalcolata: (giorno: string, chi: string, lette: number, incerte: number) =>
        `Proposal of ${giorno} recalculated for ${chi}: ${chatLetteEn(lette)}${incerteEn(incerte)}.`,
    },
  },
)
