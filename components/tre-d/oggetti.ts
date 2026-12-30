import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import type { NomeOggetto } from '@/components/tre-d/nomi'

/*
 * The 3D objects of the app (1.102.0): modelled in code, so nothing is downloaded, each a few
 * thousand triangles, in the four materials of the brand (gold, bordeaux lacquer, ivory, graphite)
 * plus the ember. Each fits a sphere of radius about 1.15 around the origin.
 */

/** A colour token of globals.css, with a fallback for a browser that does not parse it. */
export function colore(nome: string, riserva: string): Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
  try {
    return new Color(v || riserva)
  } catch {
    return new Color(riserva)
  }
}

type Materiali = Record<'oro' | 'bordeaux' | 'avorio' | 'grafite' | 'brace' | 'nucleo', MeshStandardMaterial>

function materiali(): Materiali {
  const m = (c: Color, roughness: number, metalness: number, extra: object = {}) =>
    new MeshStandardMaterial({ color: c, roughness, metalness, ...extra })
  const brace = colore('--brand-fire-ember', '#f0521d')
  const nucleo = colore('--brand-fire-core', '#ffe2a3')
  return {
    oro: m(colore('--medaglia-oro-scuro', '#b8860b').lerp(colore('--medaglia-oro-chiaro', '#f6dc84'), 0.6), 0.28, 0.82),
    bordeaux: m(colore('--oggetto-lacca', '#a3263a'), 0.34, 0.18),
    avorio: m(colore('--montagna-cima', '#f3e6da').multiplyScalar(0.72), 0.58, 0),
    grafite: m(colore('--oggetto-grafite', '#2c2a31'), 0.38, 0.55),
    brace: m(brace, 0.42, 0, { emissive: brace, emissiveIntensity: 0.55 }),
    nucleo: m(nucleo, 0.4, 0, { emissive: nucleo, emissiveIntensity: 0.9 }),
  }
}

type Posa = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }

function pezzo(g: Group, geo: BufferGeometry, mat: Material, p: Posa = {}): Mesh {
  const m = new Mesh(geo, mat)
  m.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0)
  m.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)
  if (p.s) m.scale.setScalar(p.s)
  g.add(m)
  return m
}

const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2))
const cilindro = (r: number, h: number, lati = 48, r2 = r) => new CylinderGeometry(r2, r, h, lati)
const tornio = (punti: readonly (readonly [number, number])[], lati = 56) => new LatheGeometry(punti.map(([x, y]) => new Vector2(x, y)), lati)
/** The same outline, rounded: a few points become a smooth curve. */
const morbido = (punti: readonly (readonly [number, number])[], quanti = 40): [number, number][] =>
  new CatmullRomCurve3(punti.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal')
    .getPoints(quanti)
    .map((p) => [Math.max(0, p.x), p.y])
const estrudi = (s: Shape, depth: number, bevel = 0.04) => {
  const geo = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 24 })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** A drawing on a face: a screen, a page. The canvas is in pixels, 256 wide. */
function disegno(w: number, h: number, dipingi: (g: CanvasRenderingContext2D, W: number, H: number) => void, luce = 0): MeshStandardMaterial {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = Math.round((256 * h) / w)
  dipingi(c.getContext('2d')!, c.width, c.height)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return new MeshStandardMaterial({
    map: t,
    roughness: 0.5,
    metalness: 0,
    ...(luce > 0 ? { emissive: new Color(1, 1, 1), emissiveMap: t, emissiveIntensity: luce } : {}),
  })
}

const css = (c: Color) => `#${c.getHexString()}`

