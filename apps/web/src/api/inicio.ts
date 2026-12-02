import { queryOptions } from '@tanstack/react-query';
import type { RodapeDaUnidade } from 'contratos';
import { pedir } from './cliente';

/** A unidade de trabalho e o endereço que vale para ela, para o rodapé da tela inicial (6.102.1). */
export const consultaRodape = (unidadeId: string) =>
  queryOptions({
    queryKey: ['inicio', 'rodape', unidadeId],
    queryFn: () => pedir<RodapeDaUnidade>('GET', `/api/unidades/${unidadeId}/rodape`),
    staleTime: 300_000,
  });

/** O sistema responde? Perguntado a cada minuto, sem nova tentativa: a falha é a própria resposta ("Instabilidade"). */
export const consultaSaude = queryOptions({
  queryKey: ['inicio', 'saude'],
  queryFn: () => pedir<{ ok: boolean }>('GET', '/api/saude'),
  refetchInterval: 60_000,
  retry: false,
});
