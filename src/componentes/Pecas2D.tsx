// As peças do tabuleiro 2D, numa camada própria: cada uma é um elemento que anda de casa em casa.
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import gsap from 'gsap';
import { anel, coluna, corte, estilhacar, linhaDeXeque, raios, tremer } from '../animacao/efeitos.ts';
import type { Evento, Figura } from '../animacao/pecas.ts';
import { sons } from '../animacao/som.ts';
import { corDaPeca, PECAS, tipoDaPeca } from '../xadrez/regras.ts';
import type { Turno } from '../xadrez/regras.ts';
import { Peca } from './Peca.tsx';

export interface PropsDaCena {
  figuras: Figura[];
  evento: Evento | null;
  /** Quantos lances já foram jogados. */
  n: number;
  invertido: boolean;
  /** Casa onde o jogador acabou de soltar uma peça arrastada: ela já está lá. */
  soltou: RefObject<number | null>;
  /** Quem desistiu: o rei dele tomba. */
  desistiu: Turno | null;
}

interface Props extends PropsDaCena {
  /** Casa da peça selecionada, que fica levantada. */
  escolhida: number | null;
}

const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Pecas2D({ figuras, evento, n, invertido, soltou, desistiu, escolhida }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const antes = useRef<{ n: number; invertido: boolean } | null>(null);
  const linhaDoTempo = useRef<gsap.core.Timeline | null>(null);

  const tela = (casa: number): [number, number] => {
    const c = invertido ? 63 - casa : casa;
    return [c % 8, Math.floor(c / 8)];
  };
  const lugar = (casa: number) => {
    const [col, lin] = tela(casa);
    return { xPercent: col * 100, yPercent: lin * 100 };
  };

  useLayoutEffect(() => {
    const el = raiz.current!;
    const efeitos = el.querySelector<HTMLElement>('.efeitos')!;
    const moldura = el.closest<HTMLElement>('.moldura')!;
    const no = (id: string) => el.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
    const corpo = (id: string) => no(id).querySelector<HTMLElement>('.corpo')!;
    const anterior = antes.current;
    antes.current = { n, invertido };
    const todos = el.querySelectorAll('.figura:not(.vitima) .corpo');

    if (anterior && anterior.n === n && anterior.invertido === invertido) return;
    // Termina de uma vez a animação anterior antes de começar outra.
    linhaDoTempo.current?.progress(1).kill();
    linhaDoTempo.current = null;
    efeitos.replaceChildren();

    // Primeira vez ou partida nova: as peças caem no tabuleiro, fileira por fileira.
    if (!anterior || (n === 0 && anterior.n > 0)) {
      figuras.forEach((f) => gsap.set(no(f.id), lugar(f.casa)));
      gsap.set(todos, { clearProps: 'all' });
      if (!calmo()) {
        const tl = gsap.timeline();
        figuras.forEach((f) => {
          const [col, lin] = tela(f.casa);
          const atraso = Math.abs(col - 3.5) * 0.05 + (lin < 4 ? lin : 7 - lin) * 0.12;
          tl.from(corpo(f.id), { yPercent: -260, scale: 1.7, opacity: 0, duration: 0.55, ease: 'bounce.out' }, atraso);
        });
        linhaDoTempo.current = tl;
      }
      return;
    }

    const paraFrente = n === anterior.n + 1 && anterior.invertido === invertido && evento !== null && !calmo();

    // Desfazer, girar o tabuleiro ou movimento reduzido: cada peça desliza até o seu lugar.
    if (!paraFrente) {
      gsap.to(todos, { x: 0, y: 0, xPercent: 0, yPercent: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.3 });
      figuras.forEach((f) => gsap.to(no(f.id), { ...lugar(f.casa), duration: calmo() ? 0 : 0.6, ease: 'power3.inOut' }));
      if (calmo() && evento && n === anterior.n + 1) (evento.capturada ? sons.captura : sons.lance)();
      soltou.current = null;
      return;
    }

    const tl = gsap.timeline();
    linhaDoTempo.current = tl;
    gsap.set(todos, { x: 0, y: 0, xPercent: 0, yPercent: 0, rotation: 0, scale: 1, opacity: 1 });
    figuras.forEach((f) => {
      if (f.id !== evento.id && f.id !== evento.torre?.id) gsap.set(no(f.id), lugar(f.casa));
    });

    const peca = no(evento.id);
    const dentro = corpo(evento.id);
    const tipo = tipoDaPeca(evento.peca)!;
    const [deCol, deLin] = tela(evento.de);
    const [col, lin] = tela(evento.para);
    const distancia = Math.hypot(col - deCol, lin - deLin);
    const arrastada = soltou.current === evento.para;
    soltou.current = null;
    const vitima = evento.capturada ? el.querySelector<HTMLElement>('.vitima') : null;
    const novo = evento.promocao ? peca.querySelector<HTMLElement>('.corpo > .peca:not(.antiga)') : null;
    const antigo = evento.promocao ? peca.querySelector<HTMLElement>('.antiga') : null;

    peca.dataset.andando = '';
    if (vitima) {
      gsap.set(vitima, { ...lugar(evento.capturada!.casa), opacity: 1 });
    }
    if (antigo && novo) {
      gsap.set(antigo, { opacity: 1 });
      gsap.set(novo, { opacity: 0 });
    }

    // 1. A viagem.
    let impacto: number;
    if (arrastada) {
      gsap.set(peca, lugar(evento.para));
      tl.fromTo(dentro, { scale: 1.22, yPercent: -12 }, { scale: 1, yPercent: 0, duration: 0.16, ease: 'power3.in' });
      impacto = 0.16;
    } else {
      gsap.set(peca, lugar(evento.de));
      const salto = tipo === 'cavalo';
      let voo = salto ? 0.46 : 0.18 + distancia * 0.035;
      let curva = salto ? 'power1.inOut' : 'power3.inOut';
      let saida = 0;

      if (vitima && !salto) {
        // Recua para pegar impulso e avança.
        const rx = ((deCol - col) / (distancia || 1)) * 22;
        const ry = ((deLin - lin) / (distancia || 1)) * 22;
        tl.to(dentro, { xPercent: rx, yPercent: ry, scale: 1.16, duration: 0.2, ease: 'power2.out' });
        saida = 0.24;
        voo = 0.14 + distancia * 0.025;
        curva = tipo === 'torre' ? 'expo.in' : 'power4.in';
        tl.to(dentro, { xPercent: 0, yPercent: 0, duration: voo, ease: curva }, saida);
      }
      tl.to(peca, { ...lugar(evento.para), duration: voo, ease: curva }, saida);

      if (salto) {
        const alto = vitima ? -110 : -55;
        tl.to(dentro, { yPercent: alto, scale: vitima ? 1.5 : 1.3, duration: voo * 0.55, ease: 'power2.out' }, saida);
        tl.to(dentro, { yPercent: 0, scale: 1, duration: voo * 0.45, ease: 'power3.in' }, saida + voo * 0.55);
      } else if (tipo === 'dama' && vitima) {
        tl.to(dentro, { rotation: (col >= deCol ? 1 : -1) * 360, duration: voo, ease: curva }, saida);
      } else if (!vitima) {
        tl.to(dentro, { scale: 1.14, yPercent: -10, duration: voo * 0.5, ease: 'power2.out' }, saida);
        tl.to(dentro, { scale: 1, yPercent: 0, duration: voo * 0.5, ease: 'power2.in' }, saida + voo * 0.5);
        // Rastro de quem atravessa várias casas.
        if (distancia >= 2.5) {
          const desenho = dentro.querySelector('.peca:not(.antiga)')!;
          for (let i = 1; i <= 4; i++) {
            const fantasma = document.createElement('div');
            fantasma.className = 'efeito fantasma';
            fantasma.append(desenho.cloneNode(true));
            efeitos.append(fantasma);
            gsap.set(fantasma, { ...lugar(evento.de), opacity: 0 });
            tl.to(fantasma, { ...lugar(evento.para), duration: voo, ease: curva }, saida + i * 0.028);
            tl.to(fantasma, { keyframes: [{ opacity: 0.34 / i, duration: voo * 0.4 }, { opacity: 0, duration: voo * 0.6 }] }, saida + i * 0.028);
          }
        }
      }
      impacto = saida + voo;
    }

    // 2. A chegada: amassa e volta.
    tl.to(dentro, { scaleX: 1.14, scaleY: 0.86, duration: 0.07, ease: 'power1.out' }, impacto);
    tl.to(dentro, { scaleX: 1, scaleY: 1, rotation: 0, duration: 0.32, ease: 'elastic.out(1, 0.45)' }, impacto + 0.07);
    tl.call(
      () => {
        if (vitima) {
          const desenho = vitima.querySelector('.peca')!;
          const [vc, vl] = tela(evento.capturada!.casa);
          estilhacar(efeitos, desenho, vc, vl, col - deCol, lin - deLin);
          gsap.set(vitima, { opacity: 0 });
          sons.captura();
          anel(efeitos, vc, vl, 'var(--brilho)', tipo === 'peao' ? 2 : 3);
          if (tipo === 'bispo') corte(efeitos, vc, vl, (col - deCol) * (lin - deLin) > 0 ? -45 : 45);
          if (tipo === 'dama') raios(efeitos, vc, vl, 16);
          if (tipo === 'cavalo') gsap.delayedCall(0.1, () => anel(efeitos, vc, vl, '#fff', 4));
          tremer(moldura, { peao: 4, bispo: 5, rei: 5, cavalo: 10, torre: 9, dama: 11 }[tipo]);
        } else if (evento.torre) sons.roque();
        else sons.lance();
      },
      undefined,
      impacto,
    );

    if (evento.torre) {
      const torre = no(evento.torre.id);
      gsap.set(torre, lugar(evento.torre.de));
      torre.dataset.andando = '';
      tl.to(torre, { ...lugar(evento.torre.para), duration: 0.5, ease: 'power2.inOut' }, 0.08);
      tl.to(corpo(evento.torre.id), { keyframes: [{ yPercent: -90, scale: 1.3 }, { yPercent: 0, scale: 1 }], duration: 0.5 }, 0.08);
      tl.call(() => delete torre.dataset.andando, undefined, 0.6);
    }

    if (antigo && novo) {
      tl.call(
        () => {
          coluna(efeitos, col, lin);
          raios(efeitos, col, lin);
          sons.promocao();
        },
        undefined,
        impacto + 0.08,
      );
      tl.to(antigo, { opacity: 0, scale: 0.4, duration: 0.2 }, impacto + 0.12);
      tl.fromTo(
        novo,
        { opacity: 0, scale: 0.2, rotation: -180 },
        { opacity: 1, scale: 1, rotation: 0, duration: 0.55, ease: 'back.out(2.2)' },
        impacto + 0.2,
      );
    }

    // 3. Xeque: a linha do ataque e o rei tremendo.
    if (evento.xeque && evento.rei !== null) {
      const rei = figuras.find((f) => f.casa === evento.rei)!;
      tl.call(
        () => {
          for (const a of evento.atacantes) linhaDeXeque(efeitos, tela(a), tela(evento.rei!));
          const [rc, rl] = tela(evento.rei!);
          anel(efeitos, rc, rl, '#ff4d3d', 4);
          if (!evento.mate) sons.xeque();
        },
        undefined,
        impacto + 0.12,
      );
      if (!evento.mate) {
        tl.to(corpo(rei.id), { keyframes: { xPercent: [0, -12, 11, -8, 6, -3, 0] }, duration: 0.5, ease: 'none' }, impacto + 0.35);
      } else {
        // 4. Mate: o rei balança e tomba.
        const lado = tela(rei.casa)[0] < 4 ? 1 : -1;
        tl.to(corpo(rei.id), { keyframes: { rotation: [0, -9, 8, -6, 0] }, duration: 0.55, ease: 'none' }, impacto + 0.45);
        tl.to(corpo(rei.id), { rotation: 82 * lado, transformOrigin: '50% 85%', duration: 0.6, ease: 'bounce.out' }, impacto + 1.05);
        tl.call(
          () => {
            sons.queda();
            tremer(moldura, 8);
            const [rc, rl] = tela(rei.casa);
            anel(efeitos, rc, rl, '#ff4d3d', 5);
          },
          undefined,
          impacto + 1.28,
        );
        tl.call(() => sons.fim(), undefined, impacto + 1.6);
      }
    }

    tl.call(() => delete peca.dataset.andando, undefined, impacto + 0.4);
    // A animação depende só do lance e do lado do tabuleiro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, invertido]);

  // Quem desiste derruba o próprio rei.
  useEffect(() => {
    if (!desistiu) return;
    const rei = figuras.find((f) => f.peca === PECAS[desistiu].rei);
    const alvo = rei && raiz.current!.querySelector(`[data-id="${rei.id}"] .corpo`);
    if (!alvo) return;
    const queda = gsap.to(alvo, { rotation: 82, transformOrigin: '50% 85%', duration: calmo() ? 0 : 0.8, ease: 'bounce.out' });
    if (!calmo()) sons.queda();
    return () => {
      queda.kill();
      gsap.set(alvo, { rotation: 0 });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desistiu]);

  // Ao sair da tela, deixa as peças no lugar certo.
  useEffect(
    () => () => {
      linhaDoTempo.current?.progress(1);
      antes.current = null;
    },
    [],
  );

  const vencedor = evento?.mate ? corDaPeca(evento.peca) : null;
  const reis = vencedor
    ? figuras.filter((f) => tipoDaPeca(f.peca) === 'rei').map((f) => ({ ...f, venceu: corDaPeca(f.peca) === vencedor }))
    : [];

  return (
    <div className="pecas" ref={raiz} aria-hidden="true">
      {figuras.map((f) => (
        <div key={f.id} className={f.casa === escolhida ? 'figura escolhida' : 'figura'} data-id={f.id} data-casa={f.casa}>
          <div className="corpo">
            <Peca peca={f.peca} />
            {evento?.promocao && evento.id === f.id && (
              <span className="antiga">
                <Peca peca={evento.peca} />
              </span>
            )}
          </div>
        </div>
      ))}
      {evento?.capturada && (
        <div key={`vitima-${n}`} className="figura vitima">
          <div className="corpo">
            <Peca peca={evento.capturada.peca} />
          </div>
        </div>
      )}
      <div className="efeitos" />
      {reis.map((r) => {
        const [col, lin] = tela(r.casa);
        return (
          <div key={`${r.id}-${n}`} className={`selo ${r.venceu ? 'venceu' : 'perdeu'}`} style={{ left: `${(col + 1) * 12.5}%`, top: `${lin * 12.5}%` }}>
            {r.venceu ? (
              <svg viewBox="0 0 24 24">
                <path d="M3 7l4.500 4L12 4l4.500 7L21 7l-2 12H5z" />
              </svg>
            ) : (
              '#'
            )}
          </div>
        );
      })}
    </div>
  );
}
