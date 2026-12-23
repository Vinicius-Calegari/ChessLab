// Liga a cena 3D ao React.
import { useLayoutEffect, useRef, useState } from 'react';
import { Cena3D } from '../tres/cena3d.ts';
import type { PropsDaCena } from './Pecas2D.tsx';

export interface Props3D extends Omit<PropsDaCena, 'soltou'> {
  escolhida: number | null;
  destinos: { casa: number; captura: boolean }[];
  emXeque: number | null;
  cinema: boolean;
  aoClicar: (casa: number) => void;
}

/** O Three.js precisa de WebGL 2. */
const temWebGL = () => Boolean(document.createElement('canvas').getContext('webgl2'));

export default function Tabuleiro3D(props: Props3D) {
  const alvo = useRef<HTMLDivElement>(null);
  const cena = useRef<Cena3D | null>(null);
  const clicar = useRef(props.aoClicar);
  const [semWebGL] = useState(() => !temWebGL());

  useLayoutEffect(() => {
    clicar.current = props.aoClicar;
  });

  useLayoutEffect(() => {
    if (!semWebGL) cena.current = new Cena3D(alvo.current!, (casa) => clicar.current(casa));
    return () => {
      cena.current?.destruir();
      cena.current = null;
    };
  }, [semWebGL]);

  useLayoutEffect(() => {
    cena.current?.atualizar(props);
  });

  return (
    <div className="tres" ref={alvo} role="img" aria-label="Tabuleiro em 3D. Para jogar pelo teclado, use o tabuleiro 2D.">
      {semWebGL && <p className="carregando">Este navegador não conseguiu abrir o 3D. Use o tabuleiro 2D.</p>}
    </div>
  );
}
