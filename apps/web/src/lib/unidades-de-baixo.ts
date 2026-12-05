// "Unidades subordinadas" na Grade geral (6.111; o nome, 6.121): o navegador lembra, por unidade, se está ligado e como agrupa.
import type { AgrupamentoDaGrade } from 'contratos';

/** `ligado` e o último agrupamento escolhido (o padrão é por unidade). */
export type UnidadesDeBaixo = { ligado: boolean; agrupar: AgrupamentoDaGrade };

const PADRAO: UnidadesDeBaixo = { ligado: false, agrupar: 'unidade' };
const chave = (unidadeId: string) => `grade-unidades-de-baixo:${unidadeId}`;

export function lerUnidadesDeBaixo(unidadeId: string): UnidadesDeBaixo {
  try {
    const g = JSON.parse(localStorage.getItem(chave(unidadeId)) ?? 'null') as Partial<UnidadesDeBaixo> | null;
    return g ? { ligado: g.ligado === true, agrupar: g.agrupar === 'equipe' ? 'equipe' : 'unidade' } : PADRAO;
  } catch {
    // sem armazenamento (janela privada) ou com um valor estranho: o padrão
    return PADRAO;
  }
}

export function guardarUnidadesDeBaixo(unidadeId: string, valor: UnidadesDeBaixo): void {
  try {
    localStorage.setItem(chave(unidadeId), JSON.stringify(valor));
  } catch {
    // sem armazenamento: a escolha vale só enquanto a tela está aberta
  }
}
