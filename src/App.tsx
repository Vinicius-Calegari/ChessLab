import { useLayoutEffect, useState } from 'react';
import './App.css';
import { usePartida } from './usePartida.ts';
import type { Config } from './usePartida.ts';
import { Tabuleiro } from './componentes/Tabuleiro.tsx';
import { Peca } from './componentes/Peca.tsx';
import { NIVEIS, VALOR } from './xadrez/computador.ts';
import type { Nivel } from './xadrez/computador.ts';
import { adversario, corDaPeca, tipoDaPeca } from './xadrez/regras.ts';
import { duracaoDoLance, montar } from './animacao/pecas.ts';
import { ligarSom, somLigado } from './animacao/som.ts';
import type { Situacao, Turno } from './xadrez/regras.ts';
import { temWebGL } from './webgl.ts';

const NOME: Record<Turno, string> = { brancas: 'brancas', pretas: 'pretas' };

const EMPATES: Partial<Record<Situacao, string>> = {
  afogamento: 'Empate por afogamento',
  'empate-50-lances': 'Empate pela regra dos 50 lances',
  'empate-repeticao': 'Empate por repetição',
  'empate-material': 'Empate: falta material para o mate',
};

function lembrado(chave: string) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function lembrar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: a escolha vale só enquanto a página está aberta.
  }
}

/** Botões lado a lado em que só um fica marcado. */
function Escolha<T extends string>(props: { rotulo: string; valor: T; opcoes: [T, string][]; aoMudar: (v: T) => void }) {
  return (
    <fieldset className="escolha">
      <legend>{props.rotulo}</legend>
      {props.opcoes.map(([valor, texto]) => (
        <button key={valor} type="button" aria-pressed={props.valor === valor} onClick={() => props.valor !== valor && props.aoMudar(valor)}>
          {texto}
        </button>
      ))}
    </fieldset>
  );
}

