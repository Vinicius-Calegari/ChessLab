// As peças em 3D, feitas por código: um perfil torneado e os detalhes de cada uma.
// Uma casa mede 1; a base de cada peça fica em y = 0.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Tipo } from '../xadrez/regras.ts';

type Perfil = [number, number][]; // [raio, altura]

const BASE: Perfil = [
  [0, 0], [0.34, 0], [0.36, 0.03], [0.36, 0.09], [0.31, 0.12], [0.31, 0.16], [0.27, 0.19],
];

const torno = (perfil: Perfil) =>
  new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 40);

const bola = (raio: number, y: number, x = 0, z = 0) => new THREE.SphereGeometry(raio, 24, 16).translate(x, y, z);

const caixa = (l: number, a: number, p: number, y: number) => new THREE.BoxGeometry(l, a, p).translate(0, y, 0);

/** Gola dupla que quase todas têm no alto do corpo. */
const gola = (y: number, raio: number): Perfil => [
  [raio * 0.62, y - 0.03], [raio, y], [raio, y + 0.035], [raio * 0.7, y + 0.06], [raio * 0.8, y + 0.09], [raio * 0.55, y + 0.11],
];

function cabecaDoCavalo() {
  // O mesmo desenho do cavalo em 2D, agora com espessura. O focinho aponta para -x.
  const p = (x: number, y: number) => [(x - 23) / 30, (34.5 - y) / 30] as const;
  const s = new THREE.Shape();
  s.moveTo(...p(13.5, 34.5));
  s.bezierCurveTo(...p(13.5, 26.5), ...p(19.5, 24), ...p(22, 19.5));
  s.bezierCurveTo(...p(19, 21), ...p(15.5, 20.5), ...p(13.5, 23));
  for (const [x, y] of [[10, 24], [7, 19.5], [14.5, 10.5], [17, 9], [17.5, 5], [22, 8.5]]) s.lineTo(...p(x, y));
  s.bezierCurveTo(...p(31, 9), ...p(36, 17), ...p(33, 34.5));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.035, bevelSegments: 4, curveSegments: 16,
  }).translate(0, 0.19, -0.08);
}

const FABRICA: Record<Tipo, () => THREE.BufferGeometry[]> = {
  peao: () => [
    torno([...BASE, [0.17, 0.26], [0.12, 0.45], ...gola(0.5, 0.22), [0, 0.6]]),
    bola(0.17, 0.74),
  ],
  torre: () => [
    torno([...BASE, [0.24, 0.26], [0.2, 0.66], [0.28, 0.72], [0.3, 0.76], [0.3, 0.88], [0.2, 0.88], [0.2, 0.82], [0, 0.82]]),
    ...Array.from({ length: 6 }, (_, i) =>
      // Cada ameia é um pedaço de anel.
      new THREE.LatheGeometry(
        [[0.2, 0.87], [0.3, 0.87], [0.3, 1.02], [0.2, 1.02], [0.2, 0.87]].map(([r, y]) => new THREE.Vector2(r, y)),
        6,
        (i / 6) * Math.PI * 2,
        Math.PI / 4.6,
      ),
    ),
  ],
  cavalo: () => [torno([...BASE, [0.26, 0.24], [0.24, 0.27], [0, 0.27]]), cabecaDoCavalo()],
  bispo: () => [
    torno([
      ...BASE, [0.17, 0.28], [0.1, 0.66], ...gola(0.72, 0.23),
      [0.11, 0.86], [0.18, 0.96], [0.19, 1.05], [0.15, 1.17], [0.07, 1.27], [0.03, 1.31], [0, 1.31],
    ]),
    bola(0.055, 1.37),
  ],
  dama: () => [
    torno([
      ...BASE, [0.2, 0.3], [0.11, 0.9], ...gola(0.96, 0.25),
      [0.12, 1.12], [0.19, 1.34], [0.27, 1.48], [0.22, 1.47], [0.17, 1.41], [0.1, 1.46], [0, 1.48],
    ]),
    bola(0.075, 1.56),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      return bola(0.045, 1.5, Math.cos(a) * 0.245, Math.sin(a) * 0.245);
    }),
  ],
  rei: () => [
    torno([
      ...BASE, [0.21, 0.3], [0.12, 0.98], ...gola(1.05, 0.27),
      [0.13, 1.22], [0.2, 1.42], [0.23, 1.5], [0.2, 1.54], [0.08, 1.58], [0, 1.58],
    ]),
    caixa(0.075, 0.3, 0.075, 1.72),
    caixa(0.22, 0.075, 0.075, 1.75),
  ],
};

export function geometriaDaPeca(tipo: Tipo): THREE.BufferGeometry {
  const partes = FABRICA[tipo]().map((g) => (g.index ? g.toNonIndexed() : g));
  const unida = mergeGeometries(partes);
  partes.forEach((p) => p.dispose());
  // Quinas vivas continuam vivas; o resto fica liso.
  const pronta = toCreasedNormals(unida, Math.PI / 5);
  if (pronta !== unida) unida.dispose();
  return pronta;
}
