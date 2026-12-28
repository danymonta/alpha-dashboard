/** The recording of a call as its card reads it (call_registrazioni): the closer's and the admin's query only. */
export type RegistrazioneVista = {
  stato: 'collegata' | 'non_registrata'
  recording_id: number | null
  link_verificato: string | null
  durata_secondi: number | null
}

/** `link?timestamp=<seconds>`: the minute of the recording. */
export function conMinuto(link: string, secondi: number): string {
  try {
    const u = new URL(link)
    u.searchParams.set('timestamp', String(Math.max(0, Math.floor(secondi))))
    return u.toString()
  } catch {
    return link
  }
}
