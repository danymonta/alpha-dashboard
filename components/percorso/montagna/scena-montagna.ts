import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'

/*
 * The climb of the client's path (1.98.0, Dany: «vorrei qualcosa di più 3D che non appesantisca
 * troppo»): a low-poly mountain, the seven stages as camps on a trail that lights up behind the
 * client, his flame on the current one, the rocket waiting on the summit.
 *
 * Built to stay light on a phone: about 5,000 triangles, no texture downloaded, no shadow map, one
 * light that moves (the client's flame). The pixel ratio is capped, the loop runs at 30 frames a
 * second and at full speed only while something moves, and it stops out of view and with the tab
 * hidden. Loaded after the first paint only (./montagna-percorso.tsx); with «Riduci movimento» one
 * still frame, never a loop.
 */

export type StatoSalita = {
  /** How far the client is, in stages: 2.5 = half way between the third and the fourth. */
  posizione: number
  /** The path has started: the summit is lit. */
  lanciato: boolean
}

export type ScenaMontagna = { aggiorna: (s: StatoSalita) => void; ferma: () => void }

const LATO = 13
const CELLE = 50
const RAGGIO = 5.6
const ALTEZZA = 4.7
/** The seven camps on the face the camera sees, zigzagging up to the summit. */
const CAMPI: readonly (readonly [number, number])[] = [
  [-2.5, 3.7],
  [1.35, 3.35],
  [-1.25, 2.75],
  [1.3, 2.05],
  [-0.85, 1.45],
  [0.55, 0.8],
  [0, 0],
]
const CAMPIONI = 240

function colore(nome: string, riserva: string): Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
  try {
    return new Color(v || riserva)
  } catch {
    return new Color(riserva)
  }
}

/** A repeatable pseudo-random number of a lattice point: the mountain is the same at every visit. */
function caso(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function rumore(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi))
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi))
  const a = caso(xi, yi) + (caso(xi + 1, yi) - caso(xi, yi)) * u
  const b = caso(xi, yi + 1) + (caso(xi + 1, yi + 1) - caso(xi, yi + 1)) * u
  return a + (b - a) * v
}

function altezza(x: number, z: number): number {
  const r = Math.hypot(x, z)
  const vetta = Math.pow(Math.max(0, 1 - r / RAGGIO), 1.55) * ALTEZZA
  const creste = 1 - Math.abs(rumore(x * 0.75 + 7, z * 0.75 + 3) * 2 - 1)
  const grana = rumore(x * 1.9 + 31, z * 1.9 + 17) - 0.5
  const forza = Math.min(1, r / 1.5)
  // two lower peaks behind, for the depth of the skyline
  const spalla = 2.2 * Math.exp(-((x + 3.3) ** 2 + (z + 2.4) ** 2) / 1.9) + 1.7 * Math.exp(-((x - 3.5) ** 2 + (z + 1.9) ** 2) / 1.5)
  return vetta + spalla + (creste * 0.55 + grana * 0.45) * forza * (0.45 + vetta * 0.16) - 0.25
}

type Terreno = { geometria: BufferGeometry; quota: (x: number, z: number) => number }

function creaTerreno(base: Color, medio: Color, cima: Color): Terreno {
  const n = CELLE + 1
  const passo = LATO / CELLE
  const h = new Float32Array(n * n)
  const px = new Float32Array(n * n)
  const pz = new Float32Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      px[k] = -LATO / 2 + i * passo
      pz[k] = -LATO / 2 + j * passo
      h[k] = altezza(px[k]!, pz[k]!)
    }
  }
  // the same split of every cell for the mesh and for the height under the trail: the trail never sinks
  const quota = (x: number, z: number) => {
    const fx = Math.min(CELLE - 1e-4, Math.max(0, (x + LATO / 2) / passo))
    const fz = Math.min(CELLE - 1e-4, Math.max(0, (z + LATO / 2) / passo))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const a = h[j * n + i]!
    const b = h[j * n + i + 1]!
    const c = h[(j + 1) * n + i]!
    const d = h[(j + 1) * n + i + 1]!
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
  }
  const pos: number[] = []
  const col: number[] = []
  const tinta = new Color()
  const faccia = (...ks: [number, number, number]) => {
    const cx = (px[ks[0]]! + px[ks[1]]! + px[ks[2]]!) / 3
    const cz = (pz[ks[0]]! + pz[ks[1]]! + pz[ks[2]]!) / 3
    // a round island of rock: its corners are not drawn
    if (Math.hypot(cx, cz) > LATO / 2 - 0.2) return
    const m = (h[ks[0]]! + h[ks[1]]! + h[ks[2]]!) / 3
    const t = Math.min(1, Math.max(0, m / ALTEZZA))
    tinta.copy(base).lerp(medio, Math.min(1, t * 1.7))
    const neve = Math.min(1, Math.max(0, (t - 0.62 + (caso(ks[0], ks[2]) - 0.5) * 0.16) * 7))
    tinta.lerp(cima, neve)
    tinta.multiplyScalar(0.86 + caso(ks[1], ks[0]) * 0.28)
    for (const k of ks) {
      pos.push(px[k]!, h[k]!, pz[k]!)
      col.push(tinta.r, tinta.g, tinta.b)
    }
  }
  for (let j = 0; j < CELLE; j++) {
    for (let i = 0; i < CELLE; i++) {
      const a = j * n + i
      faccia(a, a + n, a + 1)
      faccia(a + 1, a + n, a + n + 1)
    }
  }
  const geometria = new BufferGeometry()
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geometria.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  geometria.computeVertexNormals()
  return { geometria, quota }
}

