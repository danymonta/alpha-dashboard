import { describe, expect, it } from 'vitest'

import {
  filtriAttivi,
  filtriDaParametri,
  FILTRI_PREDEFINITI,
  hrefPubblicati,
  parametriDaFiltri,
  sonoFiltriPredefiniti,
} from '@/lib/marketing/pubblicati/filtri'
import { eReel, numeroOTrattino, tipoDellaRiga, TRATTINO } from '@/lib/marketing/pubblicati/parole'

describe('i filtri dei Pubblicati', () => {
  it('un valore sconosciuto torna al predefinito, mai un errore', () => {
    expect(filtriDaParametri({})).toEqual(FILTRI_PREDEFINITI)
    expect(filtriDaParametri({ periodo: '7', tipo: 'video', piano: 'forse', q: '   ' })).toEqual(FILTRI_PREDEFINITI)
  })

  it('i valori buoni passano, anche come primo di un elenco', () => {
    expect(filtriDaParametri({ periodo: ['90'], tipo: 'carosello', piano: 'fuori', q: '  schiena ' })).toEqual({
      periodo: 90,
      tipo: 'carosello',
      piano: 'fuori',
      q: 'schiena',
    })
  })

  it('la ricerca è al massimo di 100 caratteri', () => {
    expect(filtriDaParametri({ q: 'a'.repeat(300) }).q).toHaveLength(100)
  })

  it('l’indirizzo lascia fuori i predefiniti e porta i pannelli', () => {
    expect(hrefPubblicati(FILTRI_PREDEFINITI)).toBe('/marketing/pubblicati')
    expect(hrefPubblicati({ ...FILTRI_PREDEFINITI, periodo: 180, piano: 'nel_piano' }, { contenuto: 'x5' })).toBe(
      '/marketing/pubblicati?periodo=180&piano=nel_piano&contenuto=x5',
    )
    expect(hrefPubblicati({ ...FILTRI_PREDEFINITI, q: 'a b' }, { contenuto: 'abc' })).toBe('/marketing/pubblicati?q=a+b&contenuto=abc')
    expect(parametriDaFiltri({ ...FILTRI_PREDEFINITI, piano: 'fuori' })).toEqual({ piano: 'fuori' })
  })

  it('«Togli i filtri» sa quando serve, e il numero sul bottone conta i filtri', () => {
    expect(sonoFiltriPredefiniti(FILTRI_PREDEFINITI)).toBe(true)
    expect(sonoFiltriPredefiniti({ ...FILTRI_PREDEFINITI, tipo: 'foto' })).toBe(false)
    expect(filtriAttivi(FILTRI_PREDEFINITI)).toBe(0)
    expect(filtriAttivi({ periodo: 90, tipo: 'reel', piano: 'tutti', q: 'x' })).toBe(3)
  })
})

describe('le parole dei Pubblicati', () => {
  it('un numero non letto è «–», mai 0', () => {
    expect(numeroOTrattino(null)).toBe(TRATTINO)
    expect(numeroOTrattino(undefined)).toBe(TRATTINO)
    expect(numeroOTrattino(Number.NaN)).toBe(TRATTINO)
    expect(numeroOTrattino(0)).toBe('0')
    expect(numeroOTrattino(12480)).toBe('12.480')
  })

  it('il tipo del post: reel, carosello, foto', () => {
    expect(tipoDellaRiga({ media_type: 'VIDEO', reel: true })).toBe('reel')
    expect(tipoDellaRiga({ media_type: 'VIDEO', reel: false })).toBe('reel')
    expect(tipoDellaRiga({ media_type: 'CAROUSEL_ALBUM', reel: false })).toBe('carousel')
    expect(tipoDellaRiga({ media_type: 'IMAGE', reel: false })).toBe('foto')
    expect(eReel({ media_type: 'IMAGE', reel: false })).toBe(false)
    expect(eReel({ media_type: 'VIDEO', reel: null })).toBe(true)
  })
})
