/**
 * The 3D objects of the app (1.102.0): what each one is called, for the still pictures in
 * public/brand/3d and for the live scene. No three.js here: every page can import it.
 */
export const OGGETTI = [
  // the icons of an Aula module (IconaModulo, lib/percorso/campo-base.ts)
  'libro', 'mappa', 'carrello', 'forchetta', 'telefono', 'video', 'fotocamera', 'cervello', 'manubrio', 'fiamma', 'stella', 'chiave',
  // the sections of the client's area and the empty states of the team's app
  'calendario', 'regole', 'coppa', 'chat', 'razzo', 'monete', 'persone', 'campana', 'cronometro', 'cartella', 'appunti',
] as const

export type NomeOggetto = (typeof OGGETTI)[number]

export const fotoOggetto = (nome: NomeOggetto) => `/brand/3d/${nome}.webp`
