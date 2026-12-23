// O computador pensa fora da tela principal, para as animações não travarem.
import { escolherLance } from './xadrez/computador.ts';
import type { Nivel } from './xadrez/computador.ts';
import type { Posicao } from './xadrez/regras.ts';

self.onmessage = (e: MessageEvent<{ posicao: Posicao; nivel: Nivel }>) => {
  self.postMessage(escolherLance(e.data.posicao, e.data.nivel));
};
