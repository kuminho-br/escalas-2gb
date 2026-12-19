/** Como a coluna PJES da Grade desenha uma linha (6.277, item 238). */
export type SituacaoDaBarraPjes = 'barra' | 'riscada' | 'vazia';

/**
 * A barra de PJES só aparece para quem tem o atributo Voluntário PJES (o do cadastro hoje, e não o de cada dia). Quem deixou de ser voluntário e tem PJES no mês mantém a barra e o número, riscados;
 * quem não é voluntário e não tirou nenhum fica com a célula vazia. O valor ausente (dado antigo em cache) conta como voluntário: a barra nunca some por engano.
 */
export function situacaoDaBarraPjes(l: { pjes: number; voluntarioPjes?: boolean }): SituacaoDaBarraPjes {
  if (l.voluntarioPjes !== false) return 'barra';
  return l.pjes > 0 ? 'riscada' : 'vazia';
}

/** A dica do risco: o que o risco quer dizer. */
export const dicaDoRisco = (pjes: number) => `Deixou de ser voluntário PJES; tirou ${pjes} no mês.`;
