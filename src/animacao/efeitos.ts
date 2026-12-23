// Efeitos soltos por cima do tabuleiro 2D. Cada um cria o que precisa e se apaga sozinho.
// Posições em casas: coluna e linha de 0 a 7, como aparecem na tela.
import gsap from 'gsap';

const PASSO = 12.5; // largura de uma casa, em % do tabuleiro

function criar(camada: HTMLElement, classe: string, col: number, lin: number) {
  const el = document.createElement('div');
  el.className = `efeito ${classe}`;
  el.style.left = `${col * PASSO}%`;
  el.style.top = `${lin * PASSO}%`;
  camada.append(el);
  return el;
}

/** Onda que se abre a partir do centro da casa. */
export function anel(camada: HTMLElement, col: number, lin: number, cor = 'var(--brilho)', ate = 3) {
  const el = criar(camada, 'anel', col, lin);
  el.style.borderColor = cor;
  gsap.fromTo(
    el,
    { scale: 0.3, opacity: 1 },
    { scale: ate, opacity: 0, duration: 0.6, ease: 'power2.out', onComplete: () => el.remove() },
  );
}

/** Risco de luz em diagonal, o golpe do bispo. */
export function corte(camada: HTMLElement, col: number, lin: number, angulo: number) {
  const el = criar(camada, 'corte', col, lin);
  const traco = el.appendChild(document.createElement('i'));
  gsap.set(traco, { rotation: angulo });
  gsap
    .timeline({ onComplete: () => el.remove() })
    .fromTo(traco, { scaleX: 0 }, { scaleX: 1, duration: 0.14, ease: 'power4.out' })
    .to(traco, { opacity: 0, scaleY: 0.1, duration: 0.3 }, '+=0.06');
}

/** Raios saindo da casa, o golpe da dama e a promoção. */
export function raios(camada: HTMLElement, col: number, lin: number, quantos = 12) {
  const el = criar(camada, 'raios', col, lin);
  for (let i = 0; i < quantos; i++) {
    const braco = el.appendChild(document.createElement('b'));
    braco.style.transform = `rotate(${(360 / quantos) * i}deg)`;
    const raio = braco.appendChild(document.createElement('i'));
    gsap.fromTo(
      raio,
      { xPercent: 0, scaleX: 0.2, opacity: 1 },
      { xPercent: 240, scaleX: 1, opacity: 0, duration: 0.5 + Math.random() * 0.2, ease: 'power2.out' },
    );
  }
  gsap.delayedCall(0.8, () => el.remove());
}

/** Coluna de luz da promoção. */
export function coluna(camada: HTMLElement, col: number, lin: number) {
  const el = criar(camada, 'facho', col, lin);
  gsap
    .timeline({ onComplete: () => el.remove() })
    .fromTo(el, { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 0.18, ease: 'power3.out' })
    .to(el, { scaleX: 0, opacity: 0, duration: 0.45, ease: 'power2.in' }, '+=0.1');
}

/** A peça capturada se parte em cacos, jogados para longe de quem bateu. */
export function estilhacar(camada: HTMLElement, desenho: Element, col: number, lin: number, dx: number, dy: number) {
  const norma = Math.hypot(dx, dy) || 1;
  const [ex, ey] = [dx / norma, dy / norma];
  const colunas = 4;
  const linhas = 4;

  for (let i = 0; i < colunas; i++) {
    for (let j = 0; j < linhas; j++) {
      // Cada quadradinho vira dois triângulos, para os cacos não ficarem retos.
      for (const metade of [0, 1]) {
        const x0 = (i / colunas) * 100;
        const x1 = ((i + 1) / colunas) * 100;
        const y0 = (j / linhas) * 100;
        const y1 = ((j + 1) / linhas) * 100;
        const el = criar(camada, 'caco', col, lin);
        el.style.clipPath = metade
          ? `polygon(${x0}% ${y0}%, ${x1}% ${y0}%, ${x1}% ${y1}%)`
          : `polygon(${x0}% ${y0}%, ${x1}% ${y1}%, ${x0}% ${y1}%)`;
        el.style.transformOrigin = `${(x0 + x1) / 2}% ${(y0 + y1) / 2}%`;
        el.append(desenho.cloneNode(true));

        const forca = 40 + Math.random() * 110;
        const espalha = (Math.random() - 0.5) * 130;
        const dura = 0.65 + Math.random() * 0.35;
        const x = ex * forca + (x0 - 37) * 1.4 - ey * espalha * 0.4;
        const y = ey * forca + (y0 - 37) * 1.4 + ex * espalha * 0.4;
        gsap
          .timeline({ onComplete: () => el.remove() })
          .to(el, { xPercent: x, duration: dura, ease: 'power2.out' }, 0)
          .to(el, { yPercent: y - 35, duration: dura * 0.4, ease: 'power2.out' }, 0)
          .to(el, { yPercent: y + 90, duration: dura * 0.6, ease: 'power2.in' }, dura * 0.4)
          .to(el, { rotation: (Math.random() - 0.5) * 540, scale: 0.4, duration: dura, ease: 'none' }, 0)
          .to(el, { opacity: 0, duration: dura * 0.35 }, dura * 0.65);
      }
    }
  }
}

/** Linha que sai de quem dá o xeque e chega no rei. */
export function linhaDeXeque(camada: HTMLElement, de: [number, number], para: [number, number]) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 8 8');
  svg.setAttribute('class', 'efeito linha-de-xeque');
  const linha = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  linha.setAttribute('x1', String(de[0] + 0.5));
  linha.setAttribute('y1', String(de[1] + 0.5));
  linha.setAttribute('x2', String(para[0] + 0.5));
  linha.setAttribute('y2', String(para[1] + 0.5));
  linha.setAttribute('pathLength', '1');
  svg.append(linha);
  camada.append(svg);
  gsap
    .timeline({ onComplete: () => svg.remove() })
    .fromTo(linha, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.3, ease: 'power3.in' })
    .to(linha, { opacity: 0, duration: 0.5 }, '+=0.35');
}

/** Sacode o tabuleiro. Força em pixels. */
export function tremer(el: HTMLElement, forca: number) {
  gsap.fromTo(
    el,
    { x: 0, y: 0 },
    {
      duration: 0.36,
      ease: 'none',
      keyframes: [
        { x: -forca, y: forca * 0.7 },
        { x: forca * 0.8, y: -forca * 0.5 },
        { x: -forca * 0.5, y: -forca * 0.3 },
        { x: forca * 0.3, y: forca * 0.2 },
        { x: 0, y: 0 },
      ],
      overwrite: true,
    },
  );
}
