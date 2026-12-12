import 'server-only'

import type { ToolAnnotations } from '@modelcontextprotocol/server'
import type { z } from 'zod'

import { RUOLI_MARKETING, RUOLI_MCP, type LivelloPm } from '@/lib/auth/roles'

import { ETICHETTA_MODELLO, SEZIONI } from '@/lib/marketing/etichette'

import {
  cambiaStatus,
  creaContenuti,
  elencoContenuti,
  eliminaContenutoPerClaude,
  etichetteContenuti,
  guidaContenuti,
  leggiContenutoPerClaude,
  modificaContenutoPerClaude,
  profiloClienteIdeale,
  scriviSezione,
  type EsitoStrumento,
} from './contenuti'
import { isRuoloMcp, type ContestoMcp, type RuoloMcp } from './contesto'
import { ETICHETTE, TESTO_GRUPPI, elencoEtichette } from './etichette'
import {
  cambiaStatusSchema,
  creaContenutiSchema,
  elencoContenutiSchema,
  eliminaContenutoSchema,
  etichetteContenutiSchema,
  guidaContenutiSchema,
  icpSchema,
  leggiContenutoSchema,
  modificaContenutoSchema,
  scriviSezioneSchema,
  spuntiSchema,
} from './schemi'
import * as call from './call'
import * as classifica from './classifica'
import * as clienti from './clienti'
import * as economics from './economics'
import * as progetti from './progetti'
import * as sc from './schemi-call'
import * as scl from './schemi-classifica'
import * as se from './schemi-economics'
import * as sp from './schemi-progetti'
import * as sv from './schemi-vendite'
import { spuntiPerClaude } from './spunti'
import * as vendite from './vendite'

/**
 * The MCP tools: the content calendar (09/10/2026, admin, video editor and
 * marketing), since 22/10/2026 (Claude a 360 gradi, phase 1) projects, lists,
 * tasks, notes and time for every role, since 23/10/2026 calls, leads and
 * outcomes (phase 2), clients, sales and instalments (phase 3), costs,
 * commissions, goals, the Panoramica's economics and the team (phase 4), each
 * with the person's own permissions in the app. Name, title, description, input, annotations,
 * roles, project levels and handler. Descriptions are
 * in Italian with the exact Notion labels (built from lib/marketing/etichette.ts)
 * and say what a tool does; how Claude behaves is in the server instructions.
 *
 * Annotations are honest: a tool that writes is never read-only, and an update
 * replaces values, so it is destructive (Claude asks before each call). The
 * creation is additive: it can be allowed once for all.
 */

export type Strumento = {
  nome: string
  titolo: string
  descrizione: string
  input: z.ZodTypeAny
  annotazioni: ToolAnnotations
  /** a write tool: counted by the write limit */
  scrive: boolean
  ruoli: readonly RuoloMcp[]
  /** The project levels that see the tool (who manages projects), when it depends on them. */
  livelli?: readonly LivelloPm[]
  esegui: (args: unknown, ctx: ContestoMcp) => Promise<EsitoStrumento>
}

/** The calendar is the Marketing area's, from Claude too. */
const MARKETING: readonly RuoloMcp[] = RUOLI_MARKETING
/** Projects and time: every role has the Projects area. */
const TUTTI: readonly RuoloMcp[] = RUOLI_MCP
/** Who creates and manages projects (pm_crea_progetto, pm_puo_gestire). */
const GESTISCE: readonly LivelloPm[] = ['admin', 'manager']
/** The call tools' roles (phase 2). */
const CALL_TUTTI: readonly RuoloMcp[] = ['admin', 'setter', 'closer']
const CALL_CLOSER: readonly RuoloMcp[] = ['admin', 'closer']
const CALL_SETTER: readonly RuoloMcp[] = ['admin', 'setter']
/** Clients, sales and instalments (phase 3). */
const SOLO_ADMIN: readonly RuoloMcp[] = ['admin']
const VENDITE: readonly RuoloMcp[] = ['admin', 'closer']

function strumento<S extends z.ZodTypeAny>(definizione: {
  nome: string
  titolo: string
  descrizione: string
  input: S
  lettura: boolean
  distruttivo?: boolean
  idempotente: boolean
  ruoli?: readonly RuoloMcp[]
  livelli?: readonly LivelloPm[]
  esegui: (args: z.output<S>, ctx: ContestoMcp) => Promise<EsitoStrumento>
}): Strumento {
  const annotazioni: ToolAnnotations = definizione.lettura
    ? { title: definizione.titolo, readOnlyHint: true, idempotentHint: true, openWorldHint: false }
    : {
        title: definizione.titolo,
        readOnlyHint: false,
        destructiveHint: definizione.distruttivo ?? true,
        idempotentHint: definizione.idempotente,
        openWorldHint: false,
      }
  return {
    nome: definizione.nome,
    titolo: definizione.titolo,
    descrizione: definizione.descrizione,
    input: definizione.input,
    annotazioni,
    scrive: !definizione.lettura,
    ruoli: definizione.ruoli ?? MARKETING,
    ...(definizione.livelli ? { livelli: definizione.livelli } : {}),
    // the SDK hands over what the schema's validate returned: z.output<S>
    esegui: (args, ctx) => definizione.esegui(args as z.output<S>, ctx),
  }
}

const STATUS = elencoEtichette(ETICHETTE.status)
const REEL = ETICHETTA_MODELLO.reel
const CAROUSEL = ETICHETTA_MODELLO.carousel

/** «messaggio = Topic / Main Message (Reel Topic) o Idea/Message (Carousel Topic); …» */
const CHIAVI_SEZIONI = [
  `messaggio = ${SEZIONI.reel.messaggio} (${REEL}) o ${SEZIONI.carousel.messaggio} (${CAROUSEL})`,
  `bozza = ${SEZIONI.reel.bozza} o ${SEZIONI.carousel.bozza}`,
  `commenti = ${SEZIONI.reel.commenti}`,
  `finale = ${SEZIONI.reel.finale} o ${SEZIONI.carousel.finale}`,
].join('; ')

