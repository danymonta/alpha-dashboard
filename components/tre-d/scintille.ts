import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three'

import { colore } from '@/components/tre-d/oggetti'

/** A few sparks that rise, moved by the GPU from a seed: one draw call, nothing to compute each frame. */
export function scintille(quante: number, larga: number, alta: number): { punti: Points<BufferGeometry, ShaderMaterial>; muovi: (tempo: number) => void; scala: (s: number) => void } {
  const posizioni = new Float32Array(quante * 3)
  const semi = new Float32Array(quante)
  for (let i = 0; i < quante; i++) {
    posizioni[i * 3] = (((i * 0.618034) % 1) - 0.5) * larga
    posizioni[i * 3 + 1] = -alta / 2
    posizioni[i * 3 + 2] = ((i * 0.381966) % 1) * 2.4 - 1.6
    semi[i] = (i * 0.754877) % 1
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(posizioni, 3))
  geo.setAttribute('aSeme', new BufferAttribute(semi, 1))
  const mat = new ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float aSeme;
      uniform float uTempo;
      uniform float uScala;
      varying float vA;
      void main() {
        float vita = fract(aSeme * 7.13 + uTempo * (0.05 + 0.05 * fract(aSeme * 3.7)));
        vec3 p = position;
        p.y += vita * ${alta.toFixed(2)};
        p.x += sin(uTempo * 0.7 + aSeme * 40.0) * 0.2;
        vA = smoothstep(0.0, 0.12, vita) * (1.0 - smoothstep(0.55, 1.0, vita));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScala * (1.4 + 2.4 * fract(aSeme * 5.1)) * (8.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColore;
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(uColore, a * a * vA * 0.8);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTempo: { value: 0 }, uScala: { value: 2 }, uColore: { value: colore('--brand-fire-flame', '#ff9a2c') } },
  })
  const punti = new Points(geo, mat)
  punti.frustumCulled = false
  return {
    punti,
    muovi: (tempo) => {
      mat.uniforms.uTempo!.value = tempo
    },
    scala: (s) => {
      mat.uniforms.uScala!.value = s
    },
  }
}
