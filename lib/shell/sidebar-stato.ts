/**
 * The desktop sidebar can shrink to a column of icons. The choice is kept per
 * device in a cookie, so the server renders the right width on the first byte
 * (no flash) and every page agrees. Phones have the bottom bar: nothing here.
 */
export const COOKIE_SIDEBAR = 'alpha_sidebar'

export type StatoSidebar = 'estesa' | 'ridotta'

/** Anything but the one stored value opens the sidebar, as it always was. */
export function statoSidebar(valore: string | null | undefined): StatoSidebar {
  return valore === 'ridotta' ? 'ridotta' : 'estesa'
}

const UN_ANNO = 60 * 60 * 24 * 365

/** What to assign to document.cookie to remember the choice. */
export function cookieSidebar(stato: StatoSidebar): string {
  return `${COOKIE_SIDEBAR}=${stato}; path=/; max-age=${UN_ANNO}; samesite=lax`
}

/**
 * The groups of the sidebar one can fold (Dany, 28/11/2026: «un modo per ridurre per ciascuna
 * categoria, in base al reparto»). The folded titles live in a cookie, per device, read by the
 * layout so the first paint is already right. Only titles that exist count: a stale or forged
 * value never hides anything.
 */
export const COOKIE_GRUPPI = 'alpha_gruppi'

export function gruppiChiusi<T extends string>(valore: string | null | undefined, noti: readonly T[]): T[] {
  if (!valore) return []
  const scelti = new Set(decodeURIComponent(valore).split('|'))
  return noti.filter((titolo) => scelti.has(titolo))
}

/** What to assign to document.cookie to remember the folded groups. */
export function cookieGruppi(chiusi: readonly string[]): string {
  return `${COOKIE_GRUPPI}=${encodeURIComponent(chiusi.join('|'))}; path=/; max-age=${UN_ANNO}; samesite=lax`
}