export const STRUMENTI: readonly Strumento[] = [
  strumento({
    nome: 'etichette_contenuti',
    titolo: 'Etichette del calendario',
    descrizione: `Le etichette del calendario: Reel Type e Format come sono adesso nell’app (la persona li crea e li colora: nome, codice e colore di ognuno; tu non ne crei), Status (${STATUS}) nei gruppi ${TESTO_GRUPPI}, i modelli ${REEL} e ${CAROUSEL} con i nomi delle loro sezioni, lo scheletro della bozza di un reel e i limiti dei campi. Usala prima di scrivere un Reel Type o un Format, e quando non sei sicuro di un’etichetta o di un limite.`,
    input: etichetteContenutiSchema,
    lettura: true,
    idempotente: true,
    esegui: (_args, ctx) => etichetteContenuti(ctx),
  }),
  strumento({
    nome: 'elenco_contenuti',
    titolo: 'Elenco dei contenuti',
    descrizione:
      'Cerca i contenuti del calendario, dalla Post Date più recente; quelli senza Post Date vengono per ultimi. Filtri facoltativi: mese (AAAA-MM) o da/a (AAAA-MM-GG, sulla Post Date), senza_data, Status, gruppo di Status, Reel Type, Format, modello, cerca (un pezzo del Name così com’è, maiuscole e minuscole a parte: più parole valgono solo se nel Name sono di seguito). Restituisce solo le proprietà, mai i testi delle sezioni: per quelli usa leggi_contenuto. Al massimo 100 contenuti (50 se non dici altro), con il totale e i numeri per gruppo di Status.',
    input: elencoContenutiSchema,
    lettura: true,
    idempotente: true,
    esegui: elencoContenuti,
  }),
  strumento({
    nome: 'leggi_contenuto',
    titolo: 'Leggi un contenuto',
    descrizione: `Un contenuto con le proprietà e i testi (Markdown) delle sezioni del suo modello: ${CHIAVI_SEZIONI}. Per ogni sezione dà l’impronta, che serve a scrivi_sezione per non sovrascrivere un testo cambiato da qualcun altro, e la versione delle proprietà, che serve a modifica_contenuto. Una sezione non si taglia mai: se i testi insieme superano 45.000 caratteri, quelle che non entrano vanno lette a parte con il parametro sezioni.`,
    input: leggiContenutoSchema,
    lettura: true,
    idempotente: true,
    esegui: leggiContenutoPerClaude,
  }),
  strumento({
    nome: 'icp',
    titolo: 'Profilo del cliente ideale',
    descrizione:
      'Il profilo del cliente ideale di Percorso Alpha (ICP), in Markdown, con il giorno in cui è stato scritto: chi è, da dove parte, cosa lo blocca e cosa vuole, cosa ha già provato e perché ha mollato, perché sceglie Dany, le obiezioni, le frasi con cui parla di sé, i segnali che è in target e le indicazioni per i contenuti di attrazione (TOF), consapevolezza (MOF) e conversione (BOF). Anonimo: solo pattern e frasi, mai nomi.',
    input: icpSchema,
    lettura: true,
    idempotente: true,
    esegui: () => profiloClienteIdeale(),
  }),
  strumento({
    nome: 'guida_contenuti',
    titolo: 'Guida di Dany ai contenuti',
    descrizione:
      'La guida di Dany ai contenuti di Percorso Alpha, in Markdown, con il giorno in cui è stata scritta: il contesto del brand, il tono di voce e le frasi vietate, il formato degli script (prosa, indicazioni visive tra parentesi, nessun elenco), il funnel (attrazione, consapevolezza, conversione), le regole di ogni fase, la libreria degli hook, le regole delle CTA, della caption e delle stories, i template e le regole su proof e specificità. Con parte punteggio anche come si valuta un reel (pesi, criteri, penalità, fasce) e come si rifà. Senza prezzi: il cliente ideale resta quello di icp. Senza parte dà le linee guida.',
    input: guidaContenutiSchema,
    lettura: true,
    idempotente: true,
    esegui: guidaContenuti,
  }),
  strumento({
    nome: 'spunti_contenuti',
    titolo: 'Spunti per i contenuti',
    descrizione:
      'Gli ultimi spunti che Claude ha scritto per chi fa i contenuti (gli stessi della scheda Spunti dell’app, che si chiedono dall’app), in sola lettura: in breve, cosa funziona, cosa chiedono i lead, le obiezioni da anticipare, le domande da trasformare in contenuti, cosa mantenere, cambiare e potenziare, e le idee pronte per il calendario (anche caroselli), con il perché di ognuna. Sono temi a parole, senza nomi né cifre di persone: nascono da reel, DM, note del setting e call, e dicono da dove vengono, mai quanti. Senza parametri dà i più recenti; con settimana (AAAA-MM-GG) quelli che coprono quel giorno. Per creare un contenuto da un’idea usa crea_contenuti.',
    input: spuntiSchema,
    lettura: true,
    idempotente: true,
    esegui: spuntiPerClaude,
  }),
  strumento({
    nome: 'crea_contenuti',
    titolo: 'Crea contenuti',
    descrizione: `Crea da 1 a 20 contenuti nel calendario, ognuno con le proprietà di Notion e, se vuoi, i testi delle sezioni. Modello: ${REEL} (predefinito) o ${CAROUSEL}; un ${REEL} senza bozza nasce con lo scheletro Hook / Line / Line / … / CTA. Status predefinito Not started. Name obbligatorio, al massimo 300 caratteri; Post Date facoltativa (AAAA-MM-GG, anche nel futuro); Reel Type e Format sono il nome (o il codice) di un’etichetta che c’è già nell’app, quelle valide le dà etichette_contenuti (se non c’è, l’errore le elenca; da qui non se ne creano); Inspiration e URL sono link interi (https://…), URL è il link del post pubblicato (instagram.com/reel/… o /p/…) e mai un link di condivisione (instagram.com/share/…); Audio al massimo 200 caratteri; View Count un intero. Ogni sezione al massimo 30.000 caratteri, in Markdown (${CHIAVI_SEZIONI}). Restituisce l’esito di ogni contenuto, con le sue proprietà e la versione: uno che non va non ferma gli altri.`,
    input: creaContenutiSchema,
    lettura: false,
    // it only adds contents: the person can allow it once for all
    distruttivo: false,
    idempotente: false,
    esegui: creaContenuti,
  }),
  strumento({
    nome: 'modifica_contenuto',
    titolo: 'Modifica le proprietà',
    descrizione:
      'Cambia una o più proprietà di un contenuto: Name, Modello, Reel Type, Format, Status, Post Date, Inspiration, Audio, URL, View Count. Passa solo quelle da cambiare; null svuota un campo (Name, Modello e Status non si svuotano). Serve l’ultima versione che hai: da leggi_contenuto, elenco_contenuti o dalla risposta dell’ultima scrittura su quel contenuto (crea_contenuti, cambia_status, scrivi_sezione, modifica_contenuto), che la dà insieme ai valori attuali: ogni scrittura la cambia. Se nel frattempo qualcun altro l’ha cambiato non salva niente e restituisce i valori attuali con la loro versione. Salvato, restituisce le proprietà con la versione nuova. Per i testi usa scrivi_sezione; per lo Status da solo basta cambia_status.',
    input: modificaContenutoSchema,
    lettura: false,
    idempotente: true,
    esegui: modificaContenutoPerClaude,
  }),
  strumento({
    nome: 'cambia_status',
    titolo: 'Cambia lo Status',
    descrizione: `Mette lo Status di un contenuto: ${STATUS}, nei gruppi ${TESTO_GRUPPI}. Come il tocco sullo Status nell’app: vale l’ultimo, senza versione. Restituisce le proprietà con la versione nuova.`,
    input: cambiaStatusSchema,
    lettura: false,
    idempotente: true,
    esegui: cambiaStatus,
  }),
  strumento({
    nome: 'scrivi_sezione',
    titolo: 'Scrivi una sezione',
    descrizione: `Scrive il testo, in Markdown, di una sezione di un contenuto al posto di quello che c’è: ${CHIAVI_SEZIONI}. Serve l’impronta più recente che hai di quella sezione, da leggi_contenuto o dalla risposta dell’ultimo scrivi_sezione su quella sezione («salvata» o «cambiata»): ogni scrittura la cambia. Se nel frattempo qualcun altro ha cambiato il testo non salva niente e restituisce il testo attuale con la sua impronta. Salvata, restituisce la nuova impronta e le proprietà con la versione nuova. Un testo vuoto svuota la sezione. Al massimo 30.000 caratteri; righe vuote in cima e spazi in fondo si tolgono.`,
    input: scriviSezioneSchema,
    lettura: false,
    idempotente: true,
    esegui: scriviSezione,
  }),
  strumento({
    nome: 'elimina_contenuto',
    titolo: 'Elimina un contenuto',
    descrizione:
      'Elimina per sempre un contenuto con i suoi testi (solo admin). Per toglierlo dal lavoro senza eliminarlo c’è lo Status Canceled. Vuole l’id e il Name esatto letto con leggi_contenuto: se il Name non coincide non elimina niente. Su Instagram e su Notion non cambia niente.',
    input: eliminaContenutoSchema,
    lettura: false,
    idempotente: true,
    ruoli: ['admin'],
    esegui: eliminaContenutoPerClaude,
  }),
  ...strumentiProgetti(),
  ...strumentiCall(),
  ...strumentiVendite(),
  ...strumentiEconomics(),
  ...strumentiClassifica(),
]

