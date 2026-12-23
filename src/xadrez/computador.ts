// Adversário do computador: procura o melhor lance com minimax e poda alfa-beta.
import { aplicarLance, corDaPeca, emXeque, lancesLegais, tipoDaPeca } from './regras.ts';
import type { Lance, Posicao, Tipo } from './regras.ts';

export type Nivel = 'facil' | 'medio' | 'dificil';

export const NIVEIS: Record<Nivel, { nome: string; elo: number; fundo: number; sorte: number }> = {
  // sorte: quanto (em centésimos de peão) ele pode "errar" na escolha.
  facil: { nome: 'Fácil', elo: 600, fundo: 1, sorte: 180 },
  medio: { nome: 'Médio', elo: 1000, fundo: 2, sorte: 40 },
  dificil: { nome: 'Difícil', elo: 1400, fundo: 3, sorte: 0 },
};

export const VALOR: Record<Tipo, number> = { peao: 100, cavalo: 320, bispo: 330, torre: 500, dama: 900, rei: 0 };

/** Nota da posição do ponto de vista de quem vai jogar. */
function avaliar(pos: Posicao): number {
  const pecas = pos.casas.filter(Boolean).length;
  let nota = 0;

  pos.casas.forEach((peca, i) => {
    if (!peca) return;
    const tipo = tipoDaPeca(peca)!;
    const cor = corDaPeca(peca)!;
    const linha = Math.floor(i / 8);
    const coluna = i % 8;
    const centro = 7 - (Math.abs(coluna - 3.5) + Math.abs(linha - 3.5)); // 0 nos cantos, 6 no meio
    const avanco = cor === 'brancas' ? 6 - linha : linha - 1;

    let posicao = 0;
    if (tipo === 'peao') posicao = avanco * avanco * 3 + (coluna === 3 || coluna === 4 ? avanco * 6 : 0);
    else if (tipo === 'cavalo' || tipo === 'bispo') posicao = centro * 8;
    else if (tipo === 'dama') posicao = centro * 2;
    // No meio-jogo o rei se esconde; no final ele vai para o centro.
    else if (tipo === 'rei') posicao = pecas > 12 ? -centro * 12 : centro * 10;

    nota += (cor === pos.turno ? 1 : -1) * (VALOR[tipo] + posicao);
  });

  return nota;
}

const ganho = (pos: Posicao, l: Lance) => {
  const alvo = tipoDaPeca(pos.casas[l.destino]);
  return (alvo ? VALOR[alvo] * 10 - VALOR[tipoDaPeca(pos.casas[l.origem])!] : 0) + (l.promocao ? VALOR[l.promocao] : 0);
};

/** Capturas primeiro: a poda corta muito mais. */
const ordenar = (pos: Posicao, lances: Lance[]) => lances.sort((a, b) => ganho(pos, b) - ganho(pos, a));

/** No fim da busca, continua só pelas capturas para não parar no meio de uma troca. */
function capturas(pos: Posicao, alfa: number, beta: number, resta: number): number {
  const parada = avaliar(pos);
  if (parada >= beta || resta === 0) return parada;
  if (parada > alfa) alfa = parada;

  for (const l of ordenar(pos, lancesLegais(pos).filter((l) => pos.casas[l.destino]))) {
    const nota = -capturas(aplicarLance(pos, l), -beta, -alfa, resta - 1);
    if (nota >= beta) return nota;
    if (nota > alfa) alfa = nota;
  }
  return alfa;
}

const MATE = 100_000;

function buscar(pos: Posicao, fundo: number, alfa: number, beta: number): number {
  const lances = lancesLegais(pos);
  // Mate mais próximo vale mais; sem lance e sem xeque é afogamento.
  if (lances.length === 0) return emXeque(pos.casas, pos.turno) ? -MATE - fundo : 0;
  if (pos.semProgresso >= 100) return 0;
  if (fundo === 0) return capturas(pos, alfa, beta, 4);

  for (const l of ordenar(pos, lances)) {
    const nota = -buscar(aplicarLance(pos, l), fundo - 1, -beta, -alfa);
    if (nota >= beta) return nota;
    if (nota > alfa) alfa = nota;
  }
  return alfa;
}

export function escolherLance(pos: Posicao, nivel: Nivel, sortear: () => number = Math.random): Lance | null {
  const { fundo, sorte } = NIVEIS[nivel];
  let melhor: Lance | null = null;
  let melhorNota = -Infinity;

  for (const l of ordenar(pos, lancesLegais(pos))) {
    // Com "sorte" cada lance precisa de nota exata; sem ela dá para podar.
    const piso = sorte || melhorNota === -Infinity ? -Infinity : melhorNota;
    const nota = -buscar(aplicarLance(pos, l), fundo - 1, -Infinity, -piso) + sortear() * sorte;
    if (nota > melhorNota) {
      melhor = l;
      melhorNota = nota;
    }
  }

  return melhor;
}
