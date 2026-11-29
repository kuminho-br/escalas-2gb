import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { TextoDeAjuda } from 'contratos';
import { pedir } from './cliente';

/** Os textos de ajuda em vigor numa unidade (6.91): o da própria unidade, o herdado de cima ou o inicial do sistema. Sem repetir a busca quando a API não responde: a tela só não mostra o botão. */
export const consultaAjuda = (unidadeId: string) =>
  queryOptions({ queryKey: ['ajuda', unidadeId], queryFn: () => pedir<TextoDeAjuda[]>('GET', `/api/unidades/${unidadeId}/ajuda`), retry: false, staleTime: 5 * 60_000 });

/** Depois de gravar ou voltar ao texto de cima, a ajuda de toda unidade volta a ser lida (as de baixo herdam): a janela mostra o texto novo sem recarregar a página. */
export function atualizarAjuda(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['ajuda'] });
}

export async function gravarTextoDeAjuda(queryClient: QueryClient, unidadeId: string, chave: string, texto: string): Promise<TextoDeAjuda> {
  const r = await pedir<TextoDeAjuda>('PUT', `/api/unidades/${unidadeId}/ajuda/${chave}`, { texto });
  atualizarAjuda(queryClient);
  return r;
}

export async function voltarAoTextoDeCima(queryClient: QueryClient, unidadeId: string, chave: string): Promise<void> {
  await pedir<null>('DELETE', `/api/unidades/${unidadeId}/ajuda/${chave}`);
  atualizarAjuda(queryClient);
}