/**
 * The tools of a role and of its project level. Every active role gets this
 * far (the route answers 403 to a deactivated account): an unknown role here
 * is a bug, never an empty server. Without a level only the tools that do not
 * depend on it.
 */
export function strumentiPer(ruolo: string, livello?: LivelloPm | null): Strumento[] {
  if (!isRuoloMcp(ruolo)) throw new Error('ruolo non ammesso al server MCP')
  const effettivo: LivelloPm | null = ruolo === 'admin' ? 'admin' : (livello ?? null)
  return STRUMENTI.filter(
    (s) => s.ruoli.includes(ruolo) && (!s.livelli || (effettivo !== null && s.livelli.includes(effettivo))),
  )
}

/**
 * Projects, lists, tasks, notes and time (Claude a 360 gradi, phase 1,
 * 22/10/2026), every role, with the person's own permissions in the app.
 * Nothing here deletes: no task, project, note or time entry is removed from
 * Claude. Ids come from the reads; Claude works by name through them.
 */
function strumentiProgetti(): Strumento[] {
  return [
    strumento({
      nome: 'elenco_progetti',
      titolo: 'Elenco dei progetti',
      descrizione:
        'I progetti che la persona vede nell’app (l’admin dei progetti tutti, gli altri quelli di cui sono membri), per nome, con id, stato, reparto, date, avanzamento dei task e se li gestisce. Quello di un cliente porta il suo nome. Filtri facoltativi: cerca (un pezzo del nome) e stato. Al massimo 100 (50 se non dici altro).',
      input: sp.elencoProgettiSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.elencoProgetti,
    }),
    strumento({
      nome: 'leggi_progetto',
      titolo: 'Leggi un progetto',
      descrizione:
        'Un progetto nel dettaglio: stato, date, responsabile, coach (progetti dei clienti), le liste (tappe) con i loro id, i task aperti con id, lista, scadenza, priorità e assegnatari (con completati anche gli ultimi completati), i membri con id e ruolo, e le ultime note. Serve per gli id dei task, delle liste e delle persone del progetto.',
      input: sp.leggiProgettoSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.leggiProgetto,
    }),
    strumento({
      nome: 'persone_del_team',
      titolo: 'Persone del team',
      descrizione: 'Le persone attive del team, con id, nome e ruolo: per aggiungere un membro a un progetto, scegliere il coach o assegnare un task.',
      input: sp.senzaInputSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      esegui: (_args, ctx) => progetti.personeDelTeam(ctx),
    }),
    strumento({
      nome: 'reparti_e_modelli',
      titolo: 'Reparti e modelli',
      descrizione: 'I reparti attivi e i modelli di progetto, con i loro id: servono a crea_progetto.',
      input: sp.senzaInputSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: (_args, ctx) => progetti.repartiEModelli(ctx),
    }),
    strumento({
      nome: 'miei_task',
      titolo: 'I miei task',
      descrizione:
        'I task aperti assegnati alla persona che ha collegato Claude, in tutti i suoi progetti, per scadenza, con id, progetto, stato, priorità e ritardo; con completati anche gli ultimi 30 completati. Solo i suoi.',
      input: sp.mieiTaskSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.mieiTask,
    }),
    strumento({
      nome: 'mio_tempo',
      titolo: 'Il mio tempo',
      descrizione:
        'Il tempo registrato dalla persona che ha collegato Claude nel periodo (di base il mese in corso; ultimi_giorni o da e a): totale, per giorno, per progetto e per task, contati dall’app, le voci più recenti con voce_id (per modifica_tempo) e il timer acceso, se c’è. Con progetto_id o task_id solo il tempo lì. Solo il suo tempo: i totali sono già sommati.',
      input: sp.mioTempoSchema,
      lettura: true,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.mioTempo,
    }),
    strumento({
      nome: 'tempo_team',
      titolo: 'Tempo del team',
      descrizione:
        'Il tempo già dichiarato dal team nel periodo, come Tempo › Team: per persona, in ordine alfabetico, il totale, i progetti e i task con più tempo e le ultime voci. Facoltativi persona_id (da persone_del_team) e progetto_id. Mai i timer accesi; compare solo chi ha registrato qualcosa.',
      input: sp.tempoTeamSchema,
      lettura: true,
      idempotente: true,
      ruoli: ['admin'],
      esegui: progetti.tempoTeam,
    }),
    strumento({
      nome: 'crea_progetto',
      titolo: 'Crea un progetto',
      descrizione:
        'Crea un progetto in un reparto (id da reparti_e_modelli), con nome, descrizione e date facoltative; da un modello nascono le sue liste e i suoi task, datati dall’inizio. Membri: chi crea più le persone dette. Mai il progetto di un cliente: nasce da solo quando il cliente paga. Restituisce il progetto_id.',
      input: sp.creaProgettoSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.creaProgetto,
    }),
    strumento({
      nome: 'modifica_progetto',
      titolo: 'Modifica un progetto',
      descrizione:
        'Cambia nome, descrizione, stato (attivo, in_pausa, completato, archiviato), reparto, date o responsabile di un progetto che la persona gestisce. Passa solo quello che cambia. Il cliente di un progetto non si cambia da qui.',
      input: sp.modificaProgettoSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.modificaProgetto,
    }),
    strumento({
      nome: 'aggiungi_membro',
      titolo: 'Aggiungi un membro',
      descrizione: 'Aggiunge una persona del team (id da persone_del_team) a un progetto che la persona gestisce. Da qui non si toglie nessuno.',
      input: sp.membroProgettoSchema,
      lettura: false,
      distruttivo: false,
      idempotente: true,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.aggiungiMembro,
    }),
    strumento({
      nome: 'scegli_coach',
      titolo: 'Scegli il coach',
      descrizione:
        'Sceglie il coach del progetto di un cliente, come «Scegli il coach» nell’app: il coach entra nel progetto e prende i task principali senza nessuno e quelli del coach di prima; i task di un ruolo (la parte alimentare) vanno a una persona attiva con quel ruolo.',
      input: sp.membroProgettoSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.scegliCoach,
    }),
    strumento({
      nome: 'crea_lista',
      titolo: 'Crea una lista',
      descrizione: 'Aggiunge una lista (tappa) in fondo a un progetto che la persona gestisce, con nome e date facoltative. Restituisce il lista_id.',
      input: sp.creaListaSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.creaLista,
    }),
    strumento({
      nome: 'modifica_lista',
      titolo: 'Modifica una lista',
      descrizione: 'Cambia nome, descrizione o date di una lista di un progetto che la persona gestisce. Passa solo quello che cambia.',
      input: sp.modificaListaSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      livelli: GESTISCE,
      esegui: progetti.modificaLista,
    }),
    strumento({
      nome: 'crea_task',
      titolo: 'Crea un task',
      descrizione:
        'Aggiunge un task a un progetto di cui la persona fa parte, in una lista o fuori, o come sotto-task, con assegnatari (membri del progetto) e, se vuoi, descrizione, priorità (bassa, media, alta, urgente), inizio, scadenza e stima. Restituisce il task con il suo id.',
      input: sp.creaTaskSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: TUTTI,
      esegui: progetti.creaTask,
    }),
    strumento({
      nome: 'modifica_task',
      titolo: 'Modifica un task',
      descrizione:
        'Cambia titolo, stato (da_fare, in_corso, in_revisione, completato), priorità, descrizione, date, stima, lista o assegnatari di un task: chi gestisce il progetto ogni task, gli altri quelli creati da loro o assegnati a loro. Passa solo quello che cambia; assegnatari è l’elenco intero.',
      input: sp.modificaTaskSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.modificaTask,
    }),
    strumento({
      nome: 'completa_task',
      titolo: 'Completa un task',
      descrizione: 'Segna completato un task (con completato false lo riapre), come la spunta nell’app. I task del percorso di un cliente raccolgono il tempo: si completano solo quando la persona lo chiede.',
      input: sp.completaTaskSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.completaTask,
    }),
    strumento({
      nome: 'aggiungi_nota',
      titolo: 'Aggiungi una nota',
      descrizione: 'Scrive una nota in un progetto di cui la persona fa parte, per un giorno (di base oggi). Le note lette sono in leggi_progetto. Da qui si aggiungono soltanto.',
      input: sp.aggiungiNotaSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: TUTTI,
      esegui: progetti.aggiungiNota,
    }),
    strumento({
      nome: 'registra_tempo',
      titolo: 'Registra il tempo',
      descrizione:
        'Registra il tempo della persona che ha collegato Claude su un progetto (e un task) di cui fa parte, per oggi o un giorno passato: una durata, o la fascia dalle–alle nel suo giorno. Solo il suo tempo. Restituisce il voce_id.',
      input: sp.registraTempoSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: TUTTI,
      esegui: progetti.registraTempo,
    }),
    strumento({
      nome: 'modifica_tempo',
      titolo: 'Correggi il tempo',
      descrizione:
        'Corregge una voce del proprio tempo (voce_id da mio_tempo o dalla risposta di registra_tempo): progetto, task, giorno, durata o fascia, nota. Passa solo quello che cambia: una durata toglie la fascia, una fascia dà i minuti. Mai il tempo di un altro.',
      input: sp.modificaTempoSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.modificaTempo,
    }),
    strumento({
      nome: 'avvia_timer',
      titolo: 'Avvia il timer',
      descrizione: 'Avvia il timer della persona su un progetto (e un task) di cui fa parte, da adesso; un timer già acceso si ferma prima.',
      input: sp.avviaTimerSchema,
      lettura: false,
      idempotente: false,
      ruoli: TUTTI,
      esegui: progetti.avviaTimer,
    }),
    strumento({
      nome: 'ferma_timer',
      titolo: 'Ferma il timer',
      descrizione: 'Ferma adesso il timer acceso della persona, con una nota facoltativa, e dice quanti minuti ha registrato.',
      input: sp.fermaTimerSchema,
      lettura: false,
      idempotente: true,
      ruoli: TUTTI,
      esegui: progetti.fermaTimer,
    }),
  ]
}


