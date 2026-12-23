import { useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { corDaPeca, lancesLegais, nomeDaCasa, PECAS, tipoDaPeca } from '../xadrez/regras.ts';
import type { Lance, Posicao, Tipo } from '../xadrez/regras.ts';
import { Peca } from './Peca.tsx';

const NOMES: Record<Tipo, string> = { peao: 'peão', torre: 'torre', cavalo: 'cavalo', bispo: 'bispo', dama: 'dama', rei: 'rei' };

/** "torre branca", "cavalo preto": torre e dama são femininas. */
function nomeCompleto(peca: string) {
  const tipo = tipoDaPeca(peca)!;
  const cor = corDaPeca(peca) === 'brancas' ? 'branc' : 'pret';
  return `${NOMES[tipo]} ${cor}${tipo === 'torre' || tipo === 'dama' ? 'a' : 'o'}`;
}

interface Props {
  posicao: Posicao;
  ultimoLance: Lance | undefined;
  numeroDeLances: number;
  emXeque: boolean;
  invertido: boolean;
  bloqueado: boolean;
  aoJogar: (lance: Lance) => void;
}

export function Tabuleiro({ posicao, ultimoLance, numeroDeLances, emXeque, invertido, bloqueado, aoJogar }: Props) {
  const [selecao, setSelecao] = useState<{ casa: number; em: number } | null>(null);
  const [promocao, setPromocao] = useState<Lance[] | null>(null);

  // A seleção vale só para a posição em que foi feita (desfazer ou reiniciar a descarta).
  const casaSelecionada = !bloqueado && selecao?.em === numeroDeLances ? selecao.casa : null;
  const opcoes = casaSelecionada === null ? [] : lancesLegais(posicao, casaSelecionada);
  const ordem = [...posicao.casas.keys()];
  if (invertido) ordem.reverse();

  function clicarCasa(index: number) {
    if (bloqueado) return;
    const escolhidos = opcoes.filter((l) => l.destino === index);

    if (escolhidos.length > 1) return setPromocao(escolhidos);
    if (escolhidos.length === 1) {
      setSelecao(null);
      return aoJogar(escolhidos[0]);
    }

    const minha = corDaPeca(posicao.casas[index]) === posicao.turno;
    setSelecao(minha && casaSelecionada !== index ? { casa: index, em: numeroDeLances } : null);
  }

  /** Setas andam entre as casas; Esc solta a peça. */
  function teclar(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Escape') return setSelecao(null);
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const casas = e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('.casa');
    const atual = [...casas].indexOf(e.currentTarget);
    casas[atual + passo]?.focus();
  }

  /** Deslocamento, em casas, de onde a peça que acabou de andar veio. */
  function vindoDe(index: number): CSSProperties | undefined {
    if (!ultimoLance || ultimoLance.destino !== index) return undefined;
    const sinal = invertido ? -1 : 1;
    const { origem } = ultimoLance;
    return {
      '--dx': `${((origem % 8) - (index % 8)) * sinal * 100}%`,
      '--dy': `${(Math.floor(origem / 8) - Math.floor(index / 8)) * sinal * 100}%`,
    } as CSSProperties;
  }

  return (
    <div className="moldura">
      <div className="tabuleiro" role="group" aria-label="Tabuleiro de xadrez">
        {ordem.map((index, posicaoNaTela) => {
          const peca = posicao.casas[index];
          const [coluna, linha] = nomeDaCasa(index);
          const destino = opcoes.some((l) => l.destino === index);
          const captura = destino && (peca !== null || opcoes.some((l) => l.destino === index && l.especial === 'enPassant'));
          const classes = [
            'casa',
            (Math.floor(index / 8) + (index % 8)) % 2 === 0 ? 'clara' : 'escura',
            casaSelecionada === index && 'selecionada',
            destino && !captura && 'movimento-possivel',
            captura && 'captura-possivel',
            (ultimoLance?.origem === index || ultimoLance?.destino === index) && 'ultima-jogada',
            emXeque && peca === PECAS[posicao.turno].rei && 'em-xeque',
          ].filter(Boolean).join(' ');

          return (
            <button
              key={index}
              type="button"
              className={classes}
              onClick={() => clicarCasa(index)}
              onKeyDown={teclar}
              data-casa={coluna + linha}
              aria-pressed={casaSelecionada === index}
              aria-label={
                `${coluna}${linha}` +
                (peca ? `, ${nomeCompleto(peca)}` : '') +
                (destino ? (captura ? ', captura possível' : ', movimento possível') : '')
              }
            >
              {posicaoNaTela % 8 === 0 && <span className="coordenada linha">{linha}</span>}
              {posicaoNaTela >= 56 && <span className="coordenada coluna">{coluna}</span>}
              {peca && (
                <span
                  key={ultimoLance?.destino === index ? numeroDeLances : 'parada'}
                  className={ultimoLance?.destino === index ? 'lugar chegando' : 'lugar'}
                  style={vindoDe(index)}
                >
                  <Peca peca={peca} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {promocao && (
        <div className="sobreposto" role="dialog" aria-label="Escolha a peça da promoção">
          <p>Promover o peão para:</p>
          <div className="promocoes">
            {promocao.map((lance) => (
              <button
                key={lance.promocao}
                type="button"
                aria-label={NOMES[lance.promocao!]}
                autoFocus={lance.promocao === 'dama'}
                onClick={() => {
                  setPromocao(null);
                  setSelecao(null);
                  aoJogar(lance);
                }}
              >
                <Peca peca={PECAS[posicao.turno][lance.promocao!]} />
              </button>
            ))}
          </div>
          <button type="button" className="discreto" onClick={() => setPromocao(null)}>
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
