import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { BlocosDoEse, ConferenciaDoEse, EdicaoItemDoEse, EquivalenciaDaUnidadeNaTela, ExportacaoDoEse, ItemDoEse, ItemDoHistoricoDoEse, NovoItemDoEse, RecorteDoEse, Servico, TipoDeExportacaoDoEse } from 'contratos';
import { pedir } from './cliente';

/** O catálogo do ESE (6.264.1): todos os itens, os desativados também. Todo nível de acesso lê; a tela do catálogo filtra o que mostra. */
export const consultaItensDoEse = queryOptions({ queryKey: ['ese-itens'], queryFn: () => pedir<ItemDoEse[]>('GET', '/api/ese/itens'), staleTime: 60_000 });

export const incluirItemDoEse = (d: NovoItemDoEse) => pedir<ItemDoEse>('POST', '/api/ese/itens', d);
export const editarItemDoEse = (id: string, d: EdicaoItemDoEse) => pedir<ItemDoEse>('PATCH', `/api/ese/itens/${id}`, d);

/** As equivalências: cada cadastro tem a sua rota (`PUT .../ese`). `null` tira a marca ("não vai ao ESE"). */
export const marcarServicoNoEse = (id: string, itemId: string | null) => pedir<Servico>('PUT', `/api/servicos/${id}/ese`, { itemId });
export const marcarTurnoNoEse = (id: string, itemId: string | null) => pedir<Servico>('PUT', `/api/turnos/${id}/ese`, { itemId });

/**
 * O bloco "No ESE" de uma guarnição numa unidade (6.268.1): o que vale para a unidade, nos dois modos, com `cima` (o que valeria sem as marcas dela). A chave começa por `['guarnicao', id]`:
 * quem atualiza a ficha atualiza o bloco.
 */
export const consultaBlocosDoEse = (id: string, unidadeId: string) =>
  queryOptions({ queryKey: ['guarnicao', id, 'ese', unidadeId], queryFn: () => pedir<BlocosDoEse>('GET', `/api/guarnicoes/${id}/ese?unidade=${unidadeId}`) });
/** O lançamento do bloco da unidade; `null` apaga o bloco inteiro dela naquele modo (volta a seguir a de cima). */
export const marcarLancamentoDoBloco = (id: string, modo: 'normal' | 'acumulada', unidadeId: string, lancamentoId: string | null) =>
  pedir<BlocosDoEse>('PUT', `/api/guarnicoes/${id}/ese/${modo}?unidade=${unidadeId}`, { lancamentoId });
/** As funções do ESE do bloco da unidade: só as chaves que vierem mudam; `eseFuncaoId: null` apaga a linha da unidade. */
export const marcarFuncoesDoBloco = (id: string, modo: 'normal' | 'acumulada', unidadeId: string, itens: { funcaoId: string; acumuladas: string[]; eseFuncaoId: string | null }[]) =>
  pedir<BlocosDoEse>('PUT', `/api/guarnicoes/${id}/ese/${modo}/funcoes?unidade=${unidadeId}`, { itens });
export const marcarUnidadeNoEse = (id: string, d: { omeId?: string | null; pontoBaseId?: string | null }) => pedir<EquivalenciaDaUnidadeNaTela>('PUT', `/api/unidades/${id}/ese`, d);

/** Depois de marcar: as fichas e listas que trazem a equivalência voltam a buscar. */
export function atualizarEquivalenciasDoEse(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['servicos'] });
  void queryClient.invalidateQueries({ queryKey: ['servico'] });
  void queryClient.invalidateQueries({ queryKey: ['guarnicao'] });
  void queryClient.invalidateQueries({ queryKey: ['estrutura'] });
}

// ---- 6.264.2: a exportação da escala para o ESE ----
// A escala do mês é da escala, da unidade e do mês: toda chamada leva a unidade de trabalho em `?unidade=`, e a chave do cache também.

/** A conferência antes de gerar o script: nunca fica em cache (o que se marcou nos cadastros muda o resultado). `recorte` nulo é o mês inteiro (6.302: os dias vão em `?de=&ate=`). */
export const consultaConferenciaDoEse = (escalaId: string, unidadeId: string, mes: string, tipo: TipoDeExportacaoDoEse, recorte: RecorteDoEse | null) =>
  queryOptions({
    queryKey: ['ese-exportacao', 'conferencia', escalaId, unidadeId, mes, tipo, recorte?.de ?? null, recorte?.ate ?? null],
    queryFn: () => pedir<ConferenciaDoEse>('GET', `/api/escalas/${escalaId}/mes/${mes}/ese/conferencia?unidade=${unidadeId}&tipo=${tipo}${recorte ? `&de=${recorte.de}&ate=${recorte.ate}` : ''}`),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

export const consultaHistoricoDoEse = (escalaId: string, unidadeId: string, mes: string) =>
  queryOptions({
    queryKey: ['ese-exportacao', 'historico', escalaId, unidadeId, mes],
    queryFn: () => pedir<ItemDoHistoricoDoEse[]>('GET', `/api/escalas/${escalaId}/mes/${mes}/ese/exportacoes?unidade=${unidadeId}`),
    staleTime: 0,
  });

/** Gera o script: grava a exportação (é uma gravação de verdade, com histórico) e devolve o script e as linhas. `de` e `ate` nulos lançam o mês inteiro. Depois, o histórico e a conferência voltam a buscar. */
export async function gerarExportacaoDoEse(queryClient: QueryClient, escalaId: string, unidadeId: string, mes: string, d: { tipo: TipoDeExportacaoDoEse; de: string | null; ate: string | null }): Promise<ExportacaoDoEse> {
  const r = await pedir<ExportacaoDoEse>('POST', `/api/escalas/${escalaId}/mes/${mes}/ese/exportacoes?unidade=${unidadeId}`, d);
  void queryClient.invalidateQueries({ queryKey: ['ese-exportacao'] });
  return r;
}

/** A exportação gravada, para copiar o script de novo. */
export const lerExportacaoDoEse = (id: string) => pedir<ExportacaoDoEse>('GET', `/api/ese/exportacoes/${id}`);