/**
 * Calls, leads and outcomes (Claude a 360 gradi, phase 2, 23/10/2026): admin,
 * setter and closer, with the person's own permissions in the app. Nothing here deletes, nothing reads Claude's analyses
 * of the calls, Fathom's transcripts, sales or clients.
 */
function strumentiCall(): Strumento[] {
  return [
    strumento({
      nome: 'elenco_call',
      titolo: 'Elenco delle call',
      descrizione:
        'Le call che la persona vede nell’app (il setter quelle col suo nome, il closer quelle assegnate a lui, l’admin tutte), per giorno, con id, lead (nome, handle, stato, fonte), quando (giorno e ora di Roma), tipo, stato (Da fare, Svolta, No show, Cancellata, In attesa di conferma), esito, motivo di non chiusura, note del setter e del closer, setter, closer, spostamenti e call di follow-up. Al closer e all’admin anche registrazione di Fathom, performance, prodotto e importo proposto. Filtri facoltativi: da e a (AAAA-MM-GG; senza, da 7 giorni fa a 30 giorni avanti), stato, da_registrare (le call passate ancora senza esito), closer_id, setter_id, lead_id, cerca (nome o handle del lead). Al massimo 100 (50 se non dici altro), con il totale.',
      input: sc.elencoCallSchema,
      lettura: true,
      idempotente: true,
      ruoli: CALL_TUTTI,
      esegui: call.elencoCall,
    }),
    strumento({
      nome: 'leggi_call',
      titolo: 'Leggi una call',
      descrizione:
        'Una call nel dettaglio, con le note intere, la call di partenza o la call di follow-up, quando è stata fissata e, al closer e all’admin, la registrazione di Fathom (o «Call non registrata»), se va ancora indicata, la performance, il prodotto e l’importo proposti. Mai l’analisi di Claude, la trascrizione o il riassunto di Fathom.',
      input: sc.leggiCallSchema,
      lettura: true,
      idempotente: true,
      ruoli: CALL_TUTTI,
      esegui: call.leggiCall,
    }),
    strumento({
      nome: 'elenco_lead',
      titolo: 'Lead e pipeline',
      descrizione:
        'I lead che la persona vede (il setter i suoi, il closer quelli delle sue call, l’admin tutti), dal più recente, con id, nome, handle, stato nella pipeline (Call da fare, Follow-up, Cliente, Perso), fonte, setter e note, e quanti lead ci sono in ogni stato. Filtri facoltativi: stato, fonte, setter_id, cerca. Le call di un lead con elenco_call e lead_id.',
      input: sc.elencoLeadSchema,
      lettura: true,
      idempotente: true,
      ruoli: CALL_TUTTI,
      esegui: call.elencoLead,
    }),
    strumento({
      nome: 'prodotti',
      titolo: 'Prodotti',
      descrizione: 'I prodotti del catalogo, con id, nome e durata in mesi: servono per il prodotto proposto in dettagli_call.',
      input: sc.senzaInputSchema,
      lettura: true,
      idempotente: true,
      ruoli: CALL_CLOSER,
      esegui: (_args, ctx) => call.prodotti(ctx),
    }),
    strumento({
      nome: 'fissa_call',
      titolo: 'Fissa una call',
      descrizione:
        'Fissa una discovery call, come «Nuova call» nell’app: crea il lead e la call insieme (con lo stesso handle il lead del setter si riusa). Servono nome del lead, fonte, giorno e ora (di Roma); handle facoltativo; closer_id facoltativo (un admin o un closer attivo, da persone_del_team; senza, come nell’app). Il setter fissa per sé, da 7 giorni fa a 6 mesi avanti; l’admin per sé o per un setter attivo (setter_id), anche una call già fatta, fino a un anno indietro. Restituisce la call.',
      input: sc.fissaCallSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: CALL_SETTER,
      esegui: call.fissaCall,
    }),
    strumento({
      nome: 'registra_esito',
      titolo: 'Registra l’esito',
      descrizione:
        'Registra come è andata una call, come il foglio dell’esito dell’app (il closer della call e l’admin). esito: chiusa; follow_up o persa (con qualificata e il motivo di non chiusura, obbligatori, e le note aggiuntive del closer facoltative; con follow_up, follow_up_data e follow_up_ora se la call di follow-up è già fissata, altrimenti il follow-up va avanti in chat); no_show; cancellata; riprogrammata (In attesa di conferma; con data e ora se il lead ha già confermato il nuovo giorno, e la call si sposta lì); programmata (annulla un esito sbagliato, la call torna da fare). Per chiusa, follow_up e persa delle call dal 16/10/2026 serve la registrazione: link_fathom, oppure non_registrata true. Una call svolta o un no show non si spostano. Restituisce la call.',
      input: sc.registraEsitoSchema,
      lettura: false,
      idempotente: true,
      ruoli: CALL_CLOSER,
      esegui: call.registraEsito,
    }),
    strumento({
      nome: 'sposta_call',
      titolo: 'Sposta una call',
      descrizione:
        'Sposta una call a un nuovo giorno e ora, come «Sposta» nell’app: la stessa call, che torna da fare, con «Spostata dal …». Il setter solo una sua call ancora da fare, il closer le sue, l’admin tutte (anche nel passato); da oggi in avanti, al massimo 6 mesi. Una call svolta o un no show non si spostano.',
      input: sc.spostaCallSchema,
      lettura: false,
      idempotente: false,
      ruoli: CALL_TUTTI,
      esegui: call.spostaCall,
    }),
    strumento({
      nome: 'fissa_follow_up',
      titolo: 'Fissa la call di follow-up',
      descrizione:
        'Fissa la call di follow-up di una call svolta finita in follow-up, come «Fissa la call di follow-up» nell’app (il closer della call e l’admin): una call nuova, collegata alla prima, con lo stesso lead, setter e closer, da fare nel suo giorno. Una sola per call, da oggi in avanti e dopo la call di partenza.',
      input: sc.fissaFollowUpSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: CALL_CLOSER,
      esegui: call.fissaFollowUp,
    }),
    strumento({
      nome: 'modifica_call',
      titolo: 'Modifica una call',
      descrizione:
        'La matita della call nell’app: corregge giorno e ora sbagliati senza traccia (per spostarla c’è sposta_call), cambia il tipo (closer e admin), passa la call a un altro closer (setter e admin) e scrive le note del setter (setter e admin). Passa solo quello che cambia. Il setter corregge la data solo delle call ancora da fare.',
      input: sc.modificaCallSchema,
      lettura: false,
      idempotente: true,
      ruoli: CALL_TUTTI,
      esegui: call.modificaCall,
    }),
    strumento({
      nome: 'dettagli_call',
      titolo: 'Dettagli della call',
      descrizione:
        '«Com’è andata» nella matita della call (il closer della call e l’admin): link della registrazione di Fathom, performance, prodotto proposto (id da prodotti), importo proposto in euro e note aggiuntive del closer. Passa solo quello che cambia; "" toglie un valore.',
      input: sc.dettagliCallSchema,
      lettura: false,
      idempotente: true,
      ruoli: CALL_CLOSER,
      esegui: call.dettagliCall,
    }),
    strumento({
      nome: 'stato_lead',
      titolo: 'Cambia lo stato del lead',
      descrizione:
        'Sposta un lead nella pipeline, come il tocco nell’app: call_fissata (Call da fare), follow_up, cliente o perso. Il setter i suoi lead, il closer quelli delle sue call, l’admin tutti. Nessun automatismo: lo stato lo decide la persona.',
      input: sc.statoLeadSchema,
      lettura: false,
      idempotente: true,
      ruoli: CALL_TUTTI,
      esegui: call.statoLead,
    }),
  ]
}