function rettangoloTondo(w: number, h: number, r: number): Shape {
  const s = new Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

type Costruttore = (g: Group, m: Materiali) => void

const COSTRUTTORI: Record<NomeOggetto, Costruttore> = {
  manubrio(g, m) {
    const asse = { rz: Math.PI / 2 }
    pezzo(g, cilindro(0.13, 1.1), m.oro, asse)
    for (const s of [-1, 1]) {
      pezzo(g, cilindro(0.22, 0.1), m.oro, { ...asse, x: s * 0.42 })
      pezzo(g, cilindro(0.62, 0.3, 8), m.bordeaux, { ...asse, x: s * 0.64 })
      pezzo(g, cilindro(0.46, 0.24, 8), m.grafite, { ...asse, x: s * 0.92 })
      pezzo(g, cilindro(0.14, 0.12), m.oro, { ...asse, x: s * 1.08 })
    }
    g.rotation.set(0.3, -0.5, 0.34)
  },
  libro(g, m) {
    const s = new Group()
    pezzo(s, box(1.42, 1.86, 0.1, 0.05), m.bordeaux, { z: 0.24 })
    pezzo(s, box(1.42, 1.86, 0.1, 0.05), m.bordeaux, { z: -0.24 })
    pezzo(s, box(0.14, 1.86, 0.56, 0.07), m.bordeaux, { x: -0.68 })
    pezzo(s, box(1.3, 1.72, 0.4, 0.03), m.avorio, { x: 0.02 })
    pezzo(s, box(1.02, 0.09, 0.03, 0.014), m.oro, { x: 0.06, y: 0.52, z: 0.3 })
    pezzo(s, box(0.7, 0.07, 0.03, 0.014), m.oro, { x: 0.06, y: 0.33, z: 0.3 })
    pezzo(s, new TorusGeometry(0.26, 0.035, 12, 40), m.oro, { x: 0.06, y: -0.3, z: 0.3 })
    pezzo(s, new BoxGeometry(0.16, 0.5, 0.03), m.oro, { x: 0.36, y: -1.02, z: 0.02 })
    g.add(s)
    g.rotation.set(0.12, -0.55, 0.08)
  },
  mappa(g, m) {
    const geo = new PlaneGeometry(2.1, 1.4, 4, 1)
    const p = geo.attributes.position!
    for (let i = 0; i < p.count; i++) p.setZ(i, i % 5 % 2 === 0 ? 0.14 : -0.14)
    const piana = geo.toNonIndexed()
    piana.computeVertexNormals()
    const carta = disegno(2.1, 1.4, (c, W, H) => {
      c.fillStyle = css(m.avorio.color)
      c.fillRect(0, 0, W, H)
      c.fillStyle = 'rgba(163,38,58,0.16)'
      c.beginPath()
      c.ellipse(W * 0.2, H * 0.3, 52, 34, 0.5, 0, 7)
      c.ellipse(W * 0.8, H * 0.78, 60, 34, -0.4, 0, 7)
      c.fill()
      c.strokeStyle = css(m.bordeaux.color)
      c.lineWidth = 7
      c.lineCap = 'round'
      c.setLineDash([12, 13])
      c.beginPath()
      c.moveTo(W * 0.12, H * 0.82)
      c.bezierCurveTo(W * 0.4, H * 0.95, W * 0.3, H * 0.4, W * 0.55, H * 0.55)
      c.bezierCurveTo(W * 0.72, H * 0.66, W * 0.66, H * 0.4, W * 0.74, H * 0.36)
      c.stroke()
    })
    carta.side = DoubleSide
    pezzo(g, piana, carta)
    const spillo = new Group()
    pezzo(spillo, new SphereGeometry(0.27, 40, 28), m.bordeaux, { y: 0.62 })
    pezzo(spillo, new ConeGeometry(0.235, 0.62, 40, 1, true), m.bordeaux, { y: 0.2, rx: Math.PI })
    pezzo(spillo, new SphereGeometry(0.115, 24, 18), m.oro, { y: 0.64, z: 0.2 })
    spillo.position.set(0.5, 0.16, 0.2)
    spillo.scale.setScalar(1.15)
    g.add(spillo)
    g.rotation.set(-0.42, -0.34, 0.06)
  },
  carrello(g, m) {
    const fianco = new Shape()
    fianco.moveTo(-0.78, 0.42)
    fianco.lineTo(0.86, 0.42)
    fianco.lineTo(0.62, -0.34)
    fianco.lineTo(-0.56, -0.34)
    fianco.closePath()
    for (const [x, y, w, h] of [[-0.42, 0.08, 0.2, 0.42], [-0.08, 0.08, 0.2, 0.42], [0.26, 0.08, 0.2, 0.42]] as const) {
      const buco = new Path()
      buco.moveTo(x - w / 2, y - h / 2)
      buco.lineTo(x + w / 2, y - h / 2)
      buco.lineTo(x + w / 2 + 0.02, y + h / 2)
      buco.lineTo(x - w / 2 - 0.02, y + h / 2)
      buco.closePath()
      fianco.holes.push(buco)
    }
    for (const z of [-0.42, 0.42]) pezzo(g, estrudi(fianco, 0.05, 0.03), m.bordeaux, { z })
    pezzo(g, box(1.16, 0.08, 0.84, 0.03), m.bordeaux, { x: 0.03, y: -0.32 })
    pezzo(g, box(0.08, 0.8, 0.84, 0.03), m.bordeaux, { x: 0.76, y: 0.04, rz: -0.3 })
    pezzo(g, box(0.08, 0.8, 0.84, 0.03), m.bordeaux, { x: -0.69, y: 0.04, rz: 0.28 })
    // what is inside: a ball and a box
    pezzo(g, new SphereGeometry(0.3, 32, 24), m.oro, { x: 0.32, y: 0.42 })
    pezzo(g, box(0.46, 0.5, 0.5, 0.05), m.avorio, { x: -0.22, y: 0.4, ry: 0.3 })
    for (const z of [-0.4, 0.4]) {
      const tubo = new CatmullRomCurve3([new Vector3(-0.78, 0.42, z), new Vector3(-1.0, 0.62, z), new Vector3(-1.2, 0.66, z)])
      pezzo(g, new TubeGeometry(tubo, 16, 0.045, 12), m.oro)
      const telaio = new CatmullRomCurve3([new Vector3(-0.56, -0.34, z), new Vector3(-0.62, -0.6, z), new Vector3(0, -0.64, z), new Vector3(0.62, -0.62, z)])
      pezzo(g, new TubeGeometry(telaio, 24, 0.04, 12), m.oro)
      for (const x of [-0.46, 0.5]) {
        pezzo(g, cilindro(0.17, 0.12), m.grafite, { x, y: -0.8, z, rx: Math.PI / 2 })
        pezzo(g, cilindro(0.07, 0.14), m.oro, { x, y: -0.8, z, rx: Math.PI / 2 })
      }
    }
    pezzo(g, cilindro(0.06, 0.86, 24), m.grafite, { x: -1.2, y: 0.66, rx: Math.PI / 2 })
    g.rotation.set(0.24, -0.5, 0)
    g.scale.setScalar(0.95)
  },
  forchetta(g, m) {
    const piatto = tornio([[0, -0.06], [0.42, -0.06], [0.52, -0.02], [0.82, 0.1], [0.84, 0.13], [0.8, 0.15], [0.52, 0.045], [0.42, 0.01], [0, 0.01]])
    pezzo(g, piatto, m.bordeaux, { rx: Math.PI / 2 })
    pezzo(g, new TorusGeometry(0.82, 0.028, 12, 64), m.oro, { z: 0.13 })
    pezzo(g, cilindro(0.44, 0.04, 56), m.avorio, { z: 0.02, rx: Math.PI / 2 })
    pezzo(g, new TorusGeometry(0.44, 0.022, 10, 56), m.oro, { z: 0.04 })
    const f = new Shape()
    f.moveTo(-0.05, -1.05)
    f.quadraticCurveTo(0, -1.13, 0.05, -1.05)
    f.lineTo(0.045, -0.05)
    f.quadraticCurveTo(0.18, 0.05, 0.18, 0.3)
    f.lineTo(0.18, 0.86)
    f.lineTo(0.11, 0.86)
    f.lineTo(0.1, 0.34)
    f.lineTo(0.04, 0.34)
    f.lineTo(0.035, 0.86)
    f.lineTo(-0.035, 0.86)
    f.lineTo(-0.04, 0.34)
    f.lineTo(-0.1, 0.34)
    f.lineTo(-0.11, 0.86)
    f.lineTo(-0.18, 0.86)
    f.lineTo(-0.18, 0.3)
    f.quadraticCurveTo(-0.18, 0.05, -0.045, -0.05)
    pezzo(g, estrudi(f, 0.04, 0.018), m.oro, { x: -1.08, z: 0.1 })
    const c = new Shape()
    c.moveTo(-0.06, -1.05)
    c.quadraticCurveTo(0, -1.13, 0.06, -1.05)
    c.lineTo(0.06, -0.05)
    c.lineTo(0.15, 0.02)
    c.quadraticCurveTo(0.2, 0.6, -0.06, 0.92)
    c.closePath()
    pezzo(g, estrudi(c, 0.04, 0.018), m.oro, { x: 1.08, z: 0.1 })
    g.rotation.set(-0.36, -0.34, 0.06)
    g.scale.setScalar(0.9)
  },
  telefono(g, m) {
    pezzo(g, box(1.12, 2.1, 0.2, 0.1), m.oro)
    pezzo(g, box(1.06, 2.04, 0.215, 0.1), m.grafite)
    const schermo = disegno(0.94, 1.9, (c, W, H) => {
      const s = c.createLinearGradient(0, 0, W * 0.4, H)
      s.addColorStop(0, '#5a1622')
      s.addColorStop(1, '#17131a')
      c.fillStyle = s
      c.fillRect(0, 0, W, H)
      c.strokeStyle = 'rgba(255,255,255,0.16)'
      c.lineWidth = 22
      c.beginPath()
      c.arc(W / 2, H * 0.3, 66, 0, 7)
      c.stroke()
      c.strokeStyle = css(m.brace.color)
      c.lineCap = 'round'
      c.beginPath()
      c.arc(W / 2, H * 0.3, 66, -1.57, 2.9)
      c.stroke()
      c.strokeStyle = '#ffffff'
      c.lineWidth = 13
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(W / 2 - 24, H * 0.3 + 2)
      c.lineTo(W / 2 - 6, H * 0.3 + 20)
      c.lineTo(W / 2 + 28, H * 0.3 - 20)
      c.stroke()
      for (let i = 0; i < 4; i++) {
        c.fillStyle = 'rgba(255,255,255,0.1)'
        c.beginPath()
        c.roundRect(26, H * 0.54 + i * 52, W - 52, 38, 12)
        c.fill()
        c.fillStyle = i < 2 ? css(m.oro.color) : 'rgba(255,255,255,0.3)'
        c.beginPath()
        c.arc(48, H * 0.54 + i * 52 + 19, 8, 0, 7)
        c.fill()
      }
    }, 0.42)
    pezzo(g, new PlaneGeometry(0.94, 1.9), schermo, { z: 0.111 })
    pezzo(g, box(0.26, 0.06, 0.02, 0.01), m.grafite, { y: 0.86, z: 0.115 })
    g.rotation.set(-0.1, -0.5, 0.14)
  },
  video(g, m) {
    const faccia = disegno(1.8, 1.16, (c, W, H) => {
      c.fillStyle = css(m.grafite.color)
      c.fillRect(0, 0, W, H)
      c.fillStyle = css(m.oro.color)
      c.beginPath()
      c.moveTo(W / 2 - 24, H / 2 - 36)
      c.quadraticCurveTo(W / 2 - 24, H / 2 - 44, W / 2 - 15, H / 2 - 39)
      c.lineTo(W / 2 + 40, H / 2 - 5)
      c.quadraticCurveTo(W / 2 + 46, H / 2, W / 2 + 40, H / 2 + 5)
      c.lineTo(W / 2 - 15, H / 2 + 39)
      c.quadraticCurveTo(W / 2 - 24, H / 2 + 44, W / 2 - 24, H / 2 + 36)
      c.fill()
    })
    pezzo(g, box(1.96, 1.3, 0.3, 0.09), m.grafite, { y: -0.3 })
    pezzo(g, new PlaneGeometry(1.76, 1.12), faccia, { y: -0.3, z: 0.153 })
    const asta = (su: Group) => {
      pezzo(su, box(1.96, 0.3, 0.3, 0.05), m.bordeaux, { x: 0.98 })
      for (let i = 0; i < 4; i++) {
        const s = new Shape()
        const x = 0.16 + i * 0.48
        s.moveTo(x, -0.13)
        s.lineTo(x + 0.2, -0.13)
        s.lineTo(x + 0.34, 0.13)
        s.lineTo(x + 0.14, 0.13)
        pezzo(su, estrudi(s, 0.31, 0), m.avorio)
      }
    }
    const ferma = new Group()
    asta(ferma)
    ferma.position.set(-0.98, 0.5, 0)
    g.add(ferma)
    const aperta = new Group()
    asta(aperta)
    aperta.position.set(-0.98, 0.82, 0)
    aperta.rotation.z = 0.34
    g.add(aperta)
    pezzo(g, cilindro(0.1, 0.36), m.oro, { x: -0.86, y: 0.64, rx: Math.PI / 2 })
    g.rotation.set(0.1, -0.44, 0)
    g.position.y = -0.16
    g.scale.setScalar(0.84)
  },
  fotocamera(g, m) {
    pezzo(g, box(2.05, 1.26, 0.62, 0.2), m.bordeaux, { y: -0.08 })
    pezzo(g, box(2.07, 0.24, 0.64, 0.11), m.grafite, { y: 0.24 })
    pezzo(g, box(0.72, 0.3, 0.46, 0.1), m.bordeaux, { y: 0.62 })
    pezzo(g, box(0.4, 0.15, 0.04, 0.02), m.avorio, { y: 0.63, z: 0.23 })
    pezzo(g, cilindro(0.14, 0.12), m.oro, { x: 0.68, y: 0.6 })
    const asse = { rx: Math.PI / 2, y: -0.12 }
    pezzo(g, cilindro(0.56, 0.24, 64), m.oro, { ...asse, z: 0.36 })
    pezzo(g, cilindro(0.5, 0.42, 64), m.grafite, { ...asse, z: 0.42 })
    pezzo(g, new TorusGeometry(0.43, 0.045, 14, 64), m.oro, { y: -0.12, z: 0.64 })
    const vetro = new MeshStandardMaterial({ color: colore('--montagna-cielo', '#8a7391'), roughness: 0.06, metalness: 0.9 })
    const lente = pezzo(g, new SphereGeometry(0.42, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), vetro, { ...asse, z: 0.58 })
    lente.scale.set(1, 0.4, 1)
    pezzo(g, new SphereGeometry(0.075, 20, 16), m.brace, { x: -0.78, y: 0.27, z: 0.31 })
    g.rotation.set(0.12, -0.5, 0.05)
  },
  cervello(g, m) {
    const pieghe = (lato: number) => {
      const geo = new IcosahedronGeometry(0.86, 24)
      const p = geo.attributes.position!
      const v = new Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
        const onda = Math.sin(v.x * 9 + Math.sin(v.y * 7) * 1.4) * Math.sin(v.z * 8 + Math.cos(v.y * 6 + v.x * 3) * 1.6)
        v.multiplyScalar(1 + 0.055 * Math.sign(onda) * Math.sqrt(Math.abs(onda)))
        v.set(v.x * 0.62 + lato * 0.4, v.y * 0.84, v.z * 1.12)
        if (v.x * lato < 0.035) v.x = 0.035 * lato
        p.setXYZ(i, v.x, v.y, v.z)
      }
      geo.computeVertexNormals()
      return geo
    }
    const rosa = m.bordeaux.clone()
    rosa.color.lerp(m.avorio.color, 0.3)
    rosa.roughness = 0.42
    for (const s of [-1, 1]) pezzo(g, pieghe(s), rosa)
    pezzo(g, new CapsuleGeometry(0.15, 0.3, 8, 24), m.oro, { y: -0.78, z: -0.26, rx: 0.4 })
    g.rotation.set(0.3, -0.75, 0)
  },
  fiamma(g, m) {
    const lingua = (alta: number, larga: number, piega: number) => {
      const punti: [number, number][] = []
      for (let i = 0; i <= 44; i++) {
        const t = i / 44
        punti.push([Math.max(0.0001, larga * Math.sin(Math.PI * Math.pow(t, 0.62)) ** 0.92 * (1 - t * 0.22)), t * alta])
      }
      const geo = tornio(punti, 48)
      const p = geo.attributes.position!
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / alta
        const x = p.getX(i)
        const z = p.getZ(i)
        const a = y * y * 1.5
        p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a) + Math.sin(y * 3.4) * piega * y, p.getY(i), x * Math.sin(a) + z * Math.cos(a))
      }
      geo.computeVertexNormals()
      return geo
    }
    const fuori = m.brace.clone()
    fuori.emissiveIntensity = 0.4
    pezzo(g, lingua(2.25, 0.8, 0.3), fuori, { y: -1.12 })
    pezzo(g, lingua(1.25, 0.4, -0.22), fuori, { x: 0.6, y: -1, z: -0.1, rz: -0.3 })
    pezzo(g, lingua(1.05, 0.36, 0.2), fuori, { x: -0.62, y: -1, z: 0.05, rz: 0.32 })
    pezzo(g, lingua(1.25, 0.36, 0.14), m.nucleo, { y: -1.05, z: 0.5 })
    g.scale.setScalar(0.96)
  },
  stella(g, m) {
    const s = new Shape()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.98 : 0.47
      const a = Math.PI / 2 + (i * Math.PI) / 5
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    s.closePath()
    pezzo(g, estrudi(s, 0.22, 0.14), m.oro)
    g.rotation.set(0.05, -0.5, 0.1)
  },
  chiave(g, m) {
    const s = new Group()
    pezzo(s, new TorusGeometry(0.42, 0.13, 20, 56), m.oro, { y: 0.66 })
    pezzo(s, new SphereGeometry(0.2, 32, 24), m.bordeaux, { y: 0.66 })
    pezzo(s, cilindro(0.11, 1.42), m.oro, { y: -0.4 })
    pezzo(s, new TorusGeometry(0.15, 0.06, 14, 36), m.oro, { y: 0.14, rx: Math.PI / 2 })
    pezzo(s, box(0.4, 0.17, 0.14, 0.03), m.oro, { x: 0.24, y: -0.98 })
    pezzo(s, box(0.3, 0.17, 0.14, 0.03), m.oro, { x: 0.2, y: -0.66 })
    s.rotation.z = -0.62
    g.add(s)
    g.rotation.set(0, -0.45, 0)
  },
  calendario(g, m) {
    pezzo(g, box(1.84, 1.76, 0.26, 0.13), m.avorio, { y: -0.06 })
    pezzo(g, box(1.88, 0.52, 0.3, 0.13), m.bordeaux, { y: 0.62 })
    pezzo(g, box(1.88, 0.2, 0.3, 0.02), m.bordeaux, { y: 0.46 })
    for (const x of [-0.5, 0.5]) pezzo(g, new CapsuleGeometry(0.075, 0.26, 8, 20), m.oro, { x, y: 0.92 })
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        const scelto = r === 1 && c === 2
        pezzo(g, box(0.26, 0.24, scelto ? 0.12 : 0.05, 0.02), scelto ? m.oro : r === 0 && c === 0 ? m.bordeaux : m.grafite, {
          x: -0.6 + c * 0.4, y: 0.13 - r * 0.37, z: scelto ? 0.17 : 0.13,
        })
      }
    g.rotation.set(0.06, -0.5, 0.06)
  },
  regole(g, m) {
    const foglio = disegno(1.4, 1.7, (c, W, H) => {
      c.fillStyle = css(m.avorio.color)
      c.fillRect(0, 0, W, H)
      for (let i = 0; i < 4; i++) {
        const y = 60 + i * 62
        c.fillStyle = css(m.bordeaux.color)
        c.beginPath()
        c.arc(44, y, 15, 0, 7)
        c.fill()
        c.strokeStyle = '#ffffff'
        c.lineWidth = 5
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(37, y)
        c.lineTo(42, y + 6)
        c.lineTo(51, y - 6)
        c.stroke()
        c.fillStyle = 'rgba(44,42,49,0.55)'
        c.beginPath()
        c.roundRect(76, y - 6, i % 2 ? 112 : 146, 12, 6)
        c.fill()
      }
    })
    pezzo(g, new BoxGeometry(1.4, 1.7, 0.05), foglio)
    for (const y of [0.92, -0.92]) {
      pezzo(g, cilindro(0.17, 1.46), m.avorio, { y, z: y > 0 ? 0.06 : 0.1, rz: Math.PI / 2 })
      for (const x of [-0.8, 0.8]) {
        pezzo(g, cilindro(0.1, 0.16), m.oro, { x, y, z: y > 0 ? 0.06 : 0.1, rz: Math.PI / 2 })
        pezzo(g, new SphereGeometry(0.13, 24, 18), m.oro, { x: x * 1.1, y, z: y > 0 ? 0.06 : 0.1 })
      }
    }
    g.rotation.set(-0.05, -0.48, 0.1)
    g.scale.setScalar(0.96)
  },
  coppa(g, m) {
    pezzo(g, tornio(morbido([[0, -0.28], [0.12, -0.26], [0.34, -0.1], [0.58, 0.3], [0.66, 0.78], [0.72, 0.82], [0.7, 0.87], [0.62, 0.85], [0.52, 0.34], [0.28, 0], [0, -0.08]], 60)), m.oro, { y: 0.12 })
    pezzo(g, tornio([[0, 0], [0.1, 0], [0.08, 0.2], [0.13, 0.3], [0.13, 0.36], [0, 0.36]]), m.oro, { y: -0.52 })
    pezzo(g, tornio([[0, 0], [0.34, 0], [0.34, 0.05], [0.12, 0.14], [0, 0.14]]), m.oro, { y: -0.62 })
    pezzo(g, box(0.92, 0.42, 0.92, 0.06), m.bordeaux, { y: -0.84 })
    pezzo(g, box(0.44, 0.17, 0.03, 0.014), m.oro, { y: -0.84, z: 0.465 })
    for (const s of [-1, 1]) {
      const manico = new CatmullRomCurve3([
        new Vector3(s * 0.62, 0.8, 0), new Vector3(s * 0.98, 0.76, 0), new Vector3(s * 0.96, 0.4, 0), new Vector3(s * 0.66, 0.2, 0), new Vector3(s * 0.42, 0.14, 0),
      ])
      pezzo(g, new TubeGeometry(manico, 40, 0.055, 14), m.oro)
    }
    g.rotation.set(0.16, -0.42, 0)
  },
  chat(g, m) {
    const fumetto = (w: number, h: number, coda: number) => {
      const s = rettangoloTondo(w, h, 0.26)
      const c = new Shape()
      c.moveTo(coda * 0.12, -h / 2 + 0.06)
      c.lineTo(coda * 0.5, -h / 2 + 0.06)
      c.lineTo(coda * 0.5, -h / 2 - 0.28)
      c.closePath()
      return [estrudi(s, 0.22, 0.05), estrudi(c, 0.16, 0.05)] as const
    }
    const [a, ca] = fumetto(1.5, 1, -1)
    const dietro = new Group()
    pezzo(dietro, a, m.bordeaux)
    pezzo(dietro, ca, m.bordeaux)
    for (const x of [-0.36, 0, 0.36]) pezzo(dietro, new SphereGeometry(0.1, 24, 18), m.avorio, { x, z: 0.16 })
    dietro.position.set(-0.26, 0.34, -0.16)
    g.add(dietro)
    const [b, cb] = fumetto(1.24, 0.82, 1)
    const davanti = new Group()
    pezzo(davanti, b, m.avorio)
    pezzo(davanti, cb, m.avorio)
    pezzo(davanti, box(0.74, 0.1, 0.05, 0.02), m.oro, { y: 0.12, z: 0.17 })
    pezzo(davanti, box(0.46, 0.1, 0.05, 0.02), m.grafite, { x: -0.14, y: -0.12, z: 0.17 })
    davanti.position.set(0.44, -0.42, 0.26)
    g.add(davanti)
    g.rotation.set(0.05, -0.42, 0)
    g.scale.setScalar(0.97)
  },
  razzo(g, m) {
    const s = new Group()
    pezzo(s, tornio([[0, -0.62], ...morbido([[0.3, -0.62], [0.42, -0.2], [0.44, 0.14], [0.36, 0.56], [0.3, 0.7]])]), m.avorio)
    pezzo(s, tornio(morbido([[0.3, 0.7], [0.18, 0.98], [0.06, 1.16], [0, 1.2]])), m.bordeaux)
    pezzo(s, new TorusGeometry(0.43, 0.035, 12, 48), m.oro, { y: 0.06, rx: Math.PI / 2 })
    pezzo(s, cilindro(0.17, 0.08), m.grafite, { y: 0.36, z: 0.4, rx: Math.PI / 2 - 0.18 })
    pezzo(s, new TorusGeometry(0.17, 0.045, 12, 40), m.oro, { y: 0.37, z: 0.44, rx: -0.18 })
    const pinna = new Shape()
    pinna.moveTo(0.3, 0)
    pinna.quadraticCurveTo(0.76, -0.12, 0.74, -0.7)
    pinna.lineTo(0.3, -0.42)
    for (let i = 0; i < 3; i++) {
      const p = new Group()
      pezzo(p, estrudi(pinna, 0.06, 0.03), m.bordeaux)
      p.rotation.y = (i * Math.PI * 2) / 3 + Math.PI / 6
      p.position.y = -0.14
      s.add(p)
    }
    pezzo(s, cilindro(0.26, 0.14, 40, 0.2), m.grafite, { y: -0.68 })
    pezzo(s, new ConeGeometry(0.22, 0.62, 32), m.brace, { y: -1.02, rx: Math.PI })
    pezzo(s, new ConeGeometry(0.12, 0.4, 32), m.nucleo, { y: -0.92, z: 0.12, rx: Math.PI })
    s.rotation.z = -0.5
    g.add(s)
    g.rotation.set(0.1, -0.3, 0)
    g.scale.setScalar(0.96)
  },
  monete(g, m) {
    const moneta = (x: number, y: number, z: number, rz = 0, rx = 0) => {
      const c = new Group()
      pezzo(c, cilindro(0.56, 0.15, 64), m.oro)
      for (const s of [-1, 1]) {
        pezzo(c, new TorusGeometry(0.5, 0.035, 10, 56), m.oro, { y: s * 0.075, rx: Math.PI / 2 })
        pezzo(c, cilindro(0.2, 0.03, 40), m.oro, { y: s * 0.085 })
      }
      c.position.set(x, y, z)
      c.rotation.set(rx, 0, rz)
      g.add(c)
    }
    for (let i = 0; i < 4; i++) moneta(-0.46 + (i % 2) * 0.05, -0.84 + i * 0.19, -0.18)
    for (let i = 0; i < 2; i++) moneta(0.62 - i * 0.05, -0.84 + i * 0.19, -0.05)
    moneta(0.42, 0.24, 0.5, 0.35, 1.25)
    g.rotation.set(0.42, -0.35, 0)
    g.position.y = 0.12
  },
  persone(g, m) {
    const una = (x: number, z: number, s: number, corpo: MeshStandardMaterial, testa: MeshStandardMaterial) => {
      const p = new Group()
      pezzo(p, new SphereGeometry(0.34, 40, 28), testa, { y: 0.52 })
      pezzo(p, tornio(morbido([[0, -0.72], [0.56, -0.72], [0.62, -0.62], [0.58, -0.3], [0.4, -0.02], [0.16, 0.1], [0, 0.12]])), corpo)
      p.position.set(x, 0, z)
      p.scale.setScalar(s)
      g.add(p)
    }
    una(-0.72, -0.4, 0.86, m.grafite, m.avorio)
    una(0.72, -0.4, 0.86, m.grafite, m.avorio)
    una(0, 0.2, 1.1, m.bordeaux, m.oro)
    g.rotation.set(0.14, -0.32, 0)
  },
  campana(g, m) {
    const s = new Group()
    pezzo(s, tornio(morbido([[0, 0.78], [0.2, 0.76], [0.4, 0.58], [0.5, 0.2], [0.54, -0.2], [0.66, -0.46], [0.8, -0.6], [0.78, -0.68], [0.6, -0.68], [0, -0.6]], 60)), m.oro)
    pezzo(s, new TorusGeometry(0.14, 0.05, 14, 36), m.oro, { y: 0.9 })
    pezzo(s, new SphereGeometry(0.2, 32, 24), m.bordeaux, { y: -0.74 })
    pezzo(s, new TorusGeometry(0.565, 0.03, 12, 56), m.bordeaux, { y: -0.24, rx: Math.PI / 2 })
    s.rotation.z = 0.26
    g.add(s)
    g.rotation.set(0.1, -0.3, 0)
  },
  cronometro(g, m) {
    const asse = { rx: Math.PI / 2 }
    pezzo(g, cilindro(0.88, 0.34, 72), m.bordeaux, { ...asse, y: -0.14 })
    pezzo(g, new TorusGeometry(0.86, 0.08, 16, 72), m.oro, { y: -0.14, z: 0.15 })
    pezzo(g, cilindro(0.76, 0.02, 64), m.avorio, { ...asse, y: -0.14, z: 0.175 })
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      pezzo(g, box(0.045, i % 3 ? 0.1 : 0.17, 0.03, 0.01), m.grafite, { x: Math.sin(a) * 0.62, y: -0.14 + Math.cos(a) * 0.62, z: 0.19, rz: -a })
    }
    pezzo(g, box(0.07, 0.52, 0.04, 0.02), m.brace, { x: 0.15, y: 0.05, z: 0.22, rz: -0.66 })
    pezzo(g, cilindro(0.08, 0.08), m.oro, { ...asse, y: -0.14, z: 0.22 })
    pezzo(g, cilindro(0.12, 0.18), m.oro, { y: 0.82 })
    pezzo(g, box(0.4, 0.16, 0.26, 0.06), m.oro, { y: 0.97 })
    pezzo(g, box(0.2, 0.14, 0.2, 0.05), m.oro, { x: 0.68, y: 0.58, rz: -0.78 })
    g.rotation.set(0.04, -0.5, 0.08)
  },
  cartella(g, m) {
    const dietro = new Shape()
    dietro.moveTo(-1, -0.72)
    dietro.lineTo(1, -0.72)
    dietro.lineTo(1, 0.56)
    dietro.lineTo(-0.06, 0.56)
    dietro.lineTo(-0.24, 0.78)
    dietro.lineTo(-1, 0.78)
    dietro.closePath()
    pezzo(g, estrudi(dietro, 0.07, 0.05), m.bordeaux, { z: -0.2 })
    pezzo(g, box(1.72, 1.24, 0.05, 0.02), m.avorio, { y: 0.06, z: -0.06, rx: -0.05 })
    pezzo(g, box(1.72, 1.2, 0.05, 0.02), m.avorio, { y: 0, z: 0.03, rx: -0.1 })
    pezzo(g, box(2.06, 1.16, 0.12, 0.06), m.bordeaux, { y: -0.2, z: 0.2, rx: -0.2 })
    pezzo(g, box(0.62, 0.14, 0.04, 0.02), m.oro, { x: -0.5, y: -0.36, z: 0.32, rx: -0.2 })
    g.rotation.set(0.2, -0.46, 0.03)
  },
  appunti(g, m) {
    pezzo(g, box(1.5, 1.96, 0.14, 0.1), m.bordeaux, { y: -0.06 })
    pezzo(g, box(1.26, 1.62, 0.04, 0.02), m.avorio, { y: -0.12, z: 0.08 })
    pezzo(g, box(0.66, 0.24, 0.18, 0.07), m.oro, { y: 0.86, z: 0.06 })
    pezzo(g, new TorusGeometry(0.11, 0.045, 12, 32), m.oro, { y: 1.02, z: 0.06 })
    for (let i = 0; i < 3; i++) {
      const y = 0.36 - i * 0.46
      pezzo(g, box(0.24, 0.24, 0.05, 0.02), i < 2 ? m.oro : m.grafite, { x: -0.4, y, z: 0.12 })
      pezzo(g, box(0.6, 0.09, 0.03, 0.014), m.grafite, { x: 0.16, y, z: 0.11 })
    }
    g.rotation.set(0.04, -0.5, 0.08)
  },
}

/** One object, ready to stand on a stage. */
export function costruisciOggetto(nome: NomeOggetto): Group {
  const fuori = new Group()
  const g = new Group()
  COSTRUTTORI[nome](g, materiali())
  fuori.add(g)
  return fuori
}
