import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent as PonteiroReact } from 'react';
import gsap from 'gsap';
import { corDaPeca, lancesLegais, nomeDaCasa, PECAS, tipoDaPeca } from '../xadrez/regras.ts';
import type { Lance, Posicao, Tipo, Turno } from '../xadrez/regras.ts';
import { montar } from '../animacao/pecas.ts';
import { Peca } from './Peca.tsx';
import { Pecas2D } from './Pecas2D.tsx';
import { Setas } from './Setas.tsx';
import type { Marcas } from './Setas.tsx';

// O 3D é pesado: só é baixado por quem abrir essa vista.
const Tabuleiro3D = lazy(() => import('./Tabuleiro3D.tsx'));

const NOMES: Record<Tipo, string> = { peao: 'peão', torre: 'torre', cavalo: 'cavalo', bispo: 'bispo', dama: 'dama', rei: 'rei' };

/** "torre branca", "cavalo preto": torre e dama são femininas. */
function nomeCompleto(peca: string) {
  const tipo = tipoDaPeca(peca)!;
  const cor = corDaPeca(peca) === 'brancas' ? 'branc' : 'pret';
  return `${NOMES[tipo]} ${cor}${tipo === 'torre' || tipo === 'dama' ? 'a' : 'o'}`;
}

const SEM_MARCAS: Marcas = { setas: [], casas: [] };

interface Props {
  posicao: Posicao;
  lances: Lance[];
  emXeque: boolean;
  invertido: boolean;
  bloqueado: boolean;
  desistiu: Turno | null;
  tres: boolean;
  cinema: boolean;
  aoJogar: (lance: Lance) => void;
}

/** Casa (0 a 63) que está sob o ponteiro, ou null fora do tabuleiro. */
function casaSob(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-indice]');
  return el ? Number(el.dataset.indice) : null;
}

