import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
  type Texture,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/*
 * The podium of the students' leaderboard (1.101.0, Dany: «fallo anche un po' più 3D a livello
 * grafico e più fluido possibile»): three plinths that rise one after the other, and on each a
 * struck medal, gold, silver and bronze, that floats and turns. A tap spins it, a finger turns the
 * whole podium.
 *
 * Only decoration: names, points and streaks are words in the page (./classifica-vista.tsx), under
 * the plinths. Light on purpose: about 6,000 triangles, no file downloaded (the relief of the medals
 * is drawn on a canvas), no shadow map, pixel ratio capped, stopped out of view and with the tab
 * hidden. Loaded after the first paint only (./podio-3d.tsx); with «Riduci movimento» one still frame.
 */

export type ScenaPodio = { ferma: () => void }

type Metallo = 'oro' | 'argento' | 'bronzo'
/** Left to right, as they are drawn: second, first, third. */
const POSTI: readonly { posto: number; metallo: Metallo; colonna: -1 | 0 | 1; altezza: number; ritardo: number }[] = [
  { posto: 2, metallo: 'argento', colonna: -1, altezza: 1.05, ritardo: 0.16 },
  { posto: 1, metallo: 'oro', colonna: 0, altezza: 1.6, ritardo: 0.32 },
  { posto: 3, metallo: 'bronzo', colonna: 1, altezza: 0.72, ritardo: 0 },
]
const DISTANZA = 9.6

function colore(nome: string, riserva: string): Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
  try {
    return new Color(v || riserva)
  } catch {
    return new Color(riserva)
  }
}

