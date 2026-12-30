import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { OGGETTI, fotoOggetto } from '@/components/tre-d/nomi'
import { ICONE_MODULO } from '@/lib/percorso/campo-base'

const file = (p: string) => path.join(process.cwd(), 'public', p)

describe('3D objects of the app (1.102.0)', () => {
  it('every object has its still picture, small (npm run oggetti-3d)', () => {
    for (const nome of OGGETTI) {
      const p = file(fotoOggetto(nome))
      expect(existsSync(p), nome).toBe(true)
      expect(statSync(p).size, nome).toBeLessThan(20_000)
    }
    expect(statSync(file('/brand/3d/anelli.webp')).size).toBeLessThan(40_000)
  })

  it('every icon of an Aula module is an object', () => {
    for (const icona of ICONE_MODULO) expect(OGGETTI).toContain(icona)
  })

  it('three.js never enters a page by itself: only a scene imports it, and a scene arrives with import()', () => {
    for (const p of ['components/tre-d/oggetto-3d.tsx', 'components/tre-d/usa-scena.ts', 'components/tre-d/nomi.ts', 'components/percorso/campo-base/copertina.tsx', 'components/percorso/montagna/montagna-percorso.tsx', 'components/classifica/podio-3d.tsx']) {
      const testo = readFileSync(path.join(process.cwd(), p), 'utf8')
      expect(testo, p).not.toMatch(/from 'three/)
      expect(testo, p).not.toMatch(/^import (?!type).*scena-/m)
    }
  })
})
