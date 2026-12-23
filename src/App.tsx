
import { useState } from 'react';
import './App.css';

type Casa = string | null;
type Turno = 'brancas' | 'pretas';

const pecasBrancas = ['♙', '♖', '♘', '♗', '♕', '♔'];
const pecasPretas = ['♟', '♜', '♞', '♝', '♛', '♚'];

function CriarTabuleiro(): Casa[] {
  const novasCasas: Casa[] = Array(64).fill(null);

  // Peças pretas
  const linhaPreta = ['♜', '♞', '♝', '♛', '♚', '♝', '♞', '♜'];

  for (let i = 0; i < 8; i++) {
    novasCasas[i] = linhaPreta[i];
    novasCasas[i + 8] = '♟';
  }

  // Peças brancas
  const linhaBranca = ['♖', '♘', '♗', '♕', '♔', '♗', '♘', '♖'];

  for (let i = 0; i < 8; i++) {
    novasCasas[i + 48] = '♙';
    novasCasas[i + 56] = linhaBranca[i];
  }

  return novasCasas;
}

function App() {
  const [count, setCount] = useState(1000);

  const [casas, setCasas] = useState<Casa[]>(CriarTabuleiro);

  const [casaSelecionada, setCasaSelecionada] =
    useState<number | null>(null);

  const [turno, setTurno] = useState<Turno>('brancas');

  const [ultimaJogada, setUltimaJogada] =
    useState<{ origem: number; destino: number } | null>(null);

  function ehPecaBranca(peca: Casa): boolean {
    return peca !== null && pecasBrancas.includes(peca);
  }

  function ehPecaPreta(peca: Casa): boolean {
    return peca !== null && pecasPretas.includes(peca);
  }

  function pecaDoTurno(peca: Casa): boolean {
    if (peca === null) return false;

    if (turno === 'brancas') {
      return ehPecaBranca(peca);
    }

    return ehPecaPreta(peca);
  }

  function movimentoValido(
    origem: number,
    destino: number
  ): boolean {
    if (
      origem < 0 ||
      origem >= 64 ||
      destino < 0 ||
      destino >= 64 ||
      origem === destino
    ) {
      return false;
    }

    const peca = casas[origem];
    const alvo = casas[destino];

    if (peca === null) return false;

    // Impede movimentar peças fora do turno
    if (!pecaDoTurno(peca)) return false;

    // Não permite capturar o próprio time
    if (
      (ehPecaBranca(peca) && ehPecaBranca(alvo)) ||
      (ehPecaPreta(peca) && ehPecaPreta(alvo))
    ) {
      return false;
    }

    const colunaOrigem = origem % 8;
    const colunaDestino = destino % 8;

    const diferencaColunas =
      Math.abs(colunaDestino - colunaOrigem);

    // PEÃO BRANCO
    if (peca === '♙') {
      const avancarUma =
        destino === origem - 8 &&
        alvo === null;

      const avancarDuas =
        origem >= 48 &&
        origem <= 55 &&
        destino === origem - 16 &&
        casas[origem - 8] === null &&
        alvo === null;

      const capturar =
        (destino === origem - 9 ||
          destino === origem - 7) &&
        diferencaColunas === 1 &&
        ehPecaPreta(alvo) &&
        alvo !== '♚';

      return avancarUma || avancarDuas || capturar;
    }

    // PEÃO PRETO
    if (peca === '♟') {
      const avancarUma =
        destino === origem + 8 &&
        alvo === null;

      const avancarDuas =
        origem >= 8 &&
        origem <= 15 &&
        destino === origem + 16 &&
        casas[origem + 8] === null &&
        alvo === null;

      const capturar =
        (destino === origem + 7 ||
          destino === origem + 9) &&
        diferencaColunas === 1 &&
        ehPecaBranca(alvo) &&
        alvo !== '♔';

      return avancarUma || avancarDuas || capturar;
    }

    // Demais peças ainda não possuem movimentação
    return false;
  }

  function clicarCasa(index: number) {
    const pecaClicada = casas[index];

    // Primeiro tenta realizar um movimento ou captura
    if (
      casaSelecionada !== null &&
      movimentoValido(casaSelecionada, index)
    ) {
      const novasCasas = [...casas];

      // Guarda a peça que está se movimentando
      const pecaMovida = novasCasas[casaSelecionada];

      // Remove a peça da origem
      novasCasas[casaSelecionada] = null;

      // Substitui a peça capturada, se houver
      novasCasas[index] = pecaMovida;

      setCasas(novasCasas);

      setUltimaJogada({
        origem: casaSelecionada,
        destino: index
      });

      setCasaSelecionada(null);

      // Alterna a vez
      setTurno((turnoAtual) =>
        turnoAtual === 'brancas' ? 'pretas' : 'brancas'
      );

      return;
    }

    // Só permite selecionar peças do jogador atual
    if (pecaDoTurno(pecaClicada)) {
      setCasaSelecionada(
        casaSelecionada === index ? null : index
      );

      return;
    }

    // Clicar em uma casa vazia ou peça adversária
    // sem movimento válido remove a seleção
    setCasaSelecionada(null);
  }

  function reiniciarPartida() {
    setCasas(CriarTabuleiro());
    setCasaSelecionada(null);
    setTurno('brancas');
    setUltimaJogada(null);
  }

  return (
    <>
      <h1>Bem-vindo ao ChessLab!</h1>

      <div className="botoes conteiner-botoes">
        <button
          style={{
            color: 'green',
            boxShadow: '2px 2px 4px green',
            borderColor: 'green'
          }}
          onClick={() => setCount((prev) => prev + 20)}
        >
          Clique aqui Para aumentar o contador.
        </button>

        <button
          style={{
            color: 'red',
            boxShadow: '2px 2px 4px red',
            borderColor: 'red'
          }}
          onClick={() =>
            setCount((prev) => Math.max(0, prev - 15))
          }
          disabled={count <= 0}
        >
          Clique aqui Para diminuir o contador
        </button>

        <button onClick={() => setCount(0)}>
          Clique pra zerar o contador.
        </button>
      </div>

      <h2 className="h2">SEU Elo é {count}</h2>

      <div className="conteiner">
        <div className="painel-partida">
          <h2 className="indicador-turno">
            Vez das {turno === 'brancas' ? 'Brancas ♙' : 'Pretas ♟'}
          </h2>

          <button
            className="botao-reiniciar"
            onClick={reiniciarPartida}
          >
            Reiniciar partida
          </button>
        </div>

        <div className="tabuleiro">
          {casas.map((peca, index) => {
            const ehBranca = ehPecaBranca(peca);

            const estaSelecionada =
              casaSelecionada === index;

            const podeMover =
              casaSelecionada !== null &&
              movimentoValido(casaSelecionada, index);

            const podeCapturar =
              podeMover && peca !== null;

            const casaVaziaDisponivel =
              podeMover && peca === null;

            const ultimaCasa =
              ultimaJogada !== null &&
              (ultimaJogada.origem === index ||
                ultimaJogada.destino === index);

            const corCasa =
              (Math.floor(index / 8) + (index % 8)) % 2 === 0
                ? 'branco'
                : 'preto';

            return (
              <div
                key={index}
                className={`casa ${corCasa} ${
                  estaSelecionada ? 'selecionada' : ''
                } ${
                  casaVaziaDisponivel
                    ? 'movimento-possivel'
                    : ''
                } ${
                  podeCapturar ? 'captura-possivel' : ''
                } ${
                  ultimaCasa ? 'ultima-jogada' : ''
                }`}
                onClick={() => clicarCasa(index)}
              >
                {peca !== null && (
                  <span
                    className={`peca ${
                      ehBranca ? 'peca-branca' : 'peca-preta'
                    } ${
                      estaSelecionada ? 'peca-selecionada' : ''
                    }`}
                  >
                    {peca}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <p>
          Casa selecionada:{' '}
          {casaSelecionada ?? 'nenhuma'}
        </p>

        <p className="legenda">
          Verde: movimento disponível | Vermelho: captura possível
        </p>
      </div>
    </>
  );
}

export default App;