/** The face of a medal, the number in a wreath: as a height map light is high, as a colour the field is a shade darker. */
function faccia(numero: number, campo: string, segno: string): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = campo
  g.fillRect(0, 0, 256, 256)
  g.translate(128, 128)
  g.strokeStyle = segno
  g.lineWidth = 3
  g.beginPath()
  g.arc(0, 0, 112, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = segno
  for (const lato of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + lato * (0.28 + i * 0.27)
      for (const fuori of [0, 1]) {
        g.save()
        g.translate(Math.cos(a) * (fuori ? 94 : 80), Math.sin(a) * (fuori ? 94 : 80))
        g.rotate(a + lato * (fuori ? 0.75 : 2.2))
        g.beginPath()
        g.ellipse(0, 0, 12, 4.6, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
  }
  g.fillStyle = '#ffffff'
  g.font = '800 118px ui-sans-serif, system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(numero), 0, 8)
  const t = new CanvasTexture(c)
  t.anisotropy = 4
  return t
}

/** A soft round light, for the halo behind the gold and the shade under the medals. */
function alone(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const s = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  s.addColorStop(0, 'rgba(255,255,255,1)')
  s.addColorStop(0.4, 'rgba(255,255,255,0.35)')
  s.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = s
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

const VERTICI = /* glsl */ `
  attribute float aSeme;
  uniform float uTempo;
  uniform float uScala;
  varying float vA;
  void main() {
    float vita = fract(aSeme * 7.13 + uTempo * (0.05 + 0.05 * fract(aSeme * 3.7)));
    vec3 p = position;
    p.y += vita * 4.2;
    p.x += sin(uTempo * 0.7 + aSeme * 40.0) * 0.22;
    vA = smoothstep(0.0, 0.12, vita) * (1.0 - smoothstep(0.55, 1.0, vita));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uScala * (1.4 + 2.4 * fract(aSeme * 5.1)) * (12.0 / -mv.z);
  }
`
const FRAMMENTI = /* glsl */ `
  uniform vec3 uColore;
  varying float vA;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColore, a * a * vA * 0.8);
  }
`

/** 0 to 1 with a small overshoot: a plinth that rises and settles. */
function molla(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const c = 1.3
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

export function avviaPodio(canvas: HTMLCanvasElement, opzioni: { fermo: boolean; onPronta?: () => void }): ScenaPodio {
  const piccolo = window.innerWidth < 768
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, piccolo ? 2 : 1.75))
  renderer.setClearColor(0x000000, 0)

  const scena = new Scene()
  // metal is only what it reflects: a small lit room, prefiltered once
  const generatore = new PMREMGenerator(renderer)
  const stanza = new RoomEnvironment()
  const riflessi = generatore.fromScene(stanza, 0.04)
  scena.environment = riflessi.texture
  scena.environmentIntensity = 0.62
  stanza.dispose()
  generatore.dispose()

  // from a little above, with the foot of the plinths on the lower edge: the names are right under them
  const camera = new PerspectiveCamera(25, 1, 0.1, 40)
  camera.position.set(0, 2.9, DISTANZA)
  camera.lookAt(0, 1.62, 0)

  const brace = colore('--brand-fire-ember', '#f0521d')
  const chiave = new DirectionalLight(colore('--montagna-sole', '#ffb06a').lerp(new Color(1, 1, 1), 0.6), 2.5)
  chiave.position.set(3.5, 5, 5)
  scena.add(chiave)
  const taglio = new DirectionalLight(colore('--brand-fire-flame', '#ff9a2c'), 1.5)
  taglio.position.set(-5, 2, -3)
  scena.add(taglio)
  const fuoco = new PointLight(brace, 9, 9, 1.8)
  fuoco.position.set(0, 0.2, 2.6)
  scena.add(fuoco)

  const mondo = new Group()
  scena.add(mondo)
  const texture: Texture[] = []
  const luce = alone()
  texture.push(luce)

  const pietra = new MeshStandardMaterial({ color: colore('--podio-pietra', '#43212a'), roughness: 0.46, metalness: 0.3, flatShading: true })
  const profilo = [
    [0, 0], [1.0, 0], [1.0, 0.05], [0.94, 0.09], [0.94, 0.9], [0.97, 0.94], [0.97, 0.985], [0.94, 1], [0, 1],
  ].map(([x, y]) => new Vector2(x, y))
  // cut stone: eight faces, one of them square to the eye
  const geoPlinto = new LatheGeometry(profilo, 8, Math.PI / 8)
  const geoAnello = new TorusGeometry(0.965, 0.017, 8, 8)
  geoAnello.rotateZ(Math.PI / 8)
  const geoMoneta = new CylinderGeometry(0.6, 0.6, 0.1, 64, 1, true)
  geoMoneta.rotateX(Math.PI / 2)
  const geoFaccia = new CircleGeometry(0.6, 64)
  const geoBordo = new TorusGeometry(0.6, 0.062, 14, 72)
  const geoDisco = new CircleGeometry(1, 40)

  const pezzi = POSTI.map((p) => {
    const chiaro = colore(`--medaglia-${p.metallo}-chiaro`, '#f6dc84')
    const scuro = colore(`--medaglia-${p.metallo}-scuro`, '#b8860b')
    const metallo = scuro.clone().lerp(chiaro, p.metallo === 'argento' ? 0.55 : 0.34)
    const gruppo = new Group()
    mondo.add(gruppo)

    const plinto = new Mesh(geoPlinto, pietra)
    gruppo.add(plinto)
    const anello = new Mesh(geoAnello, new MeshStandardMaterial({ color: metallo, emissive: metallo, emissiveIntensity: 0.9, roughness: 0.3, metalness: 1 }))
    anello.rotation.x = Math.PI / 2
    gruppo.add(anello)
    // the light of the medal on the stone under it
    const macchia = new Mesh(geoDisco, new MeshBasicMaterial({ map: luce, color: metallo, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending }))
    macchia.rotation.x = -Math.PI / 2
    macchia.scale.setScalar(0.82)
    gruppo.add(macchia)

    const bump = faccia(p.posto, '#6a6a6a', '#e6e6e6')
    const mappa = faccia(p.posto, '#b4b4b4', '#ffffff')
    mappa.colorSpace = SRGBColorSpace
    texture.push(bump, mappa)
    const conio = new MeshStandardMaterial({ color: metallo.clone().lerp(chiaro, 0.55), map: mappa, bumpMap: bump, bumpScale: 4, roughness: 0.34, metalness: 0.92 })
    const costa = new MeshStandardMaterial({ color: metallo, roughness: 0.22, metalness: 1 })
    const medaglia = new Group()
    // two faces, both with the number upright
    for (const verso of [0, Math.PI]) {
      const lato = new Mesh(geoFaccia, conio)
      lato.rotation.y = verso
      lato.position.z = verso === 0 ? 0.05 : -0.05
      medaglia.add(lato)
    }
    medaglia.add(new Mesh(geoMoneta, costa))
    medaglia.add(new Mesh(geoBordo, costa))
    medaglia.userData.posto = p.posto
    medaglia.scale.setScalar(p.posto === 1 ? 1.14 : 1)
    gruppo.add(medaglia)

    const aureola = new Mesh(geoDisco, new MeshBasicMaterial({ map: luce, color: metallo, transparent: true, opacity: p.posto === 1 ? 0.42 : 0.2, depthWrite: false, blending: AdditiveBlending }))
    aureola.position.z = -0.6
    aureola.scale.setScalar(p.posto === 1 ? 1.9 : 1.35)
    gruppo.add(aureola)
    return { ...p, gruppo, plinto, anello, macchia, medaglia, aureola, giro: 0, spinta: 0 }
  })

  const quante = piccolo ? 26 : 44
  const posizioni = new Float32Array(quante * 3)
  const semi = new Float32Array(quante)
  for (let i = 0; i < quante; i++) {
    const a = (i * 0.618034) % 1
    posizioni[i * 3] = (a - 0.5) * 9
    posizioni[i * 3 + 1] = -0.5
    posizioni[i * 3 + 2] = ((i * 0.381966) % 1) * 3 - 2.2
    semi[i] = (i * 0.754877) % 1
  }
  const geoBraci = new BufferGeometry()
  geoBraci.setAttribute('position', new BufferAttribute(posizioni, 3))
  geoBraci.setAttribute('aSeme', new BufferAttribute(semi, 1))
  const matBraci = new ShaderMaterial({
    vertexShader: VERTICI,
    fragmentShader: FRAMMENTI,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTempo: { value: 0 }, uScala: { value: 1 }, uColore: { value: colore('--brand-fire-flame', '#ff9a2c') } },
  })
  const braci = new Points(geoBraci, matBraci)
  braci.frustumCulled = false
  braci.visible = !opzioni.fermo
  scena.add(braci)

  let raggio = 0.9
  let giro = 0
  let velocita = 0
  let trascina: { id: number; x: number; mosso: boolean } | null = null

  function applica(tempo: number, dt: number) {
    for (const p of pezzi) {
      const sale = opzioni.fermo ? 1 : molla((tempo - p.ritardo) / 0.75)
      const cade = opzioni.fermo ? 1 : Math.min(1, Math.max(0, (tempo - p.ritardo - 0.4) / 0.95))
      const posa = 1 - (1 - cade) ** 3
      const alto = Math.max(0.001, p.altezza * sale)
      p.plinto.scale.set(raggio, alto, raggio)
      p.anello.position.y = alto
      p.anello.scale.setScalar(raggio)
      p.macchia.position.y = alto + 0.012
      p.spinta *= Math.exp(-dt * 1.7)
      p.giro += p.spinta * dt
      // the spin ends on a face, never on the edge
      const fronte = Math.round(p.giro / Math.PI) * Math.PI
      if (Math.abs(p.spinta) < 2.2) p.giro += (fronte - p.giro) * (1 - Math.exp(-dt * 3.4))
      const dondola = opzioni.fermo ? (p.colonna === 0 ? -0.16 : p.colonna * -0.34) : Math.sin(tempo * 0.95 + p.colonna * 1.1) * 0.42
      const galleggia = opzioni.fermo ? 0 : Math.sin(tempo * 1.5 + p.colonna * 1.7) * 0.045
      p.medaglia.position.y = alto + (p.posto === 1 ? 0.92 : 0.82) + galleggia + (1 - posa) * 2.6
      p.medaglia.rotation.y = dondola + p.giro + (1 - posa) * Math.PI * 3
      p.medaglia.rotation.x = -0.06
      p.medaglia.visible = cade > 0
      p.aureola.position.y = p.medaglia.position.y
      const materiale = p.aureola.material
      materiale.opacity = (p.posto === 1 ? 0.42 : 0.2) * posa
      p.macchia.material.opacity = 0.5 * posa
    }
    mondo.rotation.y = giro
    matBraci.uniforms.uTempo!.value = tempo
  }

  function misura() {
    const w = canvas.clientWidth || 340
    const h = canvas.clientHeight || 230
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    // each plinth stands in the middle of its third of the width, over its name
    const larga = 2 * DISTANZA * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect
    const passo = larga / 3
    raggio = Math.min(0.95, passo * 0.43)
    for (const p of pezzi) p.gruppo.position.x = p.colonna * passo
    matBraci.uniforms.uScala!.value = renderer.getPixelRatio()
  }

  let frame = 0
  let attivo = false
  let inVista = false
  let compilata = false
  let finita = false
  let prima = true
  let ultimo = 0
  let tempo = 0
  function disegna(ora: number) {
    frame = requestAnimationFrame(disegna)
    const dt = Math.min(0.05, (ora - ultimo) / 1000)
    ultimo = ora
    tempo += dt
    if (!trascina) {
      giro += velocita
      velocita *= Math.exp(-dt * 5)
      giro *= Math.exp(-dt * 2.4)
    }
    applica(tempo, dt)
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
    applica(0, 0)
    renderer.render(scena, camera)
    opzioni.onPronta?.()
  }

  const cambiaMisura = new ResizeObserver(() => {
    misura()
    if (opzioni.fermo) unFotogramma()
  })
  // the plinths rise when the podium is on the screen, not before
  const vista = new IntersectionObserver((voci) => {
    inVista = voci[0]?.isIntersecting ?? true
    regola()
  })

  const raggioTocco = new Raycaster()
  const punto = new Vector2()
  const giu = (e: PointerEvent) => {
    if (opzioni.fermo) return
    trascina = { id: e.pointerId, x: e.clientX, mosso: false }
    velocita = 0
    canvas.setPointerCapture(e.pointerId)
  }
  const muovi = (e: PointerEvent) => {
    if (!trascina || trascina.id !== e.pointerId) return
    const dx = e.clientX - trascina.x
    if (Math.abs(dx) > 3) trascina.mosso = true
    trascina.x = e.clientX
    giro = Math.max(-0.7, Math.min(0.7, giro + dx * 0.005))
    velocita = dx * 0.002
  }
  const su = (e: PointerEvent) => {
    const era = trascina
    trascina = null
    if (!era || era.mosso || e.type !== 'pointerup') return
    // a tap on a medal spins it
    const r = canvas.getBoundingClientRect()
    punto.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    raggioTocco.setFromCamera(punto, camera)
    const colpita = pezzi.find((p) => raggioTocco.intersectObject(p.gruppo, true).length > 0)
    if (colpita) colpita.spinta = 17
  }
  const perso = (e: Event) => {
    // the phone took the GPU back: the still podium underneath comes back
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
  const via = () => {
    if (finita) return
    compilata = true
    regola()
  }
  // the shaders compile aside (KHR_parallel_shader_compile): the page never stops for them
  if (opzioni.fermo) unFotogramma()
  else renderer.compileAsync(scena, camera).then(via, via)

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
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
        }
      })
      for (const t of texture) t.dispose()
      riflessi.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
