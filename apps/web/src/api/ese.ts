import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { EdicaoItemDoEse, EquivalenciaDaUnidadeNaTela, FichaGuarnicao, ItemDoEse, NovoItemDoEse, Servico } from 'contratos';
import { pedir } from './cliente';

/** O catálogo do ESE (6.264.1): todos os itens, os desativados também. Todo nível de acesso lê; a tela do catálogo filtra o que mostra. */
export const consultaItensDoEse = queryOptions({ queryKey: ['ese-itens'], queryFn: () => pedir<ItemDoEse[]>('GET', '/api/ese/itens'), staleTime: 60_000 });

export const incluirItemDoEse = (d: NovoItemDoEse) => pedir<ItemDoEse>('POST', '/api/ese/itens', d);
export const editarItemDoEse = (id: string, d: EdicaoItemDoEse) => pedir<ItemDoEse>('PATCH', `/api/ese/itens/${id}`, d);

/** As equivalências: cada cadastro tem a sua rota (`PUT .../ese`). `null` tira a marca ("não vai ao ESE"). */
export const marcarServicoNoEse = (id: string, itemId: string | null) => pedir<Servico>('PUT', `/api/servicos/${id}/ese`, { itemId });
export const marcarTurnoNoEse = (id: string, itemId: string | null) => pedir<Servico>('PUT', `/api/turnos/${id}/ese`, { itemId });
export const marcarGuarnicaoNoEse = (id: string, itemId: string | null) => pedir<FichaGuarnicao>('PUT', `/api/guarnicoes/${id}/ese`, { itemId });
export const marcarFuncoesDaGuarnicaoNoEse = (id: string, funcoes: { funcaoId: string; eseFuncaoId: string | null }[]) => pedir<FichaGuarnicao>('PUT', `/api/guarnicoes/${id}/funcoes-ese`, { funcoes });
export const marcarUnidadeNoEse = (id: string, d: { omeId?: string | null; pontoBaseId?: string | null }) => pedir<EquivalenciaDaUnidadeNaTela>('PUT', `/api/unidades/${id}/ese`, d);

/** Depois de marcar: as fichas e listas que trazem a equivalência voltam a buscar. */
export function atualizarEquivalenciasDoEse(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['servicos'] });
  void queryClient.invalidateQueries({ queryKey: ['servico'] });
  void queryClient.invalidateQueries({ queryKey: ['guarnicao'] });
  void queryClient.invalidateQueries({ queryKey: ['estrutura'] });
}
