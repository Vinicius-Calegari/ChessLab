// Regras do xadrez, sem nada de React: recebe uma posição e devolve o que pode acontecer.
// O tabuleiro é uma lista de 64 casas; a casa 0 é a8 e a casa 63 é h1.

export type Casa = string | null;
export type Turno = 'brancas' | 'pretas';
export type Tipo = 'peao' | 'torre' | 'cavalo' | 'bispo' | 'dama' | 'rei';
export type Especial = 'duplo' | 'enPassant' | 'roqueCurto' | 'roqueLongo';

export interface Lance {
  origem: number;
  destino: number;
  promocao?: Tipo;
  especial?: Especial;
}

export interface Roques {
  brancasCurto: boolean;
  brancasLongo: boolean;
  pretasCurto: boolean;
  pretasLongo: boolean;
}

export interface Posicao {
  casas: Casa[];
  turno: Turno;
  roques: Roques;
  /** Casa "pulada" por um peão que acabou de andar duas, ou null. */
  enPassant: number | null;
  /** Meios-lances sem captura nem peão andando (regra dos 50 lances). */
  semProgresso: number;
  numeroDoLance: number;
}

export type Situacao =
  | 'jogando'
  | 'xeque'
  | 'xeque-mate'
  | 'afogamento'
  | 'empate-50-lances'
  | 'empate-repeticao'
  | 'empate-material';

export const PECAS: Record<Turno, Record<Tipo, string>> = {
  brancas: { peao: '♙', torre: '♖', cavalo: '♘', bispo: '♗', dama: '♕', rei: '♔' },
  pretas: { peao: '♟', torre: '♜', cavalo: '♞', bispo: '♝', dama: '♛', rei: '♚' },
};

const INFO = new Map<string, { cor: Turno; tipo: Tipo }>();
for (const cor of ['brancas', 'pretas'] as const) {
  for (const [tipo, simbolo] of Object.entries(PECAS[cor])) {
    INFO.set(simbolo, { cor, tipo: tipo as Tipo });
  }
}

export const corDaPeca = (peca: Casa): Turno | null => (peca ? INFO.get(peca)!.cor : null);
export const tipoDaPeca = (peca: Casa): Tipo | null => (peca ? INFO.get(peca)!.tipo : null);
export const adversario = (cor: Turno): Turno => (cor === 'brancas' ? 'pretas' : 'brancas');
export const nomeDaCasa = (i: number): string => 'abcdefgh'[i % 8] + String(8 - Math.floor(i / 8));

const SEM_ROQUES: Roques = {
  brancasCurto: false,
  brancasLongo: false,
  pretasCurto: false,
  pretasLongo: false,
};

export function criarTabuleiro(): Casa[] {
  const casas: Casa[] = Array(64).fill(null);
  const fundo: Tipo[] = ['torre', 'cavalo', 'bispo', 'dama', 'rei', 'bispo', 'cavalo', 'torre'];

  for (let i = 0; i < 8; i++) {
    casas[i] = PECAS.pretas[fundo[i]];
    casas[i + 8] = PECAS.pretas.peao;
    casas[i + 48] = PECAS.brancas.peao;
    casas[i + 56] = PECAS.brancas[fundo[i]];
  }

  return casas;
}

export function posicaoInicial(): Posicao {
  return {
    casas: criarTabuleiro(),
    turno: 'brancas',
    roques: { brancasCurto: true, brancasLongo: true, pretasCurto: true, pretasLongo: true },
    enPassant: null,
    semProgresso: 0,
    numeroDoLance: 1,
  };
}

