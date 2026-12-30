import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  Scene,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { colore } from '@/components/tre-d/oggetti'

/*
 * The stage of the small 3D scenes (1.102.0): the renderer, the light of the brand, the loop that
 * runs only on the screen, a finger that turns what is on it. A scene gives what to put on it and
 * how it moves; everything it adds is thrown away with the stage.
 *
 * Rules for every scene, so that the app stays fluid: loaded after the first paint only
 * (./usa-scena.ts), one live canvas per page, pixel ratio capped, no shadow map, stopped out of
 * view and with the tab hidden, one still frame with «Riduci movimento».
 */

export type ScenaViva = { ferma: () => void }

export type OpzioniScena = { fermo: boolean; onPronta?: () => void }

export type Palco = {
  scena: Scene
  camera: PerspectiveCamera
  /** What the finger turns. */
  mondo: Group
  /** How much the finger has turned it, and how fast it is still going (radians a second). */
  giro: { angolo: number; velocita: number; preso: boolean }
}

export type Regia = {
  /** Every frame: seconds since the start and since the last frame. */
  muovi: (tempo: number, dt: number) => void
  /** The size changed: the camera is the scene's. */
  misura?: (w: number, h: number) => void
  /** A tap without dragging, from -1 to 1 on both axes. */
  tocco?: (x: number, y: number) => void
  /** The finger moved, in pixels: given, the stage does not turn the world by itself. */
  trascina?: (dx: number) => void
}

/** A soft round spot, for the shade on the ground and the light behind. */
export function macchia(tinta: Color, forza: number, somma: boolean): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const s = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  s.addColorStop(0, 'rgba(255,255,255,1)')
  s.addColorStop(0.45, 'rgba(255,255,255,0.36)')
  s.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = s
  g.fillRect(0, 0, 128, 128)
  return new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      map: new CanvasTexture(c),
      color: tinta,
      transparent: true,
      opacity: forza,
      depthWrite: false,
      ...(somma ? { blending: AdditiveBlending } : {}),
    }),
  )
}

