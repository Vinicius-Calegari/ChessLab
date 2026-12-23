# ChessLab

Xadrez no navegador, feito com React, TypeScript e Vite.

**Jogar:** https://vinicius-calegari.github.io/ChessLab/

## O que dá para fazer

- Jogar contra o computador em três níveis (Fácil, Médio e Difícil) ou com outra pessoa no mesmo aparelho
- Todas as regras: xeque, xeque-mate, afogamento, roque, en passant, promoção, 50 lances, repetição e falta de material
- Elo que sobe e desce conforme o resultado contra o computador
- Lista de lances em notação portuguesa, peças capturadas, desfazer, girar o tabuleiro e desistir
- A partida fica salva no navegador

## Animações

- **2D:** arraste as peças ou clique; cada uma captura do seu jeito e a capturada se parte em cacos; no xeque-mate o rei tomba
- **Claro e 3D por padrão:** o modo escuro e o tabuleiro 2D ficam a um clique, e a escolha é lembrada
- **3D:** tabuleiro e peças gerados por código com Three.js, câmera que se aproxima das capturas e do mate, e dá para girar arrastando
- Setas e casas marcadas com o botão direito (no 2D)
- Sons feitos na hora, sem arquivos de áudio
- Quem pede menos movimento no sistema joga sem as animações

## Como está organizado

| Arquivo | O que faz |
| --- | --- |
| `src/xadrez/regras.ts` | Regras do jogo, sem React |
| `src/xadrez/computador.ts` | Adversário: minimax com poda alfa-beta |
| `src/usePartida.ts` | Estado da partida, Elo e armazenamento |
| `src/componentes/` | Tabuleiro, peças em SVG e a camada animada do 2D |
| `src/animacao/` | O que cada lance anima, os efeitos e os sons |
| `src/tres/` | A cena 3D: peças, madeira, câmera e física dos cacos |
| `src/computador.worker.ts` | Faz o computador pensar sem travar a tela |

## Testes

As regras são conferidas por contagem de lances (*perft*) em posições conhecidas, mais de 400 mil lances no total.

```bash
npm install
npm test
npm run dev
```

## Limites

- O computador procura poucos lances à frente: serve para treinar, não para desafiar jogador forte.
- O Elo é local, só para acompanhar a própria evolução no jogo. Não é um Elo oficial.
- Ainda não há partida pela internet.
