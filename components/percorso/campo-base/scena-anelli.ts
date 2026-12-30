import { Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import { colore } from '@/components/tre-d/oggetti'
import { avviaPalco, macchia, type OpzioniScena, type ScenaViva } from '@/components/tre-d/palco'
import { scintille } from '@/components/tre-d/scintille'

/*
 * The gymnastic rings on the client's Home (1.102.0): the tool of a workout at home, hanging from
 * two straps. They are two pendulums: a breath of air keeps them alive, a finger pushes them, a tap
 * swings the one it touches. About 9,000 triangles, no file but the still picture under them.
 */

const CIMA = 3.1
const LUNGA = 2.75
const PASSO = 0.98

type Anello = { perno: Group; lato: -1 | 1; dritto: number; vDritto: number; fondo: number; vFondo: number; torce: number; vTorce: number }

export function avviaAnelli(canvas: HTMLCanvasElement, opzioni: OpzioniScena): ScenaViva {
  return avviaPalco(canvas, opzioni, ({ scena, camera, mondo }) => {
    const legno = new MeshStandardMaterial({ color: colore('--oggetto-legno', '#c98a4e'), roughness: 0.42, metalness: 0.04 })
    const cinghia = new MeshStandardMaterial({ color: colore('--oggetto-lacca', '#a3263a'), roughness: 0.72, metalness: 0 })
    const filo = new MeshStandardMaterial({ color: colore('--montagna-oro', '#f6c65b'), roughness: 0.6, metalness: 0.1 })
    const metallo = new MeshStandardMaterial({ color: colore('--medaglia-oro-scuro', '#b8860b').lerp(new Color(1, 1, 1), 0.25), roughness: 0.25, metalness: 0.9 })
    const geoAnello = new TorusGeometry(0.62, 0.088, 28, 96)
    const geoCinghia = new RoundedBoxGeometry(0.2, LUNGA, 0.035, 2, 0.015)
    const geoFilo = new RoundedBoxGeometry(0.035, LUNGA, 0.04, 1, 0.01)
    const geoGiro = new CylinderGeometry(0.115, 0.115, 0.21, 28, 1, true)
    const geoFibbia = new RoundedBoxGeometry(0.29, 0.19, 0.1, 3, 0.03)

    const anelli: Anello[] = ([-1, 1] as const).map((lato) => {
      const perno = new Group()
      perno.position.set(lato * PASSO, CIMA, 0)
      const metti = (geo: Mesh['geometry'], mat: MeshStandardMaterial, y: number, z = 0) => {
        const m = new Mesh(geo, mat)
        m.position.set(0, y, z)
        perno.add(m)
        return m
      }
      // the strap goes down behind the ring and comes back in front of it
      for (const z of [-0.1, 0.1]) {
        metti(geoCinghia, cinghia, -LUNGA / 2, z)
        metti(geoFilo, filo, -LUNGA / 2, z)
      }
      metti(geoGiro, cinghia, -LUNGA).rotation.z = Math.PI / 2
      metti(geoFibbia, metallo, -LUNGA + 0.66, 0.14)
      metti(geoAnello, legno, -LUNGA - 0.55)
      mondo.add(perno)
      return { perno, lato, dritto: lato * 0.02, vDritto: 0, fondo: 0, vFondo: 0, torce: lato * 0.34, vTorce: 0 }
    })

    const calore = macchia(colore('--brand-fire-ember', '#f0521d'), 0.5, true)
    calore.scale.set(3.4, 2, 1)
    calore.position.set(0, -1.6, -1.6)
    scena.add(calore)
    const punti = scintille(18, 6, 4.4)
    punti.punti.visible = !opzioni.fermo
    scena.add(punti.punti)

    const raggio = new Raycaster()
    const punto = new Vector2()

    return {
      misura(w, h) {
        // the words are on the left: the rings hang over the right part
        const largo = w / h > 2.6
        camera.fov = 26
        camera.position.set(0, 0.1, largo ? 8.4 : 8.9)
        camera.lookAt(0, 0.05, 0)
        camera.setViewOffset(w, h, largo ? -w * 0.29 : -w * 0.26, 0, w, h)
        punti.scala(Math.min(2, window.devicePixelRatio || 1))
      },
      muovi(tempo, dt) {
        // two short steps: a pendulum stays stable also when a frame is late
        const passo = dt / 2
        for (let k = 0; k < 2; k++) {
          for (const a of anelli) {
            const aria = Math.sin(tempo * 0.83 + a.lato * 0.9) * 0.05 + Math.sin(tempo * 0.37 + a.lato) * 0.04
            a.vDritto += (-6.2 * Math.sin(a.dritto) - 0.55 * a.vDritto + aria) * passo
            a.dritto += a.vDritto * passo
            a.vFondo += (-6.2 * Math.sin(a.fondo) - 0.55 * a.vFondo + aria * 1.6) * passo
            a.fondo += a.vFondo * passo
            a.vTorce += (-5 * (a.torce - a.lato * 0.34) - 0.8 * a.vTorce - a.vDritto * 1.4) * passo
            a.torce += a.vTorce * passo
          }
        }
        // the rings never cross: they knock and give half of the push to each other
        const [sinistra, destra] = anelli as [Anello, Anello]
        if (destra.dritto - sinistra.dritto < -0.16) {
          const v = sinistra.vDritto
          sinistra.vDritto = destra.vDritto * 0.8
          destra.vDritto = v * 0.8
          const oltre = (-0.16 - (destra.dritto - sinistra.dritto)) / 2
          sinistra.dritto -= oltre
          destra.dritto += oltre
        }
        for (const a of anelli) {
          a.perno.rotation.set(a.fondo, a.torce, a.dritto, 'ZXY')
        }
        punti.muovi(tempo)
      },
      trascina(dx) {
        for (const a of anelli) a.vDritto = Math.max(-2.6, Math.min(2.6, a.vDritto + dx * 0.016))
      },
      tocco(x, y) {
        punto.set(x, y)
        raggio.setFromCamera(punto, camera)
        const colpito = anelli.find((a) => raggio.intersectObject(a.perno, true).length > 0)
        for (const a of colpito ? [colpito] : anelli) {
          a.vFondo -= colpito ? 1.9 : 0.9
          a.vTorce += a.lato * 3
        }
      },
    }
  })
}
