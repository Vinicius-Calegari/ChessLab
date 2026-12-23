// Confere as regras contra contagens de lances conhecidas (perft) e casos especiais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aplicarLance, chaveDaPosicao, deFEN, lancesLegais, nomeDaCasa, notacao, posicaoInicial, situacao,
} from '../src/xadrez/regras.ts';
import type { Posicao } from '../src/xadrez/regras.ts';

function perft(pos: Posicao, fundo: number): number {
  if (fundo === 0) return 1;
  return lancesLegais(pos).reduce((total, l) => total + perft(aplicarLance(pos, l), fundo - 1), 0);
}

const casos: [string, string, number[]][] = [
  ['posição inicial', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['roques e capturas', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['promoções', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['posição 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];

for (const [nome, fen, esperado] of casos) {
  test(`contagem de lances: ${nome}`, () => {
    esperado.forEach((total, i) => assert.equal(perft(deFEN(fen), i + 1), total, `profundidade ${i + 1}`));
  });
}

/** Joga lances escritos como "e2e4". */
function jogar(lances: string, pos = posicaoInicial()) {
  const escritos: string[] = [];
  const chaves = [chaveDaPosicao(pos)];
  for (const texto of lances.split(' ')) {
    const lance = lancesLegais(pos).find((l) => nomeDaCasa(l.origem) + nomeDaCasa(l.destino) === texto);
    assert.ok(lance, `lance ilegal: ${texto}`);
    escritos.push(notacao(pos, lance));
    pos = aplicarLance(pos, lance);
    chaves.push(chaveDaPosicao(pos));
  }
  return { pos, escritos, chaves };
}

test('mate do louco termina em xeque-mate', () => {
  const { pos, escritos } = jogar('f2f3 e7e5 g2g4 d8h4');
  assert.equal(situacao(pos), 'xeque-mate');
  assert.deepEqual(escritos, ['f3', 'e5', 'g4', 'Dh4#']);
});

test('empates: afogamento, material, 50 lances e repetição', () => {
  assert.equal(situacao(deFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'afogamento');
  assert.equal(situacao(deFEN('8/8/4k3/8/8/3KB3/8/8 w - - 0 1')), 'empate-material');
  assert.equal(situacao(deFEN('8/8/4k3/8/8/3KR3/8/8 w - - 100 80')), 'empate-50-lances');
  const { pos, chaves } = jogar('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
  assert.equal(situacao(pos, chaves), 'empate-repeticao');
});

test('notação em português, roque e en passant', () => {
  const { escritos, pos } = jogar('e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 g1f3 a5a4 f1c4 a4a3 e1g1');
  assert.equal(escritos[4], 'exd6');
  assert.equal(escritos.at(-1), 'O-O');
  assert.equal(pos.casas[61], '♖');
  assert.equal(pos.casas[63], null);
});
