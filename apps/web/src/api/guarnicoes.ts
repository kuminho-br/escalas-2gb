import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { EdicaoGuarnicao, FichaGuarnicao, Funcao, LinhaGuarnicao, NovaGuarnicao, SituacaoGuarnicao, VersaoGuarnicao } from 'contratos';
import { pedir } from './cliente';

export const consultaGuarnicoes = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['guarnicoes', unidadeId, mes], queryFn: () => pedir<LinhaGuarnicao[]>('GET', `/api/unidades/${unidadeId}/guarnicoes?mes=${mes}`) });

/** 6.98.5: a ficha se lê pela unidade de trabalho (a de uma unidade de cima abre só para leitura). */
export const consultaGuarnicao = (id: string, unidadeId: string) =>
  queryOptions({ queryKey: ['guarnicao', id, unidadeId], queryFn: () => pedir<FichaGuarnicao>('GET', `/api/guarnicoes/${id}?unidade=${unidadeId}`) });

export const consultaFuncoes = (unidadeId: string) =>
  queryOptions({ queryKey: ['funcoes', unidadeId], queryFn: () => pedir<Funcao[]>('GET', `/api/unidades/${unidadeId}/funcoes`), staleTime: 300_000 });

export const criarGuarnicao = (unidadeId: string, d: NovaGuarnicao) => pedir<FichaGuarnicao>('POST', `/api/unidades/${unidadeId}/guarnicoes`, d);
export const editarGuarnicao = (id: string, d: EdicaoGuarnicao) => pedir<FichaGuarnicao>('PATCH', `/api/guarnicoes/${id}`, d);
export const salvarVersao = (id: string, mes: string, v: VersaoGuarnicao) => pedir<FichaGuarnicao>('PUT', `/api/guarnicoes/${id}/versoes/${mes}`, v);
export const mudarSituacao = (id: string, d: SituacaoGuarnicao) => pedir<FichaGuarnicao>('POST', `/api/guarnicoes/${id}/situacao`, d);
/** As marcas das ocorrências (6.210.1) só vão quando mudam: sem vir, ficam como estão. */
export const renomearFuncao = (id: string, nome: string, marcas: { despachaOcorrencias?: boolean; chefeDaGuarnicao?: boolean } = {}) => pedir<Funcao>('PATCH', `/api/funcoes/${id}`, { nome, ...marcas });
export const criarFuncao = (unidadeId: string, nome: string) => pedir<Funcao>('POST', `/api/unidades/${unidadeId}/funcoes`, { nome });

/** Depois de gravar: lista, funções (a importação cria) e fichas abertas voltam a buscar. */
export function atualizarGuarnicoes(queryClient: QueryClient, id?: string) {
  void queryClient.invalidateQueries({ queryKey: ['guarnicoes'] });
  void queryClient.invalidateQueries({ queryKey: ['funcoes'] });
  void queryClient.invalidateQueries({ queryKey: id ? ['guarnicao', id] : ['guarnicao'] });
}
