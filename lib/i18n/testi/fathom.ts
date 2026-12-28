import { bilingue } from '@/lib/i18n/lingua'

/**
 * Impostazioni › Fathom (1.37.0) and the Fathom key of Chiavi e collegamenti, in the two
 * languages. Fathom's own menu names (My Settings › API Access) stay as Fathom writes them.
 */
export const FATHOM = bilingue(
  {
    chiave: {
      incolla: 'Incolla la chiave copiata da Fathom.',
      salvataRisponde: 'Chiave salvata: Fathom risponde.',
      salvata: 'Chiave salvata.',
      tolta: 'Chiave tolta.',
      salvataIl: (data: string | null) => (data ? `Chiave salvata il ${data}` : 'Chiave salvata'),
      risponde: 'Fathom risponde con questa chiave.',
      nuova: 'Chiave nuova',
      api: 'Chiave API',
      sostituisci: 'Incolla qui per sostituirla',
      incollaQui: 'Incolla qui la chiave',
      aiuto: 'Fathom › Impostazioni › API Access › Genera. Non incollarla in chat.',
      salva: 'Salva la chiave',
      conferma: 'Tocca ancora: l’app non trova più le registrazioni',
      togli: 'Togli la chiave',
    },
  },
  {
    chiave: {
      incolla: 'Paste the key copied from Fathom.',
      salvataRisponde: 'Key saved: Fathom answers.',
      salvata: 'Key saved.',
      tolta: 'Key removed.',
      salvataIl: (data: string | null) => (data ? `Key saved on ${data}` : 'Key saved'),
      risponde: 'Fathom answers with this key.',
      nuova: 'New key',
      api: 'API key',
      sostituisci: 'Paste here to replace it',
      incollaQui: 'Paste the key here',
      aiuto: 'Fathom › My Settings › API Access › Generate. Do not paste it in a chat.',
      salva: 'Save the key',
      conferma: 'Tap again: the app no longer finds the recordings',
      togli: 'Remove the key',
    },
  },
)
