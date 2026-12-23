import type { ReactNode } from 'react';
import { corDaPeca, tipoDaPeca } from '../xadrez/regras.ts';
import type { Tipo } from '../xadrez/regras.ts';

// Peças desenhadas em SVG: ficam iguais em qualquer aparelho (o caractere ♟ vira emoji em alguns).
const BASE = <rect x="9.5" y="34.5" width="26" height="6" rx="2" />;

const DESENHO: Record<Tipo, ReactNode> = {
  peao: <path d="M22.5 7a6 6 0 0 1 3.4 11c2 .8 3.400 2 3.400 3.300h-3c.2 5.500 2.700 9.500 6 13.200H12.700c3.300-3.700 5.800-7.700 6-13.200h-3c0-1.300 1.400-2.500 3.400-3.300a6 6 0 0 1 3.400-11z" />,
  torre: <path d="M11 8h5.500v4h3.500V8h5v4h3.500V8H34v10.5l-4 3.500v8.500l3 4H12l3-4V22l-4-3.500z" />,
  cavalo: (
    <>
      <path d="M13.500 34.500c0-8 6-10.500 8.500-15-3 1.500-6.500 1-8.500 3.500l-3.500 1-3-4.500 7.500-9 2.500-1.500.5-4 4.500 3.500C31 9 36 17 35 34.500z" />
      <circle className="detalhe-cheio" cx="18.500" cy="14" r="1.600" />
    </>
  ),
  bispo: (
    <>
      <path d="M22.500 9.500c6 4 9.500 8.500 9.500 13 0 3.500-2.500 5.500-3.500 7.500l2 4.500h-16l2-4.500c-1-2-3.500-4-3.500-7.500 0-4.500 3.500-9 9.500-13z" />
      <circle cx="22.500" cy="7" r="2.600" />
      <path className="detalhe" d="M22.500 16v9M18.500 20h8" />
    </>
  ),
  dama: (
    <>
      <path d="M8 14l7 9 1-12 4.500 11 2-13.500 2 13.500L29 11l1 12 7-9-5 20.500H13z" />
      {[[8, 13], [16, 10], [22.5, 8], [29, 10], [37, 13]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.500" />
      ))}
    </>
  ),
  rei: (
    <>
      <path d="M21 4h3v3.500h3.500v3H24V16h-3v-5.500h-3.500v-3H21z" />
      <path d="M22.500 15c3 0 5 2 5 4.500 3.500-3.500 10.500-1.500 10.500 4.500 0 4-4 6.500-6 10.500H13c-2-4-6-6.500-6-10.500 0-6 7-8 10.500-4.500 0-2.500 2-4.500 5-4.500z" />
    </>
  ),
};

export function Peca({ peca }: { peca: string }) {
  return (
    <svg className={`peca ${corDaPeca(peca)}`} viewBox="0 0 45 45" aria-hidden="true" focusable="false">
      {DESENHO[tipoDaPeca(peca)!]}
      {BASE}
    </svg>
  );
}
