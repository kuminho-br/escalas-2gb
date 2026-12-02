import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { EdicaoEscala, Escala, LinhaEscala, VinculosDaEscala } from 'contratos';
import { pedir } from './cliente';

/** `mes` (6.98.6): a lista como vale naquele mês (que adaptação encobre a origem); sem ele, a de hoje. */
export const consultaEscalas = (unidadeId: string, mes?: string) =>
  queryOptions({ queryKey: mes ? ['escalas', unidadeId, mes] : ['escalas', unidadeId], queryFn: () => pedir<LinhaEscala[]>('GET', `/api/unidades/${unidadeId}/escalas${mes ? `?mes=${mes}` : ''}`) });
/** 6.98.5: a ficha se lê pela unidade de trabalho (a de uma unidade de cima abre só para leitura). */
export const consultaEscala = (id: string, unidadeId: string) =>
  queryOptions({ queryKey: ['escala', id, unidadeId], queryFn: () => pedir<Escala>('GET', `/api/escalas/${id}?unidade=${unidadeId}`) });

export const criarEscala = (unidadeId: string, nome: string) => pedir<Escala>('POST', `/api/unidades/${unidadeId}/escalas`, { nome });
export const editarEscala = (id: string, d: EdicaoEscala) => pedir<Escala>('PATCH', `/api/escalas/${id}`, d);
export const mudarSituacaoEscala = (id: string, ativa: boolean) => pedir<Escala>('POST', `/api/escalas/${id}/situacao`, { ativa });
export const salvarServicosDaEscala = (id: string, servicoIds: string[]) => pedir<Escala>('PUT', `/api/escalas/${id}/servicos`, { servicoIds });
export const salvarVinculos = (id: string, mes: string, d: VinculosDaEscala) => pedir<Escala>('PUT', `/api/escalas/${id}/vinculos/${mes}`, d);

/** O gestor decide se a escala monta os blocos do dia no voluntariado. */
export const marcarBlocosDoVoluntariado = (id: string, montaBlocos: boolean) => pedir<Escala>('PATCH', `/api/escalas/${id}/blocos-do-voluntariado`, { montaBlocos });

export function atualizarEscalas(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['escalas'] });
  void queryClient.invalidateQueries({ queryKey: ['escala'] });
}
