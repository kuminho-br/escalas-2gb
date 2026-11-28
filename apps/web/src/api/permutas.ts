import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { ConferenciaDaPermuta, NovaPermuta, Permuta } from 'contratos';
import { pedir } from './cliente';

/** As permutas da unidade no mês. As gravações de permuta invalidam `['permutas']`. */
export const consultaPermutas = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['permutas', unidadeId, mes], queryFn: () => pedir<Permuta[]>('GET', `/api/unidades/${unidadeId}/permutas?mes=${mes}`) });

/** A conferência antes de gravar (o que vale e o que só avisa): sempre busca de novo, e não grava nada. */
export const conferirPermuta = (alocacaoA: string, alocacaoB: string) => pedir<ConferenciaDaPermuta>('POST', '/api/permutas/conferir', { alocacaoA, alocacaoB });

/** Autorizar, desfazer e registrar mudam a Grade, o Efetivo do dia e a escala do mês: tudo isso é lido de novo. */
function atualizar(queryClient: QueryClient) {
  for (const chave of ['permutas', 'grade', 'efetivo-do-dia', 'escala-do-mes', 'cotas', 'registro-do-passado']) void queryClient.invalidateQueries({ queryKey: [chave] });
}

async function gravando<T>(queryClient: QueryClient, pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } finally {
    // a recusa quase sempre quer dizer que a escala mudou: a tela lê de novo, deu certo ou não
    atualizar(queryClient);
  }
}

export const registrarPermuta = (queryClient: QueryClient, d: NovaPermuta) => gravando(queryClient, pedir<Permuta>('POST', '/api/permutas', d));
export const autorizarPermuta = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/autorizar`, {}));
export const recusarPermuta = (queryClient: QueryClient, id: string, motivo: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/recusar`, { motivo }));
export const desfazerPermuta = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/desfazer`, {}));
