import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarLance, deFEN, lancesLegais, nomeDaCasa, posicaoInicial, situacao } from '../src/xadrez/regras.ts';
import { escolherLance, NIVEIS } from '../src/xadrez/computador.ts';
import type { Nivel } from '../src/xadrez/computador.ts';
import { novoElo } from '../src/xadrez/elo.ts';

const texto = (l: { origem: number; destino: number }) => nomeDaCasa(l.origem) + nomeDaCasa(l.destino);
const niveis = Object.keys(NIVEIS) as Nivel[];

test('o computador dá mate em um quando tem', () => {
  const pos = deFEN('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1');
  for (const nivel of ['medio', 'dificil'] as const) {
    assert.equal(situacao(aplicarLance(pos, escolherLance(pos, nivel, () => 0)!)), 'xeque-mate');
  }
});

test('o computador pega a dama de graça', () => {
  const pos = deFEN('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1');
  assert.equal(texto(escolherLance(pos, 'dificil', () => 0)!), 'd2d5');
});

test('todos os níveis jogam um lance legal em tempo de jogo', () => {
  for (const nivel of niveis) {
    const pos = posicaoInicial();
    const antes = performance.now();
    const lance = escolherLance(pos, nivel)!;
    const ms = performance.now() - antes;
    console.log(nivel, Math.round(ms), 'ms');
    assert.ok(lancesLegais(pos).some((l) => texto(l) === texto(lance)));
    assert.ok(ms < 5000);
  }
});

test('sem lances, devolve null', () => {
  assert.equal(escolherLance(deFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'dificil'), null);
});

test('Elo sobe ao vencer e cai ao perder', () => {
  assert.equal(novoElo(1000, 1000, 1), 1016);
  assert.equal(novoElo(1000, 1000, 0), 984);
  assert.equal(novoElo(1000, 1000, 0.5), 1000);
  assert.ok(novoElo(1000, 1400, 1) - 1000 > novoElo(1000, 600, 1) - 1000);
});