/**
 * Clients, sales, instalments and cash-ins (Claude a 360 gradi, phase 3,
 * 23/10/2026): the admin, the closer on his own sales, the setter on his
 * clients through his two functions, with the person's own permissions in the
 * app. Nothing here deletes;
 * the totals come from SQL; a refund and the interruption of a path go
 * through their preview first.
 */
function strumentiVendite(): Strumento[] {
  return [
    strumento({
      nome: 'elenco_clienti',
      titolo: 'Elenco dei clienti',
      descrizione:
        'I clienti come Clienti nell’app: uno per riga, sul percorso che finisce per ultimo, con id, stato, a che punto è il percorso (mese e settimana), contratto, pagato, da incassare e in ritardo, rate pagate, prossima rata, metodi di pagamento, LTV (l’incassato a vita), il link del contratto e della cartella Drive, e da quando è sospeso o chiuso. vista: attivi (predefinita), sospesi, chiusi, tutti; oppure stato; cerca per nome. Importi in euro calcolati dal gestionale, al massimo 100 clienti (50 se non dici altro).',
      input: sv.elencoClientiSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: clienti.elencoClienti,
    }),
    strumento({
      nome: 'leggi_cliente',
      titolo: 'Leggi un cliente',
      descrizione:
        'Un cliente nel dettaglio, come la sua scheda: contatti, fonte, setter e closer, note, la cartella Drive, «Non rinnova», l’archivio e la sospensione, i totali (valore firmato, LTV, da incassare, in ritardo) e lo storico dei percorsi (Primo percorso, Rinnovo, Upsell) con ogni vendita, il suo contratto su Drive e le sue rate con payment_id. Importi in euro dal gestionale.',
      input: sv.leggiClienteSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: clienti.leggiCliente,
    }),
    strumento({
      nome: 'rinnovi',
      titolo: 'Rinnovi',
      descrizione:
        'Come Rinnovi nell’app: chi finisce il percorso entro 30 o 60 giorni (mai i chiusi, gli archiviati o i sospesi), chi l’ha finito da meno di 90 giorni senza rinnovo, e chi non rinnova (chiusi dall’admin) con giorno e motivo.',
      input: sv.rinnoviSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: clienti.rinnovi,
    }),
    strumento({
      nome: 'elenco_vendite',
      titolo: 'Elenco delle vendite',
      descrizione:
        'Le vendite che la persona vede (il closer quelle chiuse da lui, l’admin tutte), dalla più recente, con id, cliente, tipo, prodotto, data, percorso, setter, closer, contratto, incassato, da incassare, in ritardo, rate pagate e prossima scadenza. Filtri facoltativi: da e a (data di vendita), tipo, client_id, da_incassare; l’admin anche setter_id e closer_id. Importi in euro per vendita, al massimo 100 (30 se non dici altro), con il totale delle vendite trovate.',
      input: sv.elencoVenditeSchema,
      lettura: true,
      idempotente: true,
      ruoli: VENDITE,
      esegui: vendite.elencoVendite,
    }),
    strumento({
      nome: 'leggi_vendita',
      titolo: 'Leggi una vendita',
      descrizione:
        'Una vendita nel dettaglio, come la sua pagina: cliente, tipo, prodotto, date del percorso, setter, closer, call, contratto, incassato e da incassare, e le rate con payment_id, scadenza, stato e incasso. All’admin anche metodo di pagamento, note e il link del contratto su Drive; al closer mai.',
      input: sv.leggiVenditaSchema,
      lettura: true,
      idempotente: true,
      ruoli: VENDITE,
      esegui: vendite.leggiVendita,
    }),
    strumento({
      nome: 'da_incassare',
      titolo: 'Da incassare',
      descrizione:
        'Quanto resta da incassare, già sommato dal gestionale: all’admin per fascia (in ritardo, prossimi 30 giorni, oltre) con le rate in ritardo più vecchie (payment_id, cliente, scadenza, importo, giorni di ritardo); al closer il totale delle sue vendite, di cui in ritardo, nei prossimi 30 giorni e oltre.',
      input: sv.daIncassareSchema,
      lettura: true,
      idempotente: true,
      ruoli: VENDITE,
      esegui: (_args, ctx) => vendite.daIncassare(ctx),
    }),
    strumento({
      nome: 'incassi',
      titolo: 'Rate e incassi',
      descrizione:
        'Le rate come Incassi nell’app, una per riga, con payment_id, cliente, vendita, rata, scadenza, stato (Prevista, In ritardo, Incassata, Fallita, Rimborsata), importo previsto e incasso. Filtri facoltativi: stato, in_ritardo, da e a (sulla scadenza; con stato incassata o rimborsata sul giorno dell’incasso), client_id. Al massimo 100 (50 se non dici altro), con il totale delle rate trovate.',
      input: sv.incassiSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: vendite.incassi,
    }),
    strumento({
      nome: 'miei_clienti',
      titolo: 'I miei clienti',
      descrizione:
        'I clienti portati dal setter che ha collegato Claude, come I miei numeri › I tuoi clienti: per vendita cliente, prodotto, tipo, data, revenue, pagato in tutto, rate pagate e in ritardo, e la sua provvigione (a_te). Con cerca: le rate di quel cliente, ognuna con la provvigione del suo incasso. Con da e a: gli incassi di quel periodo e il totale (totale_periodo), già sommato dal gestionale. Mai i clienti di altri, i contatti, il metodo di pagamento, le note o la percentuale.',
      input: sv.mieiClientiSchema,
      lettura: true,
      idempotente: true,
      ruoli: ['setter'],
      esegui: vendite.mieiClienti,
    }),
    strumento({
      nome: 'anteprima_interruzione',
      titolo: 'Anteprima: interrompi il percorso',
      descrizione:
        'Cosa farebbe «Interrompi il percorso» su una vendita, senza cambiare niente: l’ultimo giorno, le rate non pagate che se ne andrebbero (con togli_rate) e il contratto prima e dopo. Dà il codice_anteprima che serve a interrompi_percorso con gli stessi valori.',
      input: sv.anteprimaInterruzioneSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: vendite.anteprimaInterruzione,
    }),
    strumento({
      nome: 'anteprima_rimborso',
      titolo: 'Anteprima: rimborso',
      descrizione:
        'Cosa farebbe un rimborso su una rata incassata, senza cambiare niente: quale rata, quanto, quando, e cosa cambia nel cash e nelle provvigioni. Dà il codice_anteprima che serve a registra_rimborso con gli stessi valori.',
      input: sv.anteprimaRimborsoSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: vendite.anteprimaRimborso,
    }),
    strumento({
      nome: 'crea_cliente',
      titolo: 'Crea un cliente',
      descrizione:
        'Crea un cliente senza percorso (mai attivato), con nome e, se vuoi, cognome, email, telefono, handle Instagram, fonte, setter e closer (id da persone_del_team) e note. Un cliente con la sua prima vendita nasce invece da registra_vendita. Restituisce il client_id.',
      input: sv.creaClienteSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: clienti.creaCliente,
    }),
    strumento({
      nome: 'modifica_cliente',
      titolo: 'Modifica un cliente',
      descrizione:
        'Cambia nome, cognome, email, telefono, handle Instagram, fonte, setter, closer o note di un cliente, come la matita della sua scheda. Passa solo quello che cambia; "" toglie un valore (il nome no). Le vendite tengono il loro setter e il loro closer.',
      input: sv.modificaClienteSchema,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: clienti.modificaCliente,
    }),
    strumento({
      nome: 'stato_cliente',
      titolo: 'Stato del cliente',
      descrizione:
        'I bottoni della scheda del cliente: non_rinnova («Non rinnova», da un giorno, di base oggi, con un motivo facoltativo), riapri (toglie la chiusura), archivia («Archivia come ex cliente», solo un cliente chiuso), togli_archivio, sospendi («Sospendi», da un giorno con un motivo facoltativo: percorso e rate non cambiano), riattiva (toglie la sospensione). Un nuovo percorso riapre e riattiva da solo.',
      input: sv.statoClienteSchema,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: clienti.statoCliente,
    }),
    strumento({
      nome: 'registra_vendita',
      titolo: 'Registra una vendita',
      descrizione:
        'Registra una vendita come «Nuova vendita» nell’app: dalla call chiusa (call_id: cliente, setter e closer vengono dalla call, il giorno è quello della call), per un cliente nuovo (nome e i suoi dati) o, solo l’admin, per un cliente che c’è già (client_id: rinnovo o upsell). Servono tipo, prodotto (product_id da prodotti, o prodotto_personalizzato con data_fine) e valore del contratto; rate mensili uguali (numero_rate) o il piano scritto a mano (rate: scadenza e importo di ognuna, la somma deve fare il contratto). L’inizio del percorso di base è una settimana dopo la vendita (un rinnovo: il giorno dopo la fine del percorso prima). Restituisce la vendita con le sue rate.',
      input: sv.registraVenditaSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: VENDITE,
      esegui: vendite.registraVendita,
    }),
    strumento({
      nome: 'modifica_vendita',
      titolo: 'Modifica una vendita',
      descrizione:
        'Corregge una vendita registrata, come la matita della sua pagina: tipo, prodotto (o percorso fuori catalogo), valore del contratto, date della vendita e del percorso, setter, closer, note. Passa solo quello che cambia; "" toglie setter, closer o note. Le rate restano come sono.',
      input: sv.modificaVenditaSchema,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: vendite.modificaVendita,
    }),
    strumento({
      nome: 'interrompi_percorso',
      titolo: 'Interrompi il percorso',
      descrizione:
        '«Interrompi il percorso» della scheda del cliente: la vendita finisce nell’ultimo giorno scelto e, con togli_rate, le rate non pagate dopo quel giorno se ne vanno e il contratto scende. Gli incassi già fatti non cambiano. Vuole il codice_anteprima di anteprima_interruzione con gli stessi valori: se nel frattempo qualcosa è cambiato non scrive niente.',
      input: sv.interrompiPercorsoSchema,
      lettura: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: vendite.interrompiPercorso,
    }),
    strumento({
      nome: 'registra_rimborso',
      titolo: 'Registra un rimborso',
      descrizione:
        'Registra il rimborso di una rata incassata: una riga a parte con l’importo negativo, nel cash del mese del rimborso, e la provvigione del setter torna indietro in quel mese. Vuole il codice_anteprima di anteprima_rimborso con gli stessi valori: se nel frattempo qualcosa è cambiato non scrive niente.',
      input: sv.registraRimborsoSchema,
      lettura: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: vendite.registraRimborso,
    }),
    strumento({
      nome: 'rata',
      titolo: 'Una rata',
      descrizione:
        'Le azioni di una rata, come nella pagina della vendita: incassa (di base oggi e l’importo previsto, con un metodo facoltativo), correggi_incasso (giorno, importo e metodo di un incasso già registrato), annulla_incasso (torna da incassare), fallita (una rata da incassare non pagata), modifica (solo l’admin: scadenza e importo di una rata ancora da incassare). Il closer solo sulle rate delle sue vendite, e mai modifica. Restituisce la rata.',
      input: sv.rataSchema,
      lettura: false,
      idempotente: false,
      ruoli: VENDITE,
      esegui: vendite.rata,
    }),
    strumento({
      nome: 'aggiungi_rata',
      titolo: 'Aggiungi una rata',
      descrizione:
        'Aggiunge una rata a una vendita registrata, con scadenza e importo; le rate si rinumerano in ordine di scadenza. Da qui non si elimina nessuna rata.',
      input: sv.aggiungiRataSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: vendite.aggiungiRata,
    }),
  ]
}

