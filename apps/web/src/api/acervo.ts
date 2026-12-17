import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AchadoNoAcervo, ConteudoDaPasta, InstrucaoDoMaterial, MudarMaterial, NovaPasta, NovoMaterial, TagDoAcervo } from 'contratos';
import { pedir } from './cliente';

// O acervo das Instruções (6.245.1). Toda gravação invalida `['acervo']` (e `['quiz']`: os baralhos ficam nas pastas).

/** O conteúdo de uma pasta como a unidade o vê; sem pasta, a raiz. Só os filhos diretos (um pedido por pasta aberta). */
export const consultaAcervo = (unidadeId: string, pastaId?: string) =>
  queryOptions({ queryKey: ['acervo', unidadeId, pastaId ?? 'raiz'], queryFn: () => pedir<ConteudoDaPasta>('GET', `/api/unidades/${unidadeId}/acervo${pastaId ? `?pasta=${pastaId}` : ''}`), retry: false });

/** A busca por nome (2 letras ou mais) e/ou por tag, em tudo o que a unidade vê. */
export const consultaBuscaDoAcervo = (unidadeId: string, q: string, tag: TagDoAcervo | null) => {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (tag) params.set('tag', tag);
  return queryOptions({ queryKey: ['acervo', unidadeId, 'busca', q, tag ?? ''], queryFn: () => pedir<AchadoNoAcervo[]>('GET', `/api/unidades/${unidadeId}/acervo/busca?${params}`), retry: false, enabled: q.length >= 2 || tag !== null });
};

async function gravando<T>(queryClient: QueryClient, pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } finally {
    void queryClient.invalidateQueries({ queryKey: ['acervo'] });
    void queryClient.invalidateQueries({ queryKey: ['quiz'], predicate: (q) => q.queryKey[1] !== 'entrada' });
  }
}

export const criarPasta = (qc: QueryClient, unidadeId: string, d: NovaPasta) => gravando(qc, pedir<{ id: string }>('POST', `/api/unidades/${unidadeId}/acervo/pastas`, d));
export const renomearPasta = (qc: QueryClient, id: string, nome: string) => gravando(qc, pedir<null>('PATCH', `/api/acervo/pastas/${id}`, { nome }));
export const apagarPasta = (qc: QueryClient, id: string) => gravando(qc, pedir<null>('DELETE', `/api/acervo/pastas/${id}`));
export const criarMaterial = (qc: QueryClient, unidadeId: string, d: NovoMaterial) => gravando(qc, pedir<{ id: string }>('POST', `/api/unidades/${unidadeId}/acervo/materiais`, d));
export const mudarMaterial = (qc: QueryClient, id: string, d: MudarMaterial) => gravando(qc, pedir<null>('PATCH', `/api/acervo/materiais/${id}`, d));
/** Onde o material está em uso: as instruções em andamento ou futuras que o usam (a tela mostra a lista antes de apagar). */
export const usoDoMaterial = (id: string) => pedir<InstrucaoDoMaterial[]>('GET', `/api/acervo/materiais/${id}/uso`);

/** Apagar o material: usado em instrução em andamento ou futura, a API pede a confirmação (409 com as instruções); `confirmar` apaga mesmo assim. */
export const apagarMaterial = (qc: QueryClient, id: string, confirmar = false) => gravando(qc, pedir<null>('DELETE', `/api/acervo/materiais/${id}${confirmar ? '?confirmar=1' : ''}`));
// Adaptar o nome, travar a adaptação e espalhar (6.245.2): a unidade é a de quem monta (a da tela).
export const adaptarNome = (qc: QueryClient, unidadeId: string, pastaId: string, nome: string) => gravando(qc, pedir<null>('PUT', `/api/unidades/${unidadeId}/acervo/pastas/${pastaId}/nome`, { nome }));
export const voltarAoNomeDeCima = (qc: QueryClient, unidadeId: string, pastaId: string) => gravando(qc, pedir<null>('DELETE', `/api/unidades/${unidadeId}/acervo/pastas/${pastaId}/nome`));
export const travarAdaptacao = (qc: QueryClient, unidadeId: string, pastaId: string) => gravando(qc, pedir<null>('POST', `/api/unidades/${unidadeId}/acervo/pastas/${pastaId}/trava`));
export const destravarAdaptacao = (qc: QueryClient, unidadeId: string, pastaId: string) => gravando(qc, pedir<null>('DELETE', `/api/unidades/${unidadeId}/acervo/pastas/${pastaId}/trava`));
export const espalhar = (qc: QueryClient, unidadeId: string, alvo: { pastaId: string } | { materialId: string }) => gravando(qc, pedir<{ id: string }>('POST', `/api/unidades/${unidadeId}/acervo/espalhar`, alvo));
export const deixarDeEspalhar = (qc: QueryClient, id: string) => gravando(qc, pedir<null>('DELETE', `/api/acervo/espalhados/${id}`));
export const ordenarMateriais = (qc: QueryClient, pastaId: string, ids: string[]) => gravando(qc, pedir<null>('PUT', `/api/acervo/pastas/${pastaId}/ordem`, { ids }));
