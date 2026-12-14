import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { ImagemDoModulo, ModuloComBloco, ModuloEmEvidencia, NovaEvidencia } from 'contratos';
import { enviarFormulario, pedir } from './cliente';

// 6.183: as duas seções novas das Configurações. Mexer numa delas muda o que a tela inicial mostra: a leitura dela (`['inicio', 'modulos']`) volta a ser buscada.
const atualizarATelaInicial = (queryClient: QueryClient) => void queryClient.invalidateQueries({ queryKey: ['inicio', 'modulos'] });

/** Os módulos em evidência da unidade de trabalho, com os que vieram de cima. Sempre busca de novo. */
export const consultaEvidencias = (unidadeId: string) =>
  queryOptions({ queryKey: ['evidencias', unidadeId], queryFn: () => pedir<ModuloEmEvidencia[]>('GET', `/api/unidades/${unidadeId}/evidencias`), staleTime: 0, gcTime: 0 });

export async function porEmEvidencia(queryClient: QueryClient, unidadeId: string, d: NovaEvidencia): Promise<void> {
  await pedir('POST', `/api/unidades/${unidadeId}/evidencias`, d);
  await queryClient.invalidateQueries({ queryKey: ['evidencias', unidadeId] });
  atualizarATelaInicial(queryClient);
}

export async function tirarDaEvidencia(queryClient: QueryClient, unidadeId: string, id: string): Promise<void> {
  try {
    await pedir('DELETE', `/api/unidades/${unidadeId}/evidencias/${id}`);
  } finally {
    await queryClient.invalidateQueries({ queryKey: ['evidencias', unidadeId] });
    atualizarATelaInicial(queryClient);
  }
}

/** A imagem em vigor de cada módulo do mosaico para a unidade de trabalho. Sempre busca de novo. */
export const consultaImagens = (unidadeId: string) =>
  queryOptions({ queryKey: ['imagens-dos-modulos', unidadeId], queryFn: () => pedir<ImagemDoModulo[]>('GET', `/api/unidades/${unidadeId}/imagens-dos-modulos`), staleTime: 0, gcTime: 0 });

/** Põe (ou troca) a foto da unidade num módulo: o arquivo vai como está, e a API confere o tipo pelo conteúdo. */
export async function porFotoNoModulo(queryClient: QueryClient, unidadeId: string, modulo: ModuloComBloco, arquivo: File): Promise<void> {
  const corpo = new FormData();
  corpo.append('arquivo', arquivo);
  await enviarFormulario<void>(`/api/unidades/${unidadeId}/imagens-dos-modulos/${modulo}`, corpo, 'PUT');
  await queryClient.invalidateQueries({ queryKey: ['imagens-dos-modulos', unidadeId] });
  atualizarATelaInicial(queryClient);
}

/** Volta à arte do sistema (ou à foto da unidade de cima, se houver). */
export async function voltarAArte(queryClient: QueryClient, unidadeId: string, modulo: ModuloComBloco): Promise<void> {
  await pedir('DELETE', `/api/unidades/${unidadeId}/imagens-dos-modulos/${modulo}`);
  await queryClient.invalidateQueries({ queryKey: ['imagens-dos-modulos', unidadeId] });
  atualizarATelaInicial(queryClient);
}
