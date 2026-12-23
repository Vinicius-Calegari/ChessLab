export const ELO_INICIAL = 1000;

/** Novo Elo depois de uma partida: 1 = vitória, 0.5 = empate, 0 = derrota. */
export function novoElo(meu: number, adversario: number, resultado: 0 | 0.5 | 1): number {
  const esperado = 1 / (1 + 10 ** ((adversario - meu) / 400));
  return Math.max(100, Math.round(meu + 32 * (resultado - esperado)));
}