/** A soft round light, drawn once on a small canvas: the halo of a camp, of the flame, of the sun. */
function alone(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  g.addColorStop(0.6, 'rgba(255,255,255,0.1)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

const BRACI_VERTEX = /* glsl */ `
  attribute vec4 aSeme;
  uniform float uTempo;
  uniform float uScala;
  varying float vA;
  void main() {
    float vita = fract(aSeme.w + uTempo * (0.03 + aSeme.z * 0.05));
    vec3 p = vec3(aSeme.x * 5.5 + sin(vita * 9.0 + aSeme.w * 20.0) * 0.25, vita * 6.5 - 0.4, aSeme.y * 4.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = smoothstep(0.0, 0.15, vita) * (1.0 - smoothstep(0.55, 1.0, vita));
    gl_PointSize = mix(1.5, 4.0, aSeme.z) * uScala * (9.0 / -mv.z);
  }
`
const BRACI_FRAGMENT = /* glsl */ `
  uniform vec3 uColore;
  varying float vA;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColore, a * a * vA * 0.85);
  }
`

export function avviaMontagna(
  canvas: HTMLCanvasElement,
  opzioni: { iniziale: StatoSalita; fermo: boolean; onPronta?: () => void },
): ScenaMontagna {
  const piccolo = window.innerWidth < 768
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, piccolo ? 2 : 1.75))
  renderer.setClearColor(0x000000, 0)

  const nucleo = colore('--brand-fire-core', '#ffe2a3')
  const fiamma = colore('--brand-fire-flame', '#ff9a2c')
  const brace = colore('--brand-fire-ember', '#f0521d')
  const oro = colore('--montagna-oro', '#f6c65b')
  const spento = colore('--montagna-spento', '#8d7f80')

  const scena = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 60)
  const mondo = new Group()
  scena.add(mondo)

  // the light of a sunset behind the right shoulder, a cool fill from the left
  scena.add(new HemisphereLight(colore('--montagna-cielo', '#8a7391'), colore('--montagna-base', '#120d10'), 1.5))
  const sole = new DirectionalLight(colore('--montagna-sole', '#ffb06a'), 3.4)
  sole.position.set(6, 4.2, 1.2)
  scena.add(sole)

  const { geometria, quota } = creaTerreno(
    colore('--montagna-base', '#1b1317'),
    colore('--montagna-roccia', '#5b3038'),
    colore('--montagna-cima', '#f3e6da'),
  )
  mondo.add(new Mesh(geometria, new MeshLambertMaterial({ vertexColors: true, flatShading: true })))

  // the trail through the camps, laid on the ground
  const guida = new CatmullRomCurve3(CAMPI.map(([x, z]) => new Vector3(x, 0, z)), false, 'catmullrom', 0.35)
  const suTerra = (t: number, su: number) => {
    const p = guida.getPoint(t)
    p.y = quota(p.x, p.z) + su
    return p
  }
  const sentiero = new CatmullRomCurve3(Array.from({ length: 121 }, (_, i) => suTerra(i / 120, 0.07)))
  const tubo = new TubeGeometry(sentiero, CAMPIONI, 0.038, 5, false)
  const tuboSpento = new TubeGeometry(sentiero, CAMPIONI, 0.018, 4, false)
  mondo.add(new Mesh(tuboSpento, new MeshBasicMaterial({ color: spento, transparent: true, opacity: 0.55 })))
  const acceso = new Mesh(tubo, new MeshBasicMaterial({ color: brace.clone().lerp(fiamma, 0.55) }))
  mondo.add(acceso)
  // where each camp falls along the trail: getPoint spreads the points evenly, so stage i is at i / 6
  const puntoA = (posizione: number) => sentiero.getPoint(Math.min(1, Math.max(0, posizione / (CAMPI.length - 1))))

  const luceAlone = alone()
  const alonePer = (c: Color, scala: number, opacita: number) => {
    const s = new Sprite(
      new SpriteMaterial({ map: luceAlone, color: c, transparent: true, opacity: opacita, blending: AdditiveBlending, depthWrite: false }),
    )
    s.scale.setScalar(scala)
    return s
  }

  // the sun low behind the mountain: only its light
  const alba = alonePer(brace, 15, 0.42)
  alba.position.set(2.2, 2.2, -6)
  mondo.add(alba)

  const gemma = new IcosahedronGeometry(0.15, 0)
  const campi = CAMPI.slice(0, -1).map((_, i) => {
    const g = new Group()
    g.position.copy(puntoA(i)).add(new Vector3(0, 0.12, 0))
    const materiale = new MeshLambertMaterial({ color: spento, flatShading: true })
    const corpo = new Mesh(gemma, materiale)
    const luce = alonePer(fiamma, 0.9, 0)
    g.add(corpo, luce)
    mondo.add(g)
    return { corpo, materiale, luce }
  })

  // the rocket on the summit
  const razzo = new Group()
  const bianco = new MeshLambertMaterial({ color: colore('--montagna-cima', '#f3e6da'), flatShading: true })
  const rosso = new MeshLambertMaterial({ color: brace, flatShading: true })
  const pezzi: [CylinderGeometry | ConeGeometry, MeshLambertMaterial, number, number, number, number][] = [
    [new CylinderGeometry(0.11, 0.13, 0.46, 8), bianco, 0, 0.34, 0, 0],
    [new ConeGeometry(0.11, 0.24, 8), rosso, 0, 0.69, 0, 0],
    [new ConeGeometry(0.09, 0.26, 4), rosso, -0.15, 0.2, 0, 0.32],
    [new ConeGeometry(0.09, 0.26, 4), rosso, 0.15, 0.2, 0, -0.32],
  ]
  for (const [g, m, x, y, z, r] of pezzi) {
    const pezzo = new Mesh(g, m)
    pezzo.position.set(x, y, z)
    pezzo.rotation.z = r
    razzo.add(pezzo)
  }
  const vetta = puntoA(CAMPI.length - 1)
  razzo.position.copy(vetta)
  razzo.scale.setScalar(1.15)
  mondo.add(razzo)
  const faro = alonePer(oro, 2.6, 0.18)
  faro.position.copy(vetta).add(new Vector3(0, 0.45, 0))
  mondo.add(faro)

  // the client: a flame that lights the rock around it
  const cliente = new Group()
  const cuore = new Mesh(new IcosahedronGeometry(0.15, 1), new MeshBasicMaterial({ color: nucleo }))
  const vampa = alonePer(fiamma, 1.7, 0.95)
  const chiarore = new PointLight(fiamma, 9, 4.2, 1.7)
  chiarore.position.set(0, 0.35, 0.3)
  cliente.add(cuore, vampa, chiarore)
  mondo.add(cliente)

  const quante = piccolo ? 70 : 110
  const semi = new Float32Array(quante * 4)
  for (let i = 0; i < quante; i++) {
    semi[i * 4] = Math.random() * 2 - 1
    semi[i * 4 + 1] = Math.random() * 2 - 1
    semi[i * 4 + 2] = Math.random()
    semi[i * 4 + 3] = Math.random()
  }
  const geoBraci = new BufferGeometry()
  geoBraci.setAttribute('position', new BufferAttribute(new Float32Array(quante * 3), 3))
  geoBraci.setAttribute('aSeme', new BufferAttribute(semi, 4))
  const matBraci = new ShaderMaterial({
    vertexShader: BRACI_VERTEX,
    fragmentShader: BRACI_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTempo: { value: 0 }, uScala: { value: 1 }, uColore: { value: fiamma } },
  })
  const braci = new Points(geoBraci, matBraci)
  braci.frustumCulled = false
  mondo.add(braci)

  let stato = opzioni.iniziale
  // the climb starts from the foot at the first drawing, then from where the client was
  let mostrata = opzioni.fermo ? stato.posizione : 0
  let giro = 0
  let velocita = 0
  let trascina: { id: number; x: number } | null = null
  const indici = tubo.index?.count ?? 0
  const perAnello = indici / CAMPIONI
  const spento2 = spento.clone().multiplyScalar(0.75)

  function applica(tempo: number) {
    const ultima = CAMPI.length - 1
    // whole rings only: a light trail that ends with a clean cut
    tubo.setDrawRange(0, Math.round((Math.min(mostrata, ultima) / ultima) * CAMPIONI) * perAnello)
    const p = puntoA(mostrata)
    const respiro = opzioni.fermo ? 0 : Math.sin(tempo * 2.6)
    cliente.visible = !stato.lanciato
    cliente.position.set(p.x, p.y + 0.24 + respiro * 0.035, p.z)
    vampa.scale.setScalar(1.7 + respiro * 0.18)
    // near the summit the pale rock is bright enough by itself
    chiarore.intensity = (9 + respiro * 1.6) * (1 - 0.72 * Math.min(1, mostrata / ultima))
    campi.forEach((c, i) => {
      const fatto = i < mostrata - 0.02 || stato.lanciato
      c.materiale.color.copy(fatto ? fiamma : spento2)
      c.materiale.emissive.copy(fatto ? brace : spento2).multiplyScalar(fatto ? 0.75 : 0.12)
      c.luce.material.opacity = fatto ? 0.6 : 0
      c.corpo.rotation.y = opzioni.fermo ? 0.4 : tempo * 0.5 + i
      // the flame stands on the current camp: its stone would poke through
      c.corpo.visible = stato.lanciato || Math.abs(i - mostrata) > 0.12
    })
    faro.material.opacity = stato.lanciato ? 0.95 : 0.16 + 0.05 * (1 + respiro) + (mostrata / ultima) * 0.25
    razzo.position.y = vetta.y - 0.17 + (opzioni.fermo ? 0 : Math.max(0, respiro) * 0.03)
    // the camera follows the climb: closer to the summit and a little around it
    const f = Math.min(1, mostrata / ultima)
    const oscilla = opzioni.fermo ? 0 : Math.sin(tempo * 0.22) * 0.07
    mondo.rotation.y = -0.2 + p.x * -0.045 + oscilla + giro
    camera.position.set(0, 3.9 + f * 1.1, 15.4 - f * 1.7)
    camera.lookAt(0, 2.05 + f * 0.75, 0)
    matBraci.uniforms.uTempo!.value = tempo
  }

  function misura() {
    const w = canvas.clientWidth || 360
    const h = canvas.clientHeight || 360
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // the words sit on the left, above: the mountain goes right and down
    const largo = w / h > 1.35
    camera.fov = largo ? 30 : 36.5
    camera.setViewOffset(w, h, largo ? -w * 0.2 : -w * 0.17, largo ? h * 0.05 : h * 0.012, w, h)
    camera.updateProjectionMatrix()
    matBraci.uniforms.uScala!.value = renderer.getPixelRatio()
  }

  let frame = 0
  let attivo = false
  let inVista = true
  let compilata = false
  let finita = false
  let prima = true
  let ultimo = 0
  let tempo = 0
  function disegna(ora: number) {
    frame = requestAnimationFrame(disegna)
    const dt = Math.min(0.1, (ora - ultimo) / 1000)
    const mossa = Math.abs(stato.posizione - mostrata) > 0.002 || trascina !== null || Math.abs(velocita) > 0.0005
    // at rest 30 frames a second are enough; at full speed only while something moves
    if (!mossa && dt < 0.03) return
    ultimo = ora
    tempo += dt
    const manca = stato.posizione - mostrata
    mostrata = Math.abs(manca) < 0.002 ? stato.posizione : mostrata + manca * (1 - Math.exp(-dt * 2.1))
    if (!trascina) {
      giro += velocita
      velocita *= Math.exp(-dt * 4)
      giro *= Math.exp(-dt * 0.55)
    }
    applica(tempo)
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
    applica(0)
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

  // a finger turns the mountain; the page still scrolls up and down (touch-action: pan-y on the canvas)
  const giu = (e: PointerEvent) => {
    if (opzioni.fermo) return
    trascina = { id: e.pointerId, x: e.clientX }
    velocita = 0
    canvas.setPointerCapture(e.pointerId)
  }
  const muovi = (e: PointerEvent) => {
    if (!trascina || trascina.id !== e.pointerId) return
    const dx = (e.clientX - trascina.x) * 0.006
    trascina.x = e.clientX
    giro = Math.max(-1.5, Math.min(1.5, giro + dx))
    velocita = dx * 0.6
  }
  const su = () => {
    trascina = null
  }
  const perso = (e: Event) => {
    // the phone took the GPU back: the still drawing underneath stays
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
    aggiorna(s) {
      stato = s
      if (opzioni.fermo) {
        mostrata = s.posizione
        unFotogramma()
      }
    },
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
        } else if (o instanceof Sprite) o.material.dispose()
      })
      luceAlone.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
