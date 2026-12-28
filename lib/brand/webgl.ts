/** Whether this browser draws WebGL 2 (1.98.0): asked once per scene, on a canvas that is thrown away. */
export function webglDisponibile(): boolean {
  try {
    const c = document.createElement('canvas')
    const contesto = c.getContext('webgl2')
    contesto?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(contesto)
  } catch {
    return false
  }
}
