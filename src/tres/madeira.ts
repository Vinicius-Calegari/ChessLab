// Texturas de madeira pintadas em canvas: o tampo com as casas e a moldura com as letras.
import * as THREE from 'three';

/** Sorteio repetível: o veio sai igual em toda visita. */
function sorteio(semente: number) {
  return () => {
    semente = (semente * 1664525 + 1013904223) % 4294967296;
    return semente / 4294967296;
  };
}

function veios(c: CanvasRenderingContext2D, x: number, y: number, l: number, a: number, cor: string, rnd: () => number) {
  c.save();
  c.beginPath();
  c.rect(x, y, l, a);
  c.clip();
  c.fillStyle = cor;
  c.fillRect(x, y, l, a);
  for (let i = 0; i < l * 0.45; i++) {
    const px = x + rnd() * l;
    const onda = (rnd() - 0.5) * l * 0.12;
    c.strokeStyle = rnd() > 0.5 ? `rgba(60,30,10,${0.03 + rnd() * 0.09})` : `rgba(255,235,200,${0.02 + rnd() * 0.07})`;
    c.lineWidth = 0.5 + rnd() * 2.5;
    c.beginPath();
    c.moveTo(px, y);
    c.bezierCurveTo(px + onda, y + a * 0.33, px - onda, y + a * 0.66, px + onda * 0.5, y + a);
    c.stroke();
  }
  c.restore();
}

function textura(tela: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(tela);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function texturaDoTampo() {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 1024;
  const c = tela.getContext('2d')!;
  const rnd = sorteio(7);
  for (let lin = 0; lin < 8; lin++) {
    for (let col = 0; col < 8; col++) {
      veios(c, col * 128, lin * 128, 128, 128, (lin + col) % 2 ? '#8f6040' : '#e3cca2', rnd);
    }
  }
  return textura(tela);
}

/** A moldura mede `lado` casas; o miolo de 8 x 8 fica coberto pelo tampo. */
export function texturaDaMoldura(lado: number) {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 1024;
  const c = tela.getContext('2d')!;
  veios(c, 0, 0, 1024, 1024, '#3b2418', sorteio(23));
  const casa = 1024 / lado;
  const borda = (lado - 8) / 2;
  c.strokeStyle = 'rgba(227,204,162,0.55)';
  c.lineWidth = 4;
  c.strokeRect((borda - 0.06) * casa, (borda - 0.06) * casa, 8.12 * casa, 8.12 * casa);
  c.fillStyle = 'rgba(227,204,162,0.85)';
  c.font = `600 ${Math.round(casa * 0.27)}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  // As letras são escritas dos dois lados, cada uma de frente para quem está ali.
  const escrever = (texto: string, x: number, y: number, giro: number) => {
    c.save();
    c.translate(x * casa, y * casa);
    c.rotate(giro);
    c.fillText(texto, 0, 0);
    c.restore();
  };
  for (let i = 0; i < 8; i++) {
    const meio = borda + i + 0.5;
    escrever('abcdefgh'[i], meio, lado - borda / 2, 0);
    escrever('abcdefgh'[i], meio, borda / 2, Math.PI);
    escrever(String(8 - i), borda / 2, meio, 0);
    escrever(String(8 - i), lado - borda / 2, meio, Math.PI);
  }
  return textura(tela);
}
