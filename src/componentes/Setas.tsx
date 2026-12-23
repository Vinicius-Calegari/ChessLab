// Setas e casas marcadas com o botão direito, para planejar a jogada.
export interface Marcas {
  setas: [number, number][];
  casas: number[];
}

export function Setas({ marcas, invertido }: { marcas: Marcas; invertido: boolean }) {
  const centro = (casa: number): [number, number] => {
    const c = invertido ? 63 - casa : casa;
    return [(c % 8) + 0.5, Math.floor(c / 8) + 0.5];
  };

  return (
    <svg className="marcas" viewBox="0 0 8 8" aria-hidden="true">
      {marcas.casas.map((casa) => {
        const [x, y] = centro(casa);
        return <rect key={casa} className="marcada" x={x - 0.5} y={y - 0.5} width="1" height="1" />;
      })}
      {marcas.setas.map(([de, para]) => {
        const [x1, y1] = centro(de);
        const [x2, y2] = centro(para);
        const [dx, dy] = [x2 - x1, y2 - y1];
        // O salto do cavalo é desenhado em L, pelo lado maior primeiro.
        const emL = Math.abs(dx) + Math.abs(dy) === 3 && dx !== 0 && dy !== 0;
        const [cx, cy] = emL ? (Math.abs(dx) > Math.abs(dy) ? [x2, y1] : [x1, y2]) : [x1, y1];
        const norma = Math.hypot(x2 - cx, y2 - cy);
        const [ux, uy] = [(x2 - cx) / norma, (y2 - cy) / norma];
        const [bx, by] = [x2 - ux * 0.38, y2 - uy * 0.38];
        return (
          <g key={`${de}-${para}`} className="seta">
            <path d={`M${x1} ${y1} ${emL ? `L${cx} ${cy} ` : ''}L${bx} ${by}`} pathLength="1" />
            <polygon points={`${x2},${y2} ${bx - uy * 0.24},${by + ux * 0.24} ${bx + uy * 0.24},${by - ux * 0.24}`} />
          </g>
        );
      })}
    </svg>
  );
}