/**
 * Costs, commissions, the month's goals, the Panoramica's economics and the
 * team (Claude a 360 gradi, phase 4, 23/10/2026): the admin reads and writes
 * what he does in the app, the setter only his own commissions. Every number comes from the SQL functions
 * of the pages; nothing here deletes, and the team is read only.
 */
function strumentiEconomics(): Strumento[] {
  return [
    strumento({
      nome: 'numeri_periodo',
      titolo: 'Numeri del periodo',
      descrizione:
        'I numeri dell’azienda come la Panoramica, per un mese (AAAA-MM) o da/a (di base il mese in corso): cash incassato con le sue quattro parti (nuovi clienti del periodo, rate di clienti già entrati, rinnovi, upsell), revenue firmata, vendite e nuovi clienti, provvigioni maturate, costi, margine operativo, gli indicatori sui nuovi clienti (cash e revenue per DM, cash per call svolta, valore medio), setting e call con i tassi, il funnel, il tasso di rinnovo e il confronto col periodo prima. Tutto calcolato dal gestionale, importi in euro.',
      input: se.numeriPeriodoSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.numeriPeriodo,
    }),
    strumento({
      nome: 'cash_mensile',
      titolo: 'Cash mese per mese',
      descrizione:
        'Il cash incassato mese per mese (12 mesi se non dici altro, al massimo 24) fino al mese in corso o a fino (AAAA-MM), al netto dei rimborsi, nelle stesse quattro parti della Panoramica, col totale di ogni mese. Importi in euro dal gestionale.',
      input: se.cashMensileSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.cashMensile,
    }),
    strumento({
      nome: 'previsione_cassa',
      titolo: 'Previsione di cassa',
      descrizione:
        'La previsione di cassa come in Incassi: per il mese in corso e i successivi (3 se non dici altro) le rate da incassare con scadenza da oggi in poi; per il mese in corso anche il già incassato e le rate in ritardo. Importi in euro dal gestionale.',
      input: se.previsioneCassaSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.previsioneCassa,
    }),
    strumento({
      nome: 'obiettivi',
      titolo: 'Obiettivi del mese',
      descrizione:
        'Gli obiettivi di un mese (AAAA-MM, di base quello in corso) e l’avanzamento: cash incassato sull’obiettivo di cash, vendite nuove sull’obiettivo di nuovi clienti, con la quota raggiunta. Dal gestionale.',
      input: se.obiettiviSchemaMcp,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.obiettivi,
    }),
    strumento({
      nome: 'numeri_per_fonte',
      titolo: 'Numeri per fonte',
      descrizione:
        '«Da dove arrivano i nuovi clienti» della Panoramica, per un mese o da/a: per ogni fonte il cash dei nuovi clienti del periodo con la sua quota, i nuovi clienti, i lead, le call svolte, le chiuse e il close rate. Dal gestionale.',
      input: se.numeriPerFonteSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.numeriPerFonte,
    }),
    strumento({
      nome: 'costi',
      titolo: 'Costi',
      descrizione:
        'I costi come in Costi, per un mese o da/a (di base il mese in corso), dal più recente, con id, data, categoria, descrizione, importo e se è ricorrente, e il totale dei costi del periodo calcolato dal gestionale. Filtri: categoria, ricorrenti. Al massimo 100 (50 se non dici altro).',
      input: se.costiSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.costi,
    }),
    strumento({
      nome: 'provvigioni',
      titolo: 'Provvigioni',
      descrizione:
        'Le provvigioni come in Provvigioni: per ogni persona con una regola o un pagamento, mese per mese (6 se non dici altro, al massimo 24) maturato, pagato e saldo, e il saldo da pagare; poi gli ultimi pagamenti con il loro id. Filtro: profile_id. Importi in euro dal gestionale.',
      input: se.provvigioniSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.provvigioni,
    }),
    strumento({
      nome: 'provvigioni_per_vendita',
      titolo: 'Provvigioni per vendita',
      descrizione:
        'Provvigioni › Per cliente: per ogni vendita con un setter, cliente, tipo, setter, incassato, percentuale e provvigione maturata, e l’ultimo incasso. Filtri: profile_id del setter, sale_id. Dal gestionale.',
      input: se.provvigioniPerVenditaSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.provvigioniPerVendita,
    }),
    strumento({
      nome: 'regole_provvigioni',
      titolo: 'Regole provvigionali',
      descrizione:
        'Le regole provvigionali come in Impostazioni › Regole provvigioni, con id, persona, percentuale, su quali vendite matura, da quando a quando e se è in vigore oggi. Filtro: profile_id.',
      input: se.regoleProvvigioniSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.regoleProvvigioni,
    }),
    strumento({
      nome: 'team',
      titolo: 'Team',
      descrizione:
        'Il team come Impostazioni › Team, in sola lettura: le persone con id, nome, email, ruolo, livello nei progetti e se sono disattivate (con anche_non_attivi), e gli inviti in attesa con email, ruolo, chi ha invitato e quando.',
      input: se.teamSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.team,
    }),
    strumento({
      nome: 'mie_provvigioni',
      titolo: 'Le mie provvigioni',
      descrizione:
        'Le provvigioni del setter che ha collegato Claude, come I miei numeri: mese per mese (6 se non dici altro, al massimo 12) quelle maturate sugli incassi dei suoi clienti e quelle pagate. Mai le provvigioni degli altri, la regola o la percentuale.',
      input: se.mieProvvigioniSchema,
      lettura: true,
      idempotente: true,
      ruoli: ['setter'],
      esegui: economics.mieProvvigioni,
    }),
    strumento({
      nome: 'registra_costo',
      titolo: 'Registra un costo',
      descrizione:
        'Registra un costo come «Aggiungi» in Costi: giorno (di base oggi, mai nel futuro), categoria, descrizione, importo in euro e se si ripete ogni mese. Restituisce il costo con il suo id.',
      input: se.registraCostoSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: economics.registraCosto,
    }),
    strumento({
      nome: 'modifica_costo',
      titolo: 'Modifica un costo',
      descrizione:
        'Corregge un costo registrato, come la matita in Costi: giorno, categoria, descrizione, importo, ricorrente. Passa solo quello che cambia. Restituisce il costo.',
      input: se.modificaCostoSchemaMcp,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.modificaCosto,
    }),
    strumento({
      nome: 'copia_costi_ricorrenti',
      titolo: 'Copia i costi ricorrenti',
      descrizione:
        '«Copia i ricorrenti» di Costi: copia nel mese scelto (AAAA-MM) i costi ricorrenti del mese prima, nello stesso giorno del mese; quelli che ci sono già non si copiano due volte. Dice quanti ne ha copiati.',
      input: se.copiaRicorrentiSchema,
      lettura: false,
      distruttivo: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.copiaCostiRicorrenti,
    }),
    strumento({
      nome: 'registra_pagamento_provvigione',
      titolo: 'Registra un pagamento di provvigioni',
      descrizione:
        'Registra un pagamento di provvigioni come «Registra pagamento» in Provvigioni: a chi (profile_id), per quale mese (AAAA-MM), quanto, quando (di base oggi, mai nel futuro), il metodo e una nota facoltativi. Restituisce il pagamento con il suo id.',
      input: se.registraPagamentoSchema,
      lettura: false,
      distruttivo: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: economics.registraPagamento,
    }),
    strumento({
      nome: 'modifica_pagamento_provvigione',
      titolo: 'Modifica un pagamento di provvigioni',
      descrizione:
        'Corregge un pagamento di provvigioni registrato: mese, importo, giorno, metodo, note (la persona non cambia). Passa solo quello che cambia; "" toglie metodo o note.',
      input: se.modificaPagamentoSchemaMcp,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.modificaPagamento,
    }),
    strumento({
      nome: 'regola_provvigione',
      titolo: 'Regola provvigionale',
      descrizione:
        'Le azioni di Impostazioni › Regole provvigioni: nuova (profile_id, percentuale in punti, valida_dal e su quali vendite, di base nuovo: chiude la regola in vigore il giorno prima), chiudi (rule_id e l’ultimo giorno, valida_al), modifica (rule_id e quello che cambia: percentuale, applica_a, valida_dal, valida_al; cambia anche le provvigioni già maturate con quella regola). Da qui le regole non si eliminano.',
      input: se.regolaProvvigioneSchema,
      lettura: false,
      idempotente: false,
      ruoli: SOLO_ADMIN,
      esegui: economics.regolaProvvigione,
    }),
    strumento({
      nome: 'imposta_obiettivi',
      titolo: 'Imposta gli obiettivi del mese',
      descrizione:
        'Imposta gli obiettivi di un mese (AAAA-MM) come nella Panoramica: cash incassato in euro e nuovi clienti; passa solo quello che cambia, "" toglie uno dei due. Da qui non si tolgono tutti e due. Restituisce l’avanzamento.',
      input: se.impostaObiettiviSchema,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: economics.impostaObiettivi,
    }),
  ]
}

