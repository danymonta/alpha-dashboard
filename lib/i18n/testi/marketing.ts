import { bilingue } from '@/lib/i18n/lingua'

/**
 * The Marketing area (1.53.0): its tabs and the Piano editoriale. Notion's labels (Reel Topic, Hook, CTA…) stay English in both languages.
 */
export const MARKETING = bilingue(
  {
    schede: { aria: 'Sezioni del Marketing', piano: 'Piano editoriale', pubblicati: 'Pubblicati' },
    piano: {
      titolo: 'Piano editoriale',
      descrizione:
        'I reel e i caroselli dall’idea al post pubblicato. Ogni cella si cambia da sola; le etichette le crei e le colori tu.',
      vuoto: 'Nessun contenuto',
      vuotoDescrizione: 'Aggiungi la prima riga: poi scegli Reel Type, Format e Status dalle celle.',
      vuotoFiltri: 'Nessun contenuto con questi filtri',
      vuotoFiltriDescrizione: 'Cambia i filtri o la ricerca, o toglili per vedere tutti i contenuti.',
      togliFiltri: 'Togli i filtri',
      cerca: 'Cerca per Name',
      tutti: 'Tutti',
      caption: 'Piano editoriale, dalla Post Date più recente',
      limite: (n: string) => `Si vedono i ${n} più recenti: usa i filtri o la ricerca per trovare gli altri.`,
      apriPost: 'Apri il post',
      daInstagram: 'Da Instagram: si aggiorna da solo',
      caricamento: 'Caricamento del Piano editoriale',
      inItaliano: 'Name e testi li scrive il team, in italiano.',
      canali: 'Canali del Piano editoriale',
      reels: 'Reels',
      youtube: 'YouTube',
      descrizioneYoutube: 'I video di YouTube dall’idea al video pubblicato, separati dai reel. Ogni cella si cambia da sola.',
      vuotoYoutube: 'Nessun video YouTube',
      vuotoYoutubeDescrizione: 'Aggiungi il primo video: poi scegli Type e Status dalle celle e scrivi lo script nel pannello.',
      captionYoutube: 'Video YouTube, dalla Post Date più recente',
    },
  },
  {
    schede: { aria: 'Marketing sections', piano: 'Content plan', pubblicati: 'Published' },
    piano: {
      titolo: 'Content plan',
      descrizione:
        'The reels and carousels from the idea to the published post. Every cell changes on its own; you create and colour the labels.',
      vuoto: 'No content',
      vuotoDescrizione: 'Add the first row: then choose Reel Type, Format and Status from the cells.',
      vuotoFiltri: 'No content with these filters',
      vuotoFiltriDescrizione: 'Change the filters or the search, or remove them to see all the content.',
      togliFiltri: 'Remove the filters',
      cerca: 'Search by Name',
      tutti: 'All',
      caption: 'Content plan, newest Post Date first',
      limite: (n: string) => `The ${n} most recent are shown: use the filters or the search to find the others.`,
      apriPost: 'Open the post',
      daInstagram: 'From Instagram: it updates by itself',
      caricamento: 'Loading the Content plan',
      inItaliano: 'Names and texts are written by the team, in Italian.',
      canali: 'Content plan channels',
      reels: 'Reels',
      youtube: 'YouTube',
      descrizioneYoutube: 'The YouTube videos from the idea to the published video, apart from the reels. Every cell changes on its own.',
      vuotoYoutube: 'No YouTube video',
      vuotoYoutubeDescrizione: 'Add the first video: then choose Type and Status from the cells and write the script in the panel.',
      captionYoutube: 'YouTube videos, newest Post Date first',
    },
  },
)
