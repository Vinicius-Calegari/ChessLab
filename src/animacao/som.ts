// Sons feitos na hora com a Web Audio: não há arquivos de áudio.
const CHAVE = 'chesslab-som';

let contexto: AudioContext | null = null;
let ligado = (() => {
  try {
    return localStorage.getItem(CHAVE) !== 'nao';
  } catch {
    return true;
  }
})();

export const somLigado = () => ligado;

export function ligarSom(sim: boolean) {
  ligado = sim;
  try {
    localStorage.setItem(CHAVE, sim ? 'sim' : 'nao');
  } catch {
    // Sem armazenamento: vale só enquanto a página está aberta.
  }
}

function pronto(): AudioContext | null {
  if (!ligado || typeof AudioContext === 'undefined') return null;
  contexto ??= new AudioContext();
  // O navegador só libera o áudio depois de um clique ou tecla.
  if (contexto.state === 'suspended') void contexto.resume();
  return contexto.state === 'closed' ? null : contexto;
}

/** Nota curta que vai sumindo. */
function nota(freq: number, quando: number, dura: number, volume: number, tipo: OscillatorType = 'sine', fim = freq) {
  const c = pronto();
  if (!c) return;
  const t = c.currentTime + quando;
  const osc = c.createOscillator();
  const ganho = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(fim, t + dura);
  ganho.gain.setValueAtTime(volume, t);
  ganho.gain.exponentialRampToValueAtTime(0.001, t + dura);
  osc.connect(ganho).connect(c.destination);
  osc.start(t);
  osc.stop(t + dura);
}

/** Estalo de madeira: um pedaço de ruído filtrado. */
function estalo(quando: number, freq: number, volume: number, dura = 0.07) {
  const c = pronto();
  if (!c) return;
  const amostras = Math.ceil(c.sampleRate * dura);
  const buffer = c.createBuffer(1, amostras, c.sampleRate);
  const dados = buffer.getChannelData(0);
  for (let i = 0; i < amostras; i++) dados[i] = (Math.random() * 2 - 1) * (1 - i / amostras) ** 4;
  const fonte = c.createBufferSource();
  const filtro = c.createBiquadFilter();
  const ganho = c.createGain();
  fonte.buffer = buffer;
  filtro.type = 'bandpass';
  filtro.frequency.value = freq;
  filtro.Q.value = 1.2;
  ganho.gain.value = volume;
  fonte.connect(filtro).connect(ganho).connect(c.destination);
  fonte.start(c.currentTime + quando);
}

export const sons = {
  lance() {
    estalo(0, 1500, 0.9);
    nota(180, 0, 0.09, 0.18, 'sine', 90);
  },
  captura() {
    estalo(0, 900, 1.6, 0.16);
    estalo(0.035, 3200, 0.7, 0.1);
    nota(130, 0, 0.22, 0.4, 'triangle', 45);
  },
  roque() {
    sons.lance();
    estalo(0.17, 1300, 0.8);
  },
  xeque() {
    nota(740, 0.02, 0.16, 0.14, 'triangle');
    nota(988, 0.13, 0.28, 0.14, 'triangle');
  },
  promocao() {
    [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.07, 0.3, 0.12, 'triangle'));
  },
  fim() {
    [392, 494, 587, 784].forEach((f, i) => nota(f, i * 0.11, 0.9, 0.1, 'triangle'));
    nota(98, 0, 0.6, 0.35, 'sine', 49);
  },
  queda() {
    estalo(0, 500, 1.4, 0.18);
    nota(90, 0, 0.3, 0.35, 'sine', 40);
  },
};