/**
 * The students' leaderboard (1.93.0, CLAUDE.md section 34): the admin writes a
 * month from the numbers Claude reads on CoachPlus, and reads it back. Only
 * counts and points: the schemas and the SQL function refuse any other field.
 */
function strumentiClassifica(): Strumento[] {
  return [
    strumento({
      nome: 'aggiorna_classifica',
      titolo: 'Aggiorna la classifica degli allievi',
      descrizione:
        'Sostituisce la classifica di un mese (AAAA-MM) con la lista degli allievi: per ognuno coachplus_client_id, nome_visualizzato (nome e iniziale del cognome, come «Stefano T.»), allenamenti, tracciamenti, questionari, settimane_complete e punti, e nient’altro. Le righe salvate prima per quel mese si cancellano, quelle nuove prendono l’ora di adesso. Gli esclusi (account di prova, team, chi ha chiesto di non comparire) non si salvano. Restituisce quante righe ha salvato.',
      input: scl.aggiornaClassificaSchema,
      lettura: false,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: classifica.aggiornaClassifica,
    }),
    strumento({
      nome: 'leggi_classifica',
      titolo: 'Leggi la classifica degli allievi',
      descrizione:
        'La classifica salvata di un mese (AAAA-MM), dai punti più alti, con posizione, coachplus_client_id, nome visualizzato, allenamenti, tracciamenti, questionari, settimane complete, punti e quando è stata aggiornata. Serve a controllare un aggiornamento.',
      input: scl.leggiClassificaSchema,
      lettura: true,
      idempotente: true,
      ruoli: SOLO_ADMIN,
      esegui: classifica.leggiClassifica,
    }),
  ]
}
