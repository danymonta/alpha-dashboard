import type { ConversazioneGraph, MessaggioGraph } from '@/lib/instagram/graph'
import { normalizzaUsername } from '@/lib/setting/conteggio-dm'

/** Who wrote a message and whose chat it is: all the DM count needs, never a text. */

/** Who wrote a message: the account, by username (by id only when Meta gives no username). */
export function scrittoDa(account: { username: string; id: string | null }) {
  return (m: MessaggioGraph): boolean => {
    const username = normalizzaUsername(m.from?.username)
    if (username) return username === account.username
    return Boolean(account.id && m.from?.id && String(m.from.id) === account.id)
  }
}

/** The lead's username, only to leave out the excluded accounts; never kept. */
export function usernameDelLead(
  conversazione: ConversazioneGraph,
  messaggi: readonly MessaggioGraph[],
  account: string,
  nostro: (m: MessaggioGraph) => boolean,
): string | null {
  const candidati = [
    ...(conversazione.participants?.data ?? []).map((p) => p?.username),
    ...messaggi.filter((m) => !nostro(m)).map((m) => m.from?.username),
    ...messaggi.filter(nostro).flatMap((m) => (m.to?.data ?? []).map((p) => p?.username)),
  ]
  for (const c of candidati) {
    const u = normalizzaUsername(c)
    if (u && u !== account) return u
  }
  return null
}
