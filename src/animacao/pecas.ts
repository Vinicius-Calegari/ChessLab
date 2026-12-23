// Dá a cada peça um nome fixo ao longo da partida e descreve o último lance.
// É o que as animações precisam saber; o tabuleiro em 2D e o 3D usam o mesmo.
import {
  adversario, aplicarLance, casaAtacada, corDaPeca, emXeque, lancesLegais, PECAS, posicaoInicial,
} from '../xadrez/regras.ts';
import type { Casa, Lance, Turno } from '../xadrez/regras.ts';

export interface Figura {
  id: string;
  peca: string;
  casa: number;
}

export interface Evento {
  /** Quem andou: o nome da peça, o desenho antes de andar e o caminho. */
  id: string;
  peca: string;
  de: number;
  para: number;
  capturada: Figura | null;
  /** A torre, quando o lance é um roque. */
  torre: { id: string; de: number; para: number } | null;
  /** Desenho novo, quando o peão é promovido. */
  promocao: string | null;
  xeque: boolean;
  mate: boolean;
  /** Casa do rei em xeque e casas de quem o ataca. */
  rei: number | null;
  atacantes: number[];
}

/** Casas das peças que atacam o alvo. As outras da mesma cor viram apenas obstáculo. */
export function quemAtaca(casas: Casa[], alvo: number, cor: Turno): number[] {
  const bloqueio = PECAS[adversario(cor)].peao;
  return casas.flatMap((peca, i) => {
    if (corDaPeca(peca) !== cor) return [];
    const sozinha = casas.map((c, j) => (j !== i && corDaPeca(c) === cor ? bloqueio : c));
    return casaAtacada(sozinha, alvo, cor) ? [i] : [];
  });
}

export function montar(lances: Lance[]): { figuras: Figura[]; evento: Evento | null } {
  let posicao = posicaoInicial();
  const figuras = new Map<number, Figura>();
  posicao.casas.forEach((peca, casa) => {
    if (peca) figuras.set(casa, { id: `p${casa}`, peca, casa });
  });
  let evento: Evento | null = null;

  lances.forEach((lance, n) => {
    const { origem, destino, especial, promocao } = lance;
    const andou = figuras.get(origem)!;
    const casaDaCaptura =
      especial === 'enPassant' ? destino + (posicao.turno === 'brancas' ? 8 : -8) : destino;
    const capturada = figuras.get(casaDaCaptura) ?? null;
    const novoDesenho = promocao ? PECAS[posicao.turno][promocao] : null;

    let torre: Evento['torre'] = null;
    if (especial === 'roqueCurto' || especial === 'roqueLongo') {
      const [de, para] = especial === 'roqueCurto' ? [destino + 1, destino - 1] : [destino - 2, destino + 1];
      const figura = figuras.get(de)!;
      torre = { id: figura.id, de, para };
      figuras.delete(de);
      figuras.set(para, { ...figura, casa: para });
    }

    figuras.delete(casaDaCaptura);
    figuras.delete(origem);
    figuras.set(destino, { id: andou.id, peca: novoDesenho ?? andou.peca, casa: destino });

    const cor = posicao.turno;
    posicao = aplicarLance(posicao, lance);

    // Só o último lance é animado: não vale calcular os detalhes dos anteriores.
    if (n !== lances.length - 1) return;
    const xeque = emXeque(posicao.casas, posicao.turno);
    const rei = xeque ? posicao.casas.indexOf(PECAS[posicao.turno].rei) : null;
    evento = {
      id: andou.id,
      peca: andou.peca,
      de: origem,
      para: destino,
      capturada,
      torre,
      promocao: novoDesenho,
      xeque,
      mate: xeque && lancesLegais(posicao).length === 0,
      rei,
      atacantes: rei === null ? [] : quemAtaca(posicao.casas, rei, cor),
    };
  });

  // Ordem fixa: o React não precisa reordenar os elementos a cada lance.
  return { figuras: [...figuras.values()].sort((a, b) => a.id.localeCompare(b.id)), evento };
}

/** Quanto tempo (s) a animação do lance leva. O computador espera esse tempo. */
export function duracaoDoLance(e: Evento | null, tres = false): number {
  if (!e) return tres ? 0.8 : 0.4;
  // No 3D a câmera vai até a ação e volta.
  if (tres) return e.capturada ? 2.3 : e.promocao ? 2 : e.xeque ? 1.7 : e.torre ? 1 : 0.9;
  if (e.capturada) return 1.1;
  if (e.torre || e.promocao) return 0.9;
  return 0.55;
}
