/*
 * npm run oggetti-3d: draws the still picture of every 3D object of the app (components/tre-d) into
 * public/brand/3d/<name>.webp, 320 px, transparent, and the rings of the client's Home. To run after changing oggetti.ts or a colour.
 * Local only: esbuild (from vite) bundles the scene, Playwright's Chromium draws it.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { build } from 'esbuild'

const radice = path.resolve(import.meta.dirname, '..')
const require = createRequire(import.meta.url)
const { chromium } = require('@playwright/test')
const fuori = path.join(radice, 'public/brand/3d')
mkdirSync(fuori, { recursive: true })

const { outputFiles } = await build({
  stdin: {
    contents: `
      import { avviaOggetto } from '@/components/tre-d/scena-oggetto'
      import { avviaAnelli } from '@/components/percorso/campo-base/scena-anelli'
      import { OGGETTI } from '@/components/tre-d/nomi'
      window.OGGETTI = [...OGGETTI, 'anelli']
      // the cover of the client's Home: the rings on the shape of a phone
      const foto = { anelli: [716, 380, avviaAnelli] }
      window.ritratto = (nome) => new Promise((fatto) => {
        const [w, h, avvia] = foto[nome] ?? [320, 320, (c, o) => avviaOggetto(c, nome, o)]
        const c = document.createElement('canvas')
        c.style.cssText = 'width:' + w + 'px;height:' + h + 'px'
        document.body.append(c)
        const s = avvia(c, { fermo: true, onPronta: () => {
          const d = document.createElement('canvas')
          d.width = w
          d.height = h
          const g = d.getContext('2d')
          g.imageSmoothingQuality = 'high'
          g.drawImage(c, 0, 0, w, h)
          fatto(d.toDataURL('image/webp', 0.86))
          setTimeout(() => { s.ferma(); c.remove() })
        } })
      })`,
    resolveDir: radice,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'iife',
  alias: { '@': radice },
})

const css = require('node:fs').readFileSync(path.join(radice, 'app/globals.css'), 'utf8')
// the tokens of :root only: the pictures are the same in the two themes
const token = [...css.matchAll(/:root\s*{([^}]*)}/g)].map((m) => m[1]).join('\n')

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-gl=swiftshader', '--ignore-gpu-blocklist'],
})
const pagina = await browser.newPage({ deviceScaleFactor: 2 })
await pagina.setContent(`<style>:root{${token}}</style><body></body>`)
await pagina.addScriptTag({ content: outputFiles[0].text })
const scelti = process.argv.slice(2)
let totale = 0
for (const nome of await pagina.evaluate(() => window.OGGETTI)) {
  if (scelti.length > 0 && !scelti.includes(nome)) continue
  const dati = await pagina.evaluate((n) => window.ritratto(n), nome)
  const file = path.join(fuori, `${nome}.webp`)
  writeFileSync(file, Buffer.from(dati.split(',')[1], 'base64'))
  totale += statSync(file).size
}
await browser.close()
console.log(`public/brand/3d: ${Math.round(totale / 1024)} kB`)
