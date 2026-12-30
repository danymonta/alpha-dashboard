import type { NomeOggetto } from '@/components/tre-d/nomi'
import { colore, costruisciOggetto } from '@/components/tre-d/oggetti'
import { avviaPalco, macchia, type OpzioniScena, type ScenaViva } from '@/components/tre-d/palco'

/*
 * One object of the app, alive (1.102.0): it floats and sways, a finger turns it, a tap spins it.
 * Its still picture (public/brand/3d, npm run oggetti-3d) is this same scene in its first frame.
 */
export function avviaOggetto(canvas: HTMLCanvasElement, nome: NomeOggetto, opzioni: OpzioniScena): ScenaViva {
  return avviaPalco(canvas, opzioni, ({ camera, mondo, scena, giro }) => {
    const oggetto = costruisciOggetto(nome)
    mondo.add(oggetto)
    const ombra = macchia(colore('--brand-palco', '#121214'), 0.55, false)
    ombra.rotation.x = -Math.PI / 2
    ombra.position.y = -1.32
    ombra.scale.set(1.05, 0.62, 1)
    scena.add(ombra)
    camera.position.set(0, 0.55, 6.6)
    camera.lookAt(0, -0.06, 0)
    return {
      muovi(tempo, dt) {
        // left alone, it comes back to its good side
        if (!giro.preso && Math.abs(giro.velocita) < 0.8) {
          const fronte = Math.round(giro.angolo / (Math.PI * 2)) * Math.PI * 2
          giro.angolo += (fronte - giro.angolo) * (1 - Math.exp(-dt * 1.6))
        }
        const alto = opzioni.fermo ? 0 : Math.sin(tempo * 1.25) * 0.055
        mondo.position.y = alto
        mondo.rotation.y = giro.angolo + (opzioni.fermo ? 0 : Math.sin(tempo * 0.7) * 0.2)
        mondo.rotation.x = opzioni.fermo ? 0 : Math.sin(tempo * 0.9 + 1) * 0.035
        ombra.material.opacity = 0.55 - alto * 1.6
      },
      tocco() {
        giro.velocita = 13
      },
    }
  })
}