export function avviaPalco(canvas: HTMLCanvasElement, opzioni: OpzioniScena, regia: (p: Palco) => Regia): ScenaViva {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 2 : 1.75))
  renderer.setClearColor(0x000000, 0)

  const scena = new Scene()
  const generatore = new PMREMGenerator(renderer)
  const stanza = new RoomEnvironment()
  const riflessi = generatore.fromScene(stanza, 0.04)
  scena.environment = riflessi.texture
  scena.environmentIntensity = 0.6
  stanza.dispose()
  generatore.dispose()

  const chiave = new DirectionalLight(colore('--montagna-sole', '#ffb06a').lerp(new Color(1, 1, 1), 0.7), 2.5)
  chiave.position.set(3, 4.5, 5)
  const taglio = new DirectionalLight(colore('--brand-fire-flame', '#ff9a2c'), 2)
  taglio.position.set(-5, 1.5, -2.5)
  const sotto = new PointLight(colore('--brand-fire-ember', '#f0521d'), 6, 9, 1.7)
  sotto.position.set(-0.6, -1.9, 2)
  scena.add(chiave, taglio, sotto)

  const camera = new PerspectiveCamera(26, 1, 0.1, 40)
  camera.position.set(0, 0.35, 6.4)
  camera.lookAt(0, 0, 0)
  const mondo = new Group()
  scena.add(mondo)
  const giro = { angolo: 0, velocita: 0, preso: false }
  const r = regia({ scena, camera, mondo, giro })

  function misura() {
    const w = canvas.clientWidth || 200
    const h = canvas.clientHeight || 200
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    r.misura?.(w, h)
    camera.updateProjectionMatrix()
  }

  let frame = 0
  let attivo = false
  let inVista = false
  let compilata = opzioni.fermo
  let finita = false
  let prima = true
  let ultimo = 0
  let tempo = 0
  function disegna(ora: number) {
    frame = requestAnimationFrame(disegna)
    const dt = Math.min(0.05, (ora - ultimo) / 1000)
    ultimo = ora
    tempo += dt
    if (!giro.preso) {
      giro.angolo += giro.velocita * dt
      giro.velocita *= Math.exp(-dt * 2.2)
    }
    r.muovi(tempo, dt)
    renderer.render(scena, camera)
    if (prima) {
      prima = false
      opzioni.onPronta?.()
    }
  }
  function regola() {
    const deve = inVista && compilata && !document.hidden && !opzioni.fermo
    if (deve === attivo) return
    attivo = deve
    cancelAnimationFrame(frame)
    if (deve) {
      ultimo = performance.now()
      frame = requestAnimationFrame(disegna)
    }
  }
  function unFotogramma() {
    r.muovi(0, 0)
    renderer.render(scena, camera)
    opzioni.onPronta?.()
  }

  const cambiaMisura = new ResizeObserver(() => {
    misura()
    if (opzioni.fermo) unFotogramma()
  })
  const vista = new IntersectionObserver((voci) => {
    inVista = voci[0]?.isIntersecting ?? true
    regola()
  })

  let dito: { id: number; x: number; ora: number; mosso: number } | null = null
  const giu = (e: PointerEvent) => {
    if (opzioni.fermo) return
    dito = { id: e.pointerId, x: e.clientX, ora: performance.now(), mosso: 0 }
    giro.preso = true
    giro.velocita = 0
    canvas.setPointerCapture(e.pointerId)
  }
  const muovi = (e: PointerEvent) => {
    if (!dito || dito.id !== e.pointerId) return
    const dx = e.clientX - dito.x
    const ora = performance.now()
    dito.mosso += Math.abs(dx)
    if (r.trascina) r.trascina(dx)
    else {
      giro.angolo += dx * 0.011
      giro.velocita = Math.max(-14, Math.min(14, (dx * 0.011) / Math.max(0.008, (ora - dito.ora) / 1000)))
    }
    dito.x = e.clientX
    dito.ora = ora
  }
  const su = (e: PointerEvent) => {
    const era = dito
    dito = null
    giro.preso = false
    if (!era || e.type !== 'pointerup') return
    // held still before letting go: it stays where the finger left it
    if (performance.now() - era.ora > 90) giro.velocita = 0
    if (era.mosso > 5) return
    const q = canvas.getBoundingClientRect()
    r.tocco?.(((e.clientX - q.left) / q.width) * 2 - 1, -((e.clientY - q.top) / q.height) * 2 + 1)
  }
  const perso = (e: Event) => {
    // the phone took the GPU back: the still picture underneath comes back
    e.preventDefault()
    cancelAnimationFrame(frame)
    canvas.style.opacity = '0'
  }
  canvas.addEventListener('pointerdown', giu)
  canvas.addEventListener('pointermove', muovi)
  canvas.addEventListener('pointerup', su)
  canvas.addEventListener('pointercancel', su)
  canvas.addEventListener('webglcontextlost', perso)
  document.addEventListener('visibilitychange', regola)

  misura()
  cambiaMisura.observe(canvas)
  vista.observe(canvas)
  if (opzioni.fermo) unFotogramma()
  else {
    // the shaders compile aside (KHR_parallel_shader_compile): the page never stops for them
    const via = () => {
      if (finita) return
      compilata = true
      regola()
    }
    renderer.compileAsync(scena, camera).then(via, via)
  }

  return {
    ferma() {
      finita = true
      cancelAnimationFrame(frame)
      cambiaMisura.disconnect()
      vista.disconnect()
      canvas.removeEventListener('pointerdown', giu)
      canvas.removeEventListener('pointermove', muovi)
      canvas.removeEventListener('pointerup', su)
      canvas.removeEventListener('pointercancel', su)
      canvas.removeEventListener('webglcontextlost', perso)
      document.removeEventListener('visibilitychange', regola)
      scena.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points) {
          o.geometry.dispose()
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            m.map?.dispose()
            m.dispose()
          }
        }
      })
      riflessi.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
