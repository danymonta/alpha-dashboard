import { describe, expect, it } from 'vitest'

import { naviga, soloPercorso } from '@/components/shell/destinazione'
import { indirizzoFiltri } from '@/components/pagina/form-filtri'

const clic = { defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }

describe('la voce toccata si accende subito', () => {
  it('guarda solo il percorso, mai i parametri', () => {
    expect(soloPercorso('/clients?vista=tutti#x')).toBe('/clients')
    expect(soloPercorso('/?mese=2026-12')).toBe('/')
    expect(soloPercorso('?mese=2026-12')).toBe('/')
  })
  it('un clic che apre un’altra scheda non accende niente', () => {
    expect(naviga(clic)).toBe(true)
    for (const m of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey', 'defaultPrevented'] as const) {
      expect(naviga({ ...clic, [m]: true })).toBe(false)
    }
    expect(naviga({ ...clic, button: 1 })).toBe(false)
  })
})

describe('l’indirizzo dei filtri', () => {
  it('porta solo quello che è compilato', () => {
    expect(indirizzoFiltri('/sales', [['mese', '2026-12'], ['tipo', 'rinnovo'], ['setter', '']])).toBe('/sales?mese=2026-12&tipo=rinnovo')
    expect(indirizzoFiltri('/leads', [['q', '   ']])).toBe('/leads')
    expect(indirizzoFiltri('/leads', [['q', ' Omàr & co ']])).toBe('/leads?q=Om%C3%A0r+%26+co')
  })
})
