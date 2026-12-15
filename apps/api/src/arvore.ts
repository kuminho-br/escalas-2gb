// A árvore de unidades como lista: cada unidade com a cadeia de siglas até a raiz, e a ordem da árvore (o pai antes dos filhos, e os irmãos pela
// sigla). O /api/eu e a consulta de militares usam a mesma ordem.
import type { UnidadeDeTrabalho } from 'contratos';

/** A ordem pela sigla da unidade, contando os números (a "2ª SB" antes da "10ª SB"). Toda lista de unidades ordenada pela sigla usa esta (6.206). */
export const porSigla = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
/** A ordem da árvore (a mãe antes das filhas, as irmãs pela sigla), pelas siglas do alto até a unidade. */
export function ordemDaArvore(x: string[], y: string[]): number {
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const n = porSigla(x[i]!, y[i]!);
    if (n) return n;
  }
  return x.length - y.length;
}
/** A ordem da árvore nas unidades de trabalho. */
export const porCaminho = (a: UnidadeDeTrabalho, b: UnidadeDeTrabalho) => ordemDaArvore(a.caminho, b.caminho);

export const COM_CAMINHO = `select u.id, u.sigla, u.tipo, u.mae_id, array(select a.sigla from unidade a where a.caminho @> u.caminho order by nlevel(a.caminho)) as caminho from unidade u`;
export type LinhaDaUnidade = { id: string; sigla: string; tipo: string; mae_id: string | null; caminho: string[] };
export const paraUnidade = (r: LinhaDaUnidade): UnidadeDeTrabalho => ({ id: r.id, sigla: r.sigla, caminho: r.caminho, nivel: r.caminho.length - 1, tipo: r.tipo, maeId: r.mae_id });

