// Os pontos do quiz (6.118, escolha da PLANEJAMENTO): o acerto vale de 1000 (na hora) a 500 (no fim do tempo); erro e sem resposta, 0; cada terceiro acerto seguido soma 200 ("linha pressurizada").
export const BONUS_DA_LINHA = 200;

export function pontosDoAcerto(ms: number, tempoSegundos: number): number {
  const gasto = Math.min(Math.max(ms / (tempoSegundos * 1000), 0), 1);
  return Math.round(1000 * (1 - 0.5 * gasto));
}

export const bonusDaSequencia = (sequencia: number): number => (sequencia > 0 && sequencia % 3 === 0 ? BONUS_DA_LINHA : 0);

/** O máximo que um jogador faz num baralho de `cartoes` perguntas. */
export const tetoDoBaralho = (cartoes: number): number => cartoes * 1000 + Math.floor(cartoes / 3) * BONUS_DA_LINHA;
