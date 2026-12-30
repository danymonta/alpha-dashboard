import { bilingue } from '@/lib/i18n/lingua'

/** The money eye of the Panoramica (Dany, 27/10/2026): hides every money number on this device. */
export const OCCHIO_SOLDI = bilingue(
  {
    nascondi: 'Nascondi',
    mostra: 'Mostra',
    /** After the verb; on a phone only read aloud, so the button fits beside the period. */
    cosa: 'i soldi',
    nascosti: 'I numeri dei soldi sono nascosti su questo dispositivo.',
  },
  {
    nascondi: 'Hide',
    mostra: 'Show',
    cosa: 'the money',
    nascosti: 'The money numbers are hidden on this device.',
  },
)
