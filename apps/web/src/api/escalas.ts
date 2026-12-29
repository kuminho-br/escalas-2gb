import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { EdicaoEscala, Escala, LinhaEscala, PapelNaRodada, VinculosDaEscala } from 'contratos';
import { pedir } from './cliente';

/** `mes` (6.98.6): a lista como vale naquele mês (que adaptação encobre a origem); sem ele, a de hoje. */
export const consultaEscalas = (unidadeId: string, mes?: string) =>
  queryOptions({ queryKey: mes ? ['escalas', unidadeId, mes] : ['escalas', unidadeId], queryFn: () => pedir<LinhaEscala[]>('GET', `/api/unidades/${unidadeId}/escalas${mes ? `?mes=${mes}` : ''}`) });
/** 6.322: a lista da tela Escalas: com as escalas herdadas que a unidade desligou (o "Mostrar desativadas"), cada uma com o campo `desligada`. Fica sob `['escalas']`: desligar ou religar a refaz. */
export const consultaEscalasComDesligadas = (unidadeId: string) =>
  queryOptions({ queryKey: ['escalas', unidadeId, 'com-desligadas'], queryFn: () => pedir<LinhaEscala[]>('GET', `/api/unidades/${unidadeId}/escalas?comDesligadas=1`) });
/** 6.98.5: a ficha se lê pela unidade de trabalho (a de uma unidade de cima abre só para leitura). */
export const consultaEscala = (id: string, unidadeId: string) =>
  queryOptions({ queryKey: ['escala', id, unidadeId], queryFn: () => pedir<Escala>('GET', `/api/escalas/${id}?unidade=${unidadeId}`) });

export const criarEscala = (unidadeId: string, nome: string) => pedir<Escala>('POST', `/api/unidades/${unidadeId}/escalas`, { nome });
export const editarEscala = (id: string, d: EdicaoEscala) => pedir<Escala>('PATCH', `/api/escalas/${id}`, d);
export const mudarSituacaoEscala = (id: string, ativa: boolean) => pedir<Escala>('POST', `/api/escalas/${id}/situacao`, { ativa });
export const salvarServicosDaEscala = (id: string, servicoIds: string[], papeis?: Record<string, PapelNaRodada>) =>
  pedir<Escala>('PUT', `/api/escalas/${id}/servicos`, { servicoIds, ...(papeis ? { papeis } : {}) });
export const salvarVinculos = (id: string, mes: string, d: VinculosDaEscala) => pedir<Escala>('PUT', `/api/escalas/${id}/vinculos/${mes}`, d);

/** 6.236: o gestor da unidade decide se a escala (dela ou herdada) monta os blocos do dia no voluntariado, só para a unidade. */
export const marcarBlocosDaUnidade = (unidadeId: string, escalaId: string, montaBlocos: boolean) =>
  pedir<LinhaEscala>('PATCH', `/api/unidades/${unidadeId}/escalas/${escalaId}/blocos-do-voluntariado`, { montaBlocos });

/** 6.322: desliga, só para a unidade (e as de baixo), uma escala herdada a partir de um mês (aaaa-mm); religar tira o desligamento dali em diante. Quem chama refaz as listas (`atualizarEscalas`). */
export const desligarEscala = (unidadeId: string, id: string, aPartirDe: string) => pedir<LinhaEscala>('POST', `/api/unidades/${unidadeId}/escalas/${id}/desligar`, { aPartirDe });
export const religarEscala = (unidadeId: string, id: string, aPartirDe: string) => pedir<LinhaEscala>('POST', `/api/unidades/${unidadeId}/escalas/${id}/religar`, { aPartirDe });

export function atualizarEscalas(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['escalas'] });
  void queryClient.invalidateQueries({ queryKey: ['escala'] });
}