export function Tabuleiro({ posicao, lances, emXeque, invertido, bloqueado, desistiu, tres, cinema, aoJogar }: Props) {
  const n = lances.length;
  const ultimoLance = lances.at(-1);
  const [cena, setCena] = useState(() => ({ lances, ...montar(lances) }));
  if (cena.lances !== lances) setCena({ lances, ...montar(lances) });

  const [selecao, setSelecao] = useState<{ casa: number; em: number } | null>(null);
  const [promocao, setPromocao] = useState<Lance[] | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const [marcas, setMarcas] = useState<Marcas & { em: number }>({ ...SEM_MARCAS, em: n });
  const moldura = useRef<HTMLDivElement>(null);
  const soltou = useRef<number | null>(null);
  const antesDoToque = useRef<number | null>(null);
  const ignorarClique = useRef(false);
  const largar = useRef<() => void>(undefined);

  // A seleção e as marcas valem só para a posição em que foram feitas.
  const casaSelecionada = !bloqueado && selecao?.em === n ? selecao.casa : null;
  const opcoes = casaSelecionada === null ? [] : lancesLegais(posicao, casaSelecionada);
  const marcasAtuais = marcas.em === n ? marcas : SEM_MARCAS;
  const capturaEm = (i: number) =>
    opcoes.some((l) => l.destino === i && (posicao.casas[i] !== null || l.especial === 'enPassant'));

  const ordem = [...posicao.casas.keys()];
  if (invertido) ordem.reverse();

  useEffect(() => () => largar.current?.(), []);

  const selecionar = (casa: number | null) => setSelecao(casa === null ? null : { casa, em: n });

  /** Faz o lance para a casa, se a peça escolhida puder; devolve false se não puder. */
  function tentar(origem: number, destino: number, arrastando = false): boolean {
    const escolhidos = lancesLegais(posicao, origem).filter((l) => l.destino === destino);
    if (escolhidos.length === 0) return false;
    if (escolhidos.length > 1) {
      setPromocao(escolhidos);
      return false;
    }
    if (arrastando) soltou.current = destino;
    setSelecao(null);
    aoJogar(escolhidos[0]);
    return true;
  }

  function clicarCasa(index: number) {
    if (bloqueado) return;
    if (casaSelecionada !== null && casaSelecionada !== index && tentar(casaSelecionada, index)) return;
    const minha = corDaPeca(posicao.casas[index]) === posicao.turno;
    selecionar(minha && antesDoToque.current !== index ? index : null);
  }

  function clicar(e: MouseEvent, index: number) {
    if (ignorarClique.current) return;
    // Pelo teclado não houve toque antes.
    if (e.detail === 0) antesDoToque.current = casaSelecionada;
    clicarCasa(index);
  }

  /** Começa a arrastar uma peça (botão esquerdo) ou a desenhar uma seta (botão direito). */
  function tocar(e: PonteiroReact<HTMLButtonElement>, index: number) {
    largar.current?.();
    ignorarClique.current = false;

    if (e.button === 2) {
      const soltar = (ev: PointerEvent) => {
        largar.current?.();
        const fim = casaSob(ev.clientX, ev.clientY);
        if (fim === null) return;
        setMarcas((m) => {
          const atual = m.em === n ? m : { ...SEM_MARCAS, em: n };
          if (fim === index) {
            const casas = atual.casas.includes(fim) ? atual.casas.filter((c) => c !== fim) : [...atual.casas, fim];
            return { ...atual, casas };
          }
          const igual = ([a, b]: [number, number]) => a === index && b === fim;
          const setas: [number, number][] = atual.setas.some(igual)
            ? atual.setas.filter((s) => !igual(s))
            : [...atual.setas, [index, fim]];
          return { ...atual, setas };
        });
      };
      window.addEventListener('pointerup', soltar);
      largar.current = () => window.removeEventListener('pointerup', soltar);
      return;
    }

    if (e.button !== 0) return;
    setMarcas({ ...SEM_MARCAS, em: n });
    antesDoToque.current = casaSelecionada;
    if (bloqueado || corDaPeca(posicao.casas[index]) !== posicao.turno) return;
    selecionar(index);

    const quadro = e.currentTarget.getBoundingClientRect();
    const centro = { x: quadro.left + quadro.width / 2, y: quadro.top + quadro.height / 2 };
    const inicio = { x: e.clientX, y: e.clientY };
    let corpo: HTMLElement | null = null;
    let ultimoX = e.clientX;

    const mover = (ev: PointerEvent) => {
      if (!corpo) {
        if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < 5) return;
        corpo = moldura.current?.querySelector(`.figura[data-casa="${index}"] .corpo`) ?? null;
        if (!corpo) return;
        ignorarClique.current = true;
        corpo.parentElement!.dataset.andando = '';
        gsap.to(corpo, { scale: 1.24, duration: 0.14 });
      }
      // A peça balança conforme a velocidade da mão.
      const giro = Math.max(-18, Math.min(18, (ev.clientX - ultimoX) * 1.6));
      ultimoX = ev.clientX;
      gsap.set(corpo, { x: ev.clientX - centro.x, y: ev.clientY - centro.y - (ev.pointerType === 'touch' ? quadro.height * 0.6 : 0) });
      gsap.to(corpo, { rotation: giro, duration: 0.2, overwrite: 'auto' });
      setSobre(casaSob(ev.clientX, ev.clientY));
    };

    const soltar = (ev: PointerEvent) => {
      largar.current?.();
      setSobre(null);
      if (!corpo) return;
      delete corpo.parentElement!.dataset.andando;
      gsap.killTweensOf(corpo);
      const fim = ev.type === 'pointerup' ? casaSob(ev.clientX, ev.clientY) : null;
      if (fim !== null && fim !== index && tentar(index, fim, true)) return;
      gsap.to(corpo, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.35, ease: 'back.out(1.6)' });
    };

    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    largar.current = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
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

  const propsDaCena = { figuras: cena.figuras, evento: cena.evento, n, invertido, soltou, desistiu };

  return (
    <div className="moldura" ref={moldura} onContextMenu={(e) => e.preventDefault()}>
      {tres ? (
        <Suspense fallback={<div className="carregando">Montando o tabuleiro 3D…</div>}>
          <Tabuleiro3D
            figuras={cena.figuras}
            evento={cena.evento}
            n={n}
            invertido={invertido}
            desistiu={desistiu}
            escolhida={casaSelecionada}
            destinos={opcoes.map((l) => ({ casa: l.destino, captura: capturaEm(l.destino) }))}
            emXeque={emXeque ? posicao.casas.indexOf(PECAS[posicao.turno].rei) : null}
            cinema={cinema}
            aoClicar={(casa) => {
              antesDoToque.current = casaSelecionada;
              clicarCasa(casa);
            }}
          />
        </Suspense>
      ) : (
        <>
          <div className="tabuleiro" role="group" aria-label="Tabuleiro de xadrez">
            {ordem.map((index, posicaoNaTela) => {
              const peca = posicao.casas[index];
              const [coluna, linha] = nomeDaCasa(index);
              const destino = opcoes.some((l) => l.destino === index);
              const captura = destino && capturaEm(index);
              const classes = [
                'casa',
                (Math.floor(index / 8) + (index % 8)) % 2 === 0 ? 'clara' : 'escura',
                casaSelecionada === index && 'selecionada',
                destino && !captura && 'movimento-possivel',
                captura && 'captura-possivel',
                (ultimoLance?.origem === index || ultimoLance?.destino === index) && 'ultima-jogada',
                emXeque && peca === PECAS[posicao.turno].rei && 'em-xeque',
                sobre === index && 'sobre',
                !bloqueado && corDaPeca(peca) === posicao.turno && 'minha',
              ].filter(Boolean).join(' ');
              // Os pontos aparecem como uma onda que sai da peça escolhida.
              const atraso =
                destino && casaSelecionada !== null
                  ? Math.hypot((index % 8) - (casaSelecionada % 8), Math.floor(index / 8) - Math.floor(casaSelecionada / 8)) * 0.035
                  : 0;

              return (
                <button
                  key={index}
                  type="button"
                  className={classes}
                  style={{ '--atraso': `${atraso}s` } as React.CSSProperties}
                  onClick={(e) => clicar(e, index)}
                  onPointerDown={(e) => tocar(e, index)}
                  onKeyDown={teclar}
                  data-casa={coluna + linha}
                  data-indice={index}
                  aria-pressed={casaSelecionada === index}
                  aria-label={
                    `${coluna}${linha}` +
                    (peca ? `, ${nomeCompleto(peca)}` : '') +
                    (destino ? (captura ? ', captura possível' : ', movimento possível') : '')
                  }
                >
                  {posicaoNaTela % 8 === 0 && <span className="coordenada linha">{linha}</span>}
                  {posicaoNaTela >= 56 && <span className="coordenada coluna">{coluna}</span>}
                </button>
              );
            })}
          </div>
          <Setas marcas={marcasAtuais} invertido={invertido} />
          <Pecas2D {...propsDaCena} escolhida={casaSelecionada} />
        </>
      )}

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
