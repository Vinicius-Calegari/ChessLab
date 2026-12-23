import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar } from '../src/animacao/pecas.ts';
import { lancesLegais, nomeDaCasa, posicaoInicial, aplicarLance } from '../src/xadrez/regras.ts';
import type { Lance, Posicao } from '../src/xadrez/regras.ts';

/** Joga lances escritos como "e2e4" (com a letra da promoção, se houver). */
function jogar(texto: string): Lance[] {
  let pos: Posicao = posicaoInicial();
  return texto.split(' ').map((t) => {
    const lance = lancesLegais(pos).find(
      (l) => nomeDaCasa(l.origem) + nomeDaCasa(l.destino) === t.slice(0, 4) && (t.length === 4 || l.promocao === 'dama'),
    );
    assert.ok(lance, `lance ilegal: ${t}`);
    pos = aplicarLance(pos, lance);
    return lance;
  });
}

const casa = (nome: string) => (8 - Number(nome[1])) * 8 + 'abcdefgh'.indexOf(nome[0]);

test('cada peça mantém o nome depois de andar', () => {
  const antes = montar([]).figuras.find((f) => f.casa === casa('g1'))!;
  const depois = montar(jogar('g1f3 b8c6 f3g5')).figuras.find((f) => f.casa === casa('g5'))!;
  assert.equal(depois.id, antes.id);
});

test('captura informa quem saiu do tabuleiro', () => {
  const { figuras, evento } = montar(jogar('e2e4 d7d5 e4d5'));
  assert.equal(evento!.capturada!.peca, '♟');
  assert.equal(evento!.capturada!.casa, casa('d5'));
  assert.equal(figuras.length, 31);
  assert.ok(!figuras.some((f) => f.id === evento!.capturada!.id));
});

test('en passant tira o peão da casa ao lado', () => {
  const { figuras, evento } = montar(jogar('e2e4 a7a6 e4e5 d7d5 e5d6'));
  assert.equal(evento!.capturada!.casa, casa('d5'));
  assert.ok(!figuras.some((f) => f.casa === casa('d5')));
});

test('no roque o evento leva a torre junto', () => {
  const { figuras, evento } = montar(jogar('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1'));
  assert.deepEqual([evento!.torre!.de, evento!.torre!.para], [casa('h1'), casa('f1')]);
  assert.equal(figuras.find((f) => f.id === evento!.torre!.id)!.casa, casa('f1'));
});

test('na promoção a peça é a mesma, com desenho novo', () => {
  const { figuras, evento } = montar(jogar('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g8f6 b7a8q'));
  assert.equal(evento!.peca, '♙');
  assert.equal(evento!.promocao, '♕');
  assert.equal(figuras.find((f) => f.id === evento!.id)!.peca, '♕');
});

test('xeque-mate indica o rei e quem o ataca', () => {
  const { evento } = montar(jogar('f2f3 e7e5 g2g4 d8h4'));
  assert.equal(evento!.mate, true);
  assert.equal(evento!.rei, casa('e1'));
  assert.deepEqual(evento!.atacantes, [casa('h4')]);
});
