import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AreaDeAtendimento, ClassificacaoDasOcorrencias, MotivoCadastrado, QuemDespacha } from 'contratos';
import { pedir } from './cliente';

// Os cadastros do registro de ocorrências (6.210.1). Toda gravação invalida `['ocorrencias']`.
const BASE = '/api/ocorrencias/cadastros';

export const consultaClassificacao = () => queryOptions({ queryKey: ['ocorrencias', 'classificacao'], queryFn: () => pedir<ClassificacaoDasOcorrencias>('GET', `${BASE}/classificacao`), retry: false });
export const consultaMotivos = () => queryOptions({ queryKey: ['ocorrencias', 'motivos'], queryFn: () => pedir<MotivoCadastrado[]>('GET', `${BASE}/motivos`), retry: false });
export const consultaArea = (unidadeId: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'area', unidadeId], queryFn: () => pedir<AreaDeAtendimento>('GET', `/api/unidades/${unidadeId}/ocorrencias/area`), retry: false });
export const consultaDespacho = (unidadeId: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'despacho', unidadeId], queryFn: () => pedir<QuemDespacha>('GET', `/api/unidades/${unidadeId}/ocorrencias/despacho`), retry: false });

/** Grava e manda reler, tenha dado certo ou não (uma recusa pode vir de outra pessoa ter mexido). */
export async function gravarCadastro<T>(queryClient: QueryClient, metodo: 'POST' | 'PATCH' | 'PUT' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  try {
    return await pedir<T>(metodo, caminho.startsWith('/api/') ? caminho : `${BASE}/${caminho}`, corpo);
  } finally {
    void queryClient.invalidateQueries({ queryKey: ['ocorrencias'] });
  }
}
