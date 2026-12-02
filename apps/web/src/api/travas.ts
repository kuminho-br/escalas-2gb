import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssuntoDaConfiguracao, TravaDoAssunto } from 'contratos';
import { pedir } from './cliente';

// A trava do tema (6.98.2): o estado de cada assunto da configuração numa unidade. Quem trava é a unidade de cima; embaixo as telas do assunto mostram o aviso e perdem os botões de mudar.

export const consultaTravas = (unidadeId: string) =>
  queryOptions({ queryKey: ['travas', unidadeId], queryFn: () => pedir<TravaDoAssunto[]>('GET', `/api/unidades/${unidadeId}/travas`), staleTime: 60_000 });

export const useTravas = (unidadeId: string) => useQuery(consultaTravas(unidadeId));

/** O estado do assunto na unidade; `undefined` enquanto carrega (ou se a lista não veio): a tela se comporta como sem trava, e a API confere de qualquer modo. */
export function useTravaDoAssunto(unidadeId: string, assunto: AssuntoDaConfiguracao): TravaDoAssunto | undefined {
  return useTravas(unidadeId).data?.find((t) => t.assunto === assunto);
}

/** A tela do assunto está travada por uma unidade de cima? */
export const useTravadoPor = (unidadeId: string, assunto: AssuntoDaConfiguracao) => useTravaDoAssunto(unidadeId, assunto)?.travadoPor ?? null;

/** Travar e destravar o assunto na unidade; os dois refazem a lista. */
export function useMudarTrava(unidadeId: string) {
  const queryClient = useQueryClient();
  const refazer = () => queryClient.invalidateQueries({ queryKey: ['travas'] });
  const travar = useMutation({ mutationFn: (assunto: AssuntoDaConfiguracao) => pedir('POST', `/api/unidades/${unidadeId}/travas`, { assunto }), onSuccess: refazer });
  const destravar = useMutation({ mutationFn: (assunto: AssuntoDaConfiguracao) => pedir('DELETE', `/api/unidades/${unidadeId}/travas/${assunto}`), onSuccess: refazer });
  return { travar, destravar };
}