/** Lê uma posição no formato FEN (usado nos testes). */
export function deFEN(fen: string): Posicao {
  const [pecas, vez, roques = '-', ep = '-', meio = '0', numero = '1'] = fen.split(' ');
  const letras: Record<string, Tipo> = { p: 'peao', r: 'torre', n: 'cavalo', b: 'bispo', q: 'dama', k: 'rei' };
  const casas: Casa[] = [];

  for (const c of pecas.replaceAll('/', '')) {
    if (/\d/.test(c)) casas.push(...Array<null>(Number(c)).fill(null));
    else casas.push(PECAS[c === c.toLowerCase() ? 'pretas' : 'brancas'][letras[c.toLowerCase()]]);
  }

  return {
    casas,
    turno: vez === 'w' ? 'brancas' : 'pretas',
    roques: {
      ...SEM_ROQUES,
      brancasCurto: roques.includes('K'),
      brancasLongo: roques.includes('Q'),
      pretasCurto: roques.includes('k'),
      pretasLongo: roques.includes('q'),
    },
    enPassant: ep === '-' ? null : (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]),
    semProgresso: Number(meio),
    numeroDoLance: Number(numero),
  };
}

type Passo = [number, number]; // [linhas, colunas]
const RETAS: Passo[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAGONAIS: Passo[] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const SALTOS: Passo[] = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const TODAS = [...RETAS, ...DIAGONAIS];

function deslocar(origem: number, [dl, dc]: Passo): number | null {
  const linha = Math.floor(origem / 8) + dl;
  const coluna = (origem % 8) + dc;
  return linha >= 0 && linha < 8 && coluna >= 0 && coluna < 8 ? linha * 8 + coluna : null;
}

/** A casa está sendo atacada por alguma peça da cor indicada? */
export function casaAtacada(casas: Casa[], alvo: number, por: Turno): boolean {
  const pecas = PECAS[por];
  const tem = (passo: Passo, peca: string) => {
    const i = deslocar(alvo, passo);
    return i !== null && casas[i] === peca;
  };

  // Peão: olha "para trás" a partir do alvo.
  const linhaDoPeao = por === 'brancas' ? 1 : -1;
  if (tem([linhaDoPeao, -1], pecas.peao) || tem([linhaDoPeao, 1], pecas.peao)) return true;
  if (SALTOS.some((p) => tem(p, pecas.cavalo))) return true;
  if (TODAS.some((p) => tem(p, pecas.rei))) return true;

  const emLinha = (direcoes: Passo[], tipo: Tipo) =>
    direcoes.some((passo) => {
      for (let i = deslocar(alvo, passo); i !== null; i = deslocar(i, passo)) {
        if (casas[i]) return casas[i] === pecas[tipo] || casas[i] === pecas.dama;
      }
      return false;
    });

  return emLinha(RETAS, 'torre') || emLinha(DIAGONAIS, 'bispo');
}

export function emXeque(casas: Casa[], cor: Turno): boolean {
  const rei = casas.indexOf(PECAS[cor].rei);
  return rei >= 0 && casaAtacada(casas, rei, adversario(cor));
}

/** Movimentos que a peça faz, ainda sem conferir se o próprio rei fica em xeque. */
function movimentosDaPeca(pos: Posicao, origem: number): Lance[] {
  const { casas, turno } = pos;
  const tipo = tipoDaPeca(casas[origem]);
  if (!tipo || corDaPeca(casas[origem]) !== turno) return [];

  const lances: Lance[] = [];
  const inimiga = (i: number) => corDaPeca(casas[i]) === adversario(turno);
  const somar = (destino: number, especial?: Especial) => lances.push({ origem, destino, especial });

  if (tipo === 'peao') {
    const sentido = turno === 'brancas' ? -1 : 1;
    const linhaInicial = turno === 'brancas' ? 6 : 1;
    const chegar = (destino: number) => {
      if (destino < 8 || destino >= 56) {
        for (const promocao of ['dama', 'torre', 'bispo', 'cavalo'] as const) {
          lances.push({ origem, destino, promocao });
        }
      } else somar(destino);
    };

    const uma = deslocar(origem, [sentido, 0]);
    if (uma !== null && !casas[uma]) {
      chegar(uma);
      const duas = deslocar(origem, [sentido * 2, 0]);
      if (Math.floor(origem / 8) === linhaInicial && duas !== null && !casas[duas]) somar(duas, 'duplo');
    }

    for (const dc of [-1, 1]) {
      const destino = deslocar(origem, [sentido, dc]);
      if (destino === null) continue;
      if (inimiga(destino)) chegar(destino);
      else if (destino === pos.enPassant) somar(destino, 'enPassant');
    }

    return lances;
  }

  const deslizam = tipo === 'torre' || tipo === 'bispo' || tipo === 'dama';
  const direcoes = tipo === 'torre' ? RETAS : tipo === 'bispo' ? DIAGONAIS : tipo === 'cavalo' ? SALTOS : TODAS;

  for (const passo of direcoes) {
    for (let i = deslocar(origem, passo); i !== null; i = deslocar(i, passo)) {
      if (corDaPeca(casas[i]) === turno) break;
      somar(i);
      if (casas[i] || !deslizam) break;
    }
  }

  // Roque: rei e torre nas casas iniciais, caminho livre e rei sem passar por casa atacada.
  const casaDoRei = turno === 'brancas' ? 60 : 4;
  if (tipo === 'rei' && origem === casaDoRei) {
    const outro = adversario(turno);
    const livre = (...indices: number[]) => indices.every((i) => !casas[i]);
    const segura = (...indices: number[]) => indices.every((i) => !casaAtacada(casas, i, outro));
    const torre = PECAS[turno].torre;
    const curto = turno === 'brancas' ? pos.roques.brancasCurto : pos.roques.pretasCurto;
    const longo = turno === 'brancas' ? pos.roques.brancasLongo : pos.roques.pretasLongo;

    if (curto && casas[origem + 3] === torre && livre(origem + 1, origem + 2) && segura(origem, origem + 1, origem + 2)) {
      somar(origem + 2, 'roqueCurto');
    }
    if (longo && casas[origem - 4] === torre && livre(origem - 1, origem - 2, origem - 3) && segura(origem, origem - 1, origem - 2)) {
      somar(origem - 2, 'roqueLongo');
    }
  }

  return lances;
}

/** Aplica o lance e devolve a nova posição (a antiga não muda). */
export function aplicarLance(pos: Posicao, lance: Lance): Posicao {
  const { origem, destino, promocao, especial } = lance;
  const casas = [...pos.casas];
  const peca = casas[origem]!;
  const capturou = casas[destino] !== null || especial === 'enPassant';

  casas[destino] = promocao ? PECAS[pos.turno][promocao] : peca;
  casas[origem] = null;

  if (especial === 'enPassant') casas[destino + (pos.turno === 'brancas' ? 8 : -8)] = null;
  if (especial === 'roqueCurto') [casas[destino - 1], casas[destino + 1]] = [casas[destino + 1], null];
  if (especial === 'roqueLongo') [casas[destino + 1], casas[destino - 2]] = [casas[destino - 2], null];

  // Mexer no rei ou na torre (ou capturar a torre) tira o direito de rocar daquele lado.
  const tocou = (i: number) => origem === i || destino === i;
  const roques: Roques = {
    brancasCurto: pos.roques.brancasCurto && !tocou(60) && !tocou(63),
    brancasLongo: pos.roques.brancasLongo && !tocou(60) && !tocou(56),
    pretasCurto: pos.roques.pretasCurto && !tocou(4) && !tocou(7),
    pretasLongo: pos.roques.pretasLongo && !tocou(4) && !tocou(0),
  };

  return {
    casas,
    turno: adversario(pos.turno),
    roques,
    enPassant: especial === 'duplo' ? (origem + destino) / 2 : null,
    semProgresso: capturou || tipoDaPeca(peca) === 'peao' ? 0 : pos.semProgresso + 1,
    numeroDoLance: pos.numeroDoLance + (pos.turno === 'pretas' ? 1 : 0),
  };
}

/** Todos os lances permitidos (ou só os da casa de origem). */
export function lancesLegais(pos: Posicao, origem?: number): Lance[] {
  const origens = origem === undefined ? [...pos.casas.keys()] : [origem];

  return origens
    .flatMap((i) => movimentosDaPeca(pos, i))
    .filter((lance) => !emXeque(aplicarLance(pos, lance).casas, pos.turno));
}

/** Identifica a posição para a regra da repetição. */
export function chaveDaPosicao(pos: Posicao): string {
  const casas = pos.casas.map((c) => c ?? '.').join('');
  const roques = Object.values(pos.roques).map(Number).join('');
  // O en passant só diferencia a posição se a captura for mesmo possível.
  const ep = pos.enPassant !== null && lancesLegais(pos).some((l) => l.especial === 'enPassant') ? pos.enPassant : '-';
  return `${casas} ${pos.turno} ${roques} ${ep}`;
}

function materialInsuficiente(casas: Casa[]): boolean {
  const sobram = casas.flatMap((peca, i) =>
    peca && tipoDaPeca(peca) !== 'rei' ? [{ tipo: tipoDaPeca(peca)!, corDaCasa: (Math.floor(i / 8) + (i % 8)) % 2 }] : [],
  );

  if (sobram.length === 0) return true;
  if (sobram.length === 1) return sobram[0].tipo === 'bispo' || sobram[0].tipo === 'cavalo';
  // Só bispos, todos na mesma cor de casa: ninguém consegue dar mate.
  return sobram.every((p) => p.tipo === 'bispo' && p.corDaCasa === sobram[0].corDaCasa);
}

/** `chaves` são as posições já vistas na partida, incluindo a atual. */
export function situacao(pos: Posicao, chaves: string[] = []): Situacao {
  const xeque = emXeque(pos.casas, pos.turno);

  if (lancesLegais(pos).length === 0) return xeque ? 'xeque-mate' : 'afogamento';
  if (materialInsuficiente(pos.casas)) return 'empate-material';
  if (pos.semProgresso >= 100) return 'empate-50-lances';
  if (chaves.length > 0 && chaves.filter((c) => c === chaves.at(-1)).length >= 3) return 'empate-repeticao';

  return xeque ? 'xeque' : 'jogando';
}

export const acabou = (s: Situacao): boolean => s !== 'jogando' && s !== 'xeque';

const LETRAS: Record<Tipo, string> = { peao: '', torre: 'T', cavalo: 'C', bispo: 'B', dama: 'D', rei: 'R' };

/** Notação algébrica em português (Cf3, exd5, O-O, e8=D#). */
export function notacao(pos: Posicao, lance: Lance): string {
  const depois = aplicarLance(pos, lance);
  const sufixo = emXeque(depois.casas, depois.turno) ? (lancesLegais(depois).length ? '+' : '#') : '';

  if (lance.especial === 'roqueCurto') return 'O-O' + sufixo;
  if (lance.especial === 'roqueLongo') return 'O-O-O' + sufixo;

  const tipo = tipoDaPeca(pos.casas[lance.origem])!;
  const captura = pos.casas[lance.destino] !== null || lance.especial === 'enPassant';
  let inicio = LETRAS[tipo];

  if (tipo === 'peao') {
    if (captura) inicio = nomeDaCasa(lance.origem)[0];
  } else {
    // Duas peças iguais podem ir à mesma casa: indica de qual delas saiu.
    const rivais = lancesLegais(pos).filter(
      (l) => l.destino === lance.destino && l.origem !== lance.origem && pos.casas[l.origem] === pos.casas[lance.origem],
    );
    if (rivais.length) {
      const [coluna, linha] = nomeDaCasa(lance.origem);
      if (rivais.every((l) => l.origem % 8 !== lance.origem % 8)) inicio += coluna;
      else if (rivais.every((l) => nomeDaCasa(l.origem)[1] !== linha)) inicio += linha;
      else inicio += coluna + linha;
    }
  }

  const promocao = lance.promocao ? '=' + LETRAS[lance.promocao] : '';
  return inicio + (captura ? 'x' : '') + nomeDaCasa(lance.destino) + promocao + sufixo;
}
