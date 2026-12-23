// Estado da partida: lances jogados, configuração, computador, Elo e o que fica salvo no navegador.
import { useEffect, useMemo, useState } from 'react';
import {
  acabou, adversario, aplicarLance, chaveDaPosicao, notacao, posicaoInicial, situacao,
} from './xadrez/regras.ts';
import type { Lance, Turno } from './xadrez/regras.ts';
import { NIVEIS } from './xadrez/computador.ts';
import { duracaoDoLance, montar } from './animacao/pecas.ts';
import type { Nivel } from './xadrez/computador.ts';
import { ELO_INICIAL, novoElo } from './xadrez/elo.ts';

export interface Config {
  modo: 'computador' | 'dois';
  nivel: Nivel;
  cor: Turno;
}

interface Salvo {
  config: Config;
  lances: Lance[];
  elo: number;
  desistiu: Turno | null;
  /** Desfazer um lance tira o valor de Elo da partida. */
  desfez: boolean;
  /** Variação de Elo já aplicada nesta partida (null = ainda não contou). */
  variacao: number | null;
}

const CHAVE = 'chesslab';
const NOVA = { lances: [] as Lance[], desistiu: null, desfez: false, variacao: null };
const PADRAO: Salvo = { ...NOVA, config: { modo: 'computador', nivel: 'medio', cor: 'brancas' }, elo: ELO_INICIAL };

function carregar(): Salvo {
  try {
    const salvo = { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) ?? '{}') } as Salvo;
    reconstruir(salvo.lances);
    return salvo;
  } catch {
    return PADRAO;
  }
}

function reconstruir(lances: Lance[]) {
  let posicao = posicaoInicial();
  const chaves = [chaveDaPosicao(posicao)];
  const escritos: string[] = [];
  const capturadas: string[] = [];

  for (const lance of lances) {
    const alvo = lance.especial === 'enPassant' ? (posicao.turno === 'brancas' ? '♟' : '♙') : posicao.casas[lance.destino];
    if (alvo) capturadas.push(alvo);
    escritos.push(notacao(posicao, lance));
    posicao = aplicarLance(posicao, lance);
    chaves.push(chaveDaPosicao(posicao));
  }

  return { posicao, chaves, escritos, capturadas };
}

/** Se a partida acabou, aplica o Elo: só contra o computador, uma vez e sem ter desfeito lance. */
function contarElo(s: Salvo): Salvo {
  if (s.config.modo !== 'computador' || s.desfez || s.variacao !== null || s.lances.length < 2) return s;

  const { posicao, chaves } = reconstruir(s.lances);
  const estado = situacao(posicao, chaves);
  if (s.desistiu === null && !acabou(estado)) return s;

  const perdedor = s.desistiu ?? (estado === 'xeque-mate' ? posicao.turno : null);
  const resultado = perdedor === null ? 0.5 : perdedor === s.config.cor ? 0 : 1;
  const elo = novoElo(s.elo, NIVEIS[s.config.nivel].elo, resultado);
  return { ...s, elo, variacao: elo - s.elo };
}

export function usePartida(tres: boolean) {
  const [salvo, setSalvo] = useState(carregar);
  const { config, lances, elo, desistiu, desfez, variacao } = salvo;

  const { posicao, chaves, escritos, capturadas } = useMemo(() => reconstruir(lances), [lances]);
  const estado = useMemo(() => situacao(posicao, chaves), [posicao, chaves]);
  const fim = desistiu !== null || acabou(estado);
  const vencedor: Turno | null = desistiu
    ? adversario(desistiu)
    : estado === 'xeque-mate'
      ? adversario(posicao.turno)
      : null;
  const contraComputador = config.modo === 'computador';
  const vezDoComputador = contraComputador && posicao.turno !== config.cor && !fim;

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(salvo));
    } catch {
      // Sem armazenamento (modo privado): o jogo continua, só não fica salvo.
    }
  }, [salvo]);

  function jogar(lance: Lance) {
    setSalvo((s) => contarElo({ ...s, lances: [...s.lances, lance] }));
  }

  useEffect(() => {
    if (!vezDoComputador) return;
    // Pensa em paralelo, mas só joga depois que a animação do seu lance terminou.
    const inicio = performance.now();
    const pausa = (duracaoDoLance(montar(lances).evento, tres) + 0.2) * 1000;
    const pensador = new Worker(new URL('./computador.worker.ts', import.meta.url), { type: 'module' });
    let espera: ReturnType<typeof setTimeout>;
    pensador.onmessage = (e: MessageEvent<Lance | null>) => {
      const lance = e.data;
      if (lance) espera = setTimeout(() => jogar(lance), Math.max(0, pausa - (performance.now() - inicio)));
    };
    pensador.postMessage({ posicao, nivel: config.nivel });
    return () => {
      clearTimeout(espera);
      pensador.terminate();
    };
    // Trocar de 2D para 3D no meio não recomeça a conta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vezDoComputador, posicao, config.nivel]);

  function novaPartida(mudanca: Partial<Config> = {}) {
    setSalvo((s) => ({ ...s, ...NOVA, config: { ...s.config, ...mudanca } }));
  }

  function desfazer() {
    setSalvo((s) => {
      let quantos = 1;
      // Contra o computador, volta até a sua vez.
      if (s.config.modo === 'computador') {
        const vezAgora: Turno = s.lances.length % 2 === 0 ? 'brancas' : 'pretas';
        quantos = vezAgora === s.config.cor ? 2 : 1;
      }
      if (s.lances.length < quantos) return s;
      return { ...s, lances: s.lances.slice(0, -quantos), desistiu: null, desfez: true };
    });
  }

  function desistir() {
    setSalvo((s) => contarElo({ ...s, desistiu: s.config.modo === 'computador' ? s.config.cor : posicao.turno }));
  }

  function zerarElo() {
    setSalvo((s) => ({ ...s, elo: ELO_INICIAL }));
  }

  // Não dá para voltar antes do primeiro lance do jogador.
  const podeDesfazer = lances.length >= (contraComputador && config.cor === 'pretas' ? 2 : 1);

  return {
    config, lances, elo, desistiu, posicao, escritos, capturadas, estado, fim, vencedor, desfez, variacao,
    vezDoComputador, contraComputador, podeDesfazer,
    jogar, novaPartida, desfazer, desistir, zerarElo,
  };
}
