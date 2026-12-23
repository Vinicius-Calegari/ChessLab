/** O Three.js precisa de WebGL 2. */
export function temWebGL() {
  return Boolean(document.createElement('canvas').getContext('webgl2'));
}