function App() {
  // 3D por padrão; quem escolheu 2D, ou não tem WebGL, continua no 2D.
  const [tres, setTres] = useState(() => lembrado('chesslab-vista') !== '2d' && temWebGL());
  const [escuro, setEscuro] = useState(() => lembrado('chesslab-tema') === 'escuro');
  const partida = usePartida(tres);
  const { config, lances, posicao, estado, fim, vencedor, escritos, contraComputador } = partida;
  const [girado, setGirado] = useState(false);
  const [fechado, setFechado] = useState(-1);
  const [cinema, setCinema] = useState(() => lembrado('chesslab-cinema') !== 'nao');
  const [som, setSom] = useState(somLigado);

  useLayoutEffect(() => {
    document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#14161a' : '#f4f4f2');
  }, [escuro]);

  // O cartão de fim espera a animação do último lance (no mate, a queda do rei).
  const demora =
    vencedor && partida.desistiu === null ? (tres ? 5.2 : duracaoDoLance(montar(lances).evento) + 1.6) : tres ? 1.8 : 1;

  const corDeBaixo: Turno = contraComputador ? config.cor : 'brancas';
  const invertido = (corDeBaixo === 'pretas') !== girado;
  const emBaixo: Turno = invertido ? 'pretas' : 'brancas';
  const emAndamento = lances.length > 0 && !fim;

  function recomecar(mudanca: Partial<Config> = {}) {
    if (emAndamento && !window.confirm('Descartar a partida atual? O Elo não muda.')) return;
    setFechado(-1);
    partida.novaPartida(mudanca);
  }

  const resultado = vencedor
    ? contraComputador
      ? vencedor === config.cor ? 'Você venceu' : 'O computador venceu'
      : `Vitória das ${NOME[vencedor]}`
    : (EMPATES[estado] ?? '');
  const motivo = vencedor ? (estado === 'xeque-mate' ? 'Xeque-mate' : 'Desistência') : '';

  const status = fim
    ? resultado
    : partida.vezDoComputador
      ? 'Computador pensando…'
      : `${estado === 'xeque' ? 'Xeque! ' : ''}Vez das ${NOME[posicao.turno]}`;

  // Vantagem de material: soma o valor das peças de cada lado no tabuleiro.
  const pontos = (cor: Turno) =>
    posicao.casas.reduce((n, p) => n + (corDaPeca(p) === cor ? VALOR[tipoDaPeca(p)!] : 0), 0) / 100;

  function jogador(cor: Turno) {
    const nome = contraComputador
      ? cor === config.cor ? 'Você' : `Computador ${NIVEIS[config.nivel].nome.toLowerCase()}`
      : cor === 'brancas' ? 'Brancas' : 'Pretas';
    const elo = contraComputador ? (cor === config.cor ? partida.elo : NIVEIS[config.nivel].elo) : null;
    const capturou = partida.capturadas
      .filter((p) => corDaPeca(p) === adversario(cor))
      .sort((a, b) => VALOR[tipoDaPeca(a)!] - VALOR[tipoDaPeca(b)!]);
    const vantagem = Math.round(pontos(cor) - pontos(adversario(cor)));

    return (
      <div className={`jogador ${!fim && posicao.turno === cor ? 'da-vez' : ''}`}>
        <span className="nome">{nome}</span>
        {elo !== null && <span className="elo">{elo}</span>}
        <span className="capturadas" aria-label={`${capturou.length} peças capturadas`}>
          {capturou.map((p, i) => <Peca key={i} peca={p} />)}
          {vantagem > 0 && <span className="vantagem">+{vantagem}</span>}
        </span>
      </div>
    );
  }

  const linhas = [];
  for (let i = 0; i < escritos.length; i += 2) {
    linhas.push(
      <li key={i} value={i / 2 + 1}>
        <span>{escritos[i]}</span>
        <span>{escritos[i + 1]}</span>
      </li>,
    );
  }
  linhas.reverse(); // o lance mais novo fica em cima

  return (
    <main>
      <header>
        <h1>ChessLab</h1>
        <p className="meu-elo">
          Seu Elo <strong>{partida.elo}</strong>
          <button type="button" className="discreto" onClick={() => window.confirm('Voltar o Elo para 1000?') && partida.zerarElo()}>
            Zerar
          </button>
        </p>
      </header>

      <section className="jogo">
        {jogador(adversario(emBaixo))}
        <div className="area">
          <Tabuleiro
            posicao={posicao}
            lances={lances}
            desistiu={partida.desistiu}
            tres={tres}
            cinema={cinema}
            emXeque={estado === 'xeque' || estado === 'xeque-mate'}
            invertido={invertido}
            bloqueado={fim || partida.vezDoComputador}
            aoJogar={partida.jogar}
          />
          {fim && fechado !== lances.length && (
            <div className="sobreposto fim" style={{ animationDelay: `${demora}s` }} role="dialog" aria-label="Fim de partida">
              <p className="resultado">{resultado}</p>
              {motivo && <p>{motivo}</p>}
              {contraComputador && (
                <p>
                  {partida.variacao !== null
                    ? `Elo ${partida.variacao >= 0 ? '+' : ''}${partida.variacao}`
                    : 'Esta partida não valeu Elo'}
                </p>
              )}
              <button type="button" className="principal" onClick={() => recomecar()}>Jogar de novo</button>
              <button type="button" className="discreto" onClick={() => setFechado(lances.length)}>Ver o tabuleiro</button>
            </div>
          )}
        </div>
        {jogador(emBaixo)}
      </section>

      <aside>
        <p className="status" role="status">{status}</p>

        <Escolha
          rotulo="Tabuleiro"
          valor={tres ? '3d' : '2d'}
          opcoes={[['2d', '2D'], ['3d', '3D']]}
          aoMudar={(v) => {
            lembrar('chesslab-vista', v);
            setTres(v === '3d');
          }}
        />
        <div className="chaves">
          <button
            type="button"
            aria-pressed={som}
            onClick={() => {
              ligarSom(!som);
              setSom(!som);
            }}
          >
            Som
          </button>
          <button
            type="button"
            aria-pressed={escuro}
            onClick={() => {
              lembrar('chesslab-tema', escuro ? 'claro' : 'escuro');
              setEscuro(!escuro);
            }}
          >
            Modo escuro
          </button>
          {tres && (
            <button
              type="button"
              aria-pressed={cinema}
              onClick={() => {
                lembrar('chesslab-cinema', cinema ? 'nao' : 'sim');
                setCinema(!cinema);
              }}
            >
              Câmera de cinema
            </button>
          )}
        </div>

        <Escolha
          rotulo="Adversário"
          valor={config.modo}
          opcoes={[['computador', 'Computador'], ['dois', 'Dois jogadores']]}
          aoMudar={(modo) => recomecar({ modo })}
        />
        {contraComputador && (
          <>
            <Escolha
              rotulo="Nível"
              valor={config.nivel}
              opcoes={(Object.keys(NIVEIS) as Nivel[]).map((n) => [n, NIVEIS[n].nome])}
              aoMudar={(nivel) => recomecar({ nivel })}
            />
            <Escolha
              rotulo="Jogar de"
              valor={config.cor}
              opcoes={[['brancas', 'Brancas'], ['pretas', 'Pretas']]}
              aoMudar={(cor) => recomecar({ cor })}
            />
          </>
        )}

        <ol className="lances" aria-label="Lances da partida">
          {linhas.length ? linhas : <li className="vazio">Os lances aparecem aqui.</li>}
        </ol>

        <div className="acoes">
          <button type="button" className="principal" onClick={() => recomecar()}>Nova partida</button>
          <button type="button" onClick={partida.desfazer} disabled={!partida.podeDesfazer}>Desfazer</button>
          <button type="button" onClick={() => setGirado((g) => !g)}>Girar tabuleiro</button>
          <button type="button" onClick={() => window.confirm('Desistir desta partida?') && partida.desistir()} disabled={fim || lances.length < 2}>
            Desistir
          </button>
        </div>
        {contraComputador && partida.desfez && <p className="aviso">Você desfez um lance: esta partida não vale Elo.</p>}
      </aside>
    </main>
  );
}

export default App;
