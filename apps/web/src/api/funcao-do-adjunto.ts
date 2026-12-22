import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { ConfigDoAdjunto } from 'contratos';
import { pedir } from './cliente';

// A função do adjunto de dia, por unidade (6.284): mora nas Configurações da escala, herdada da unidade de cima mais próxima que tenha escolhido.

/** A função que vale na unidade (a própria ou a herdada) e de onde vem. */
export const consultaFuncaoDoAdjunto = (unidadeId: string) =>
  queryOptions({ queryKey: ['funcao-do-adjunto', unidadeId], queryFn: () => pedir<ConfigDoAdjunto>('GET', `/api/unidades/${unidadeId}/funcao-do-adjunto`) });

/** Escolhe a função da unidade (`null` volta à da unidade de cima). A pré-escala e o aviso da escala leem a função de novo. */
export async function escolherFuncaoDoAdjunto(queryClient: QueryClient, unidadeId: string, funcaoAdjuntoId: string | null): Promise<ConfigDoAdjunto> {
  try {
    return await pedir<ConfigDoAdjunto>('PUT', `/api/unidades/${unidadeId}/funcao-do-adjunto`, { funcaoAdjuntoId });
  } finally {
    for (const chave of ['funcao-do-adjunto', 'funcoes-padrao', 'pre-escala', 'escala-do-mes', 'candidatos']) void queryClient.invalidateQueries({ queryKey: [chave] });
  }
}
