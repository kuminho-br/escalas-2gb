import { queryOptions } from '@tanstack/react-query';
import type { EncerramentoDaNota, MarcasDeNota, NotaDoMilitar, NotaGravada, NovaNota, SugestoesDeLembrete } from 'contratos';
import { pedir } from './cliente';

/** As notas do militar (6.130): a lista das duas fichas, as abertas primeiro e depois as encerradas. */
export const consultaNotasDoMilitar = (militarId: string) =>
  queryOptions({ queryKey: ['notas-do-militar', militarId], queryFn: () => pedir<NotaDoMilitar[]>('GET', `/api/militares/${militarId}/notas`), retry: false });

/** O máximo de ids por pedido de marcas: o limite do contrato `PedidoDeMarcasDeNota` (6.239). */
export const MARCAS_POR_PEDIDO = 2000;

/**
 * Os ids de uma tela divididos nos pedidos de marcas (6.239): sem repetição, em ordem e em partes de até `MARCAS_POR_PEDIDO`. A ordem fixa faz a mesma lista de ids dar sempre as mesmas partes,
 * qualquer que seja a ordem em que a tela os entrega.
 */
export const partesDeMarcas = (militarIds: string[]): string[][] => {
  const ids = [...new Set(militarIds)].sort();
  return Array.from({ length: Math.ceil(ids.length / MARCAS_POR_PEDIDO) }, (_, i) => ids.slice(i * MARCAS_POR_PEDIDO, (i + 1) * MARCAS_POR_PEDIDO));
};

/**
 * As marcas de nota (6.237): de cada militar da lista que a tela mostra, quantas notas abertas e a primeira (a bolinha da Grade e das listas de escolha). Uma consulta por parte de até 2000 ids
 * (`partesDeMarcas`); a chave leva os ids da parte em ordem, e `['notas-marcas']` inteiro se invalida quando uma nota é escrita ou encerrada. A marca é apoio: se falhar, a tela segue sem ela
 * (sem nova tentativa).
 */
export const consultaMarcasDeNota = (militarIds: string[]) => {
  const ids = [...new Set(militarIds)].sort();
  return queryOptions({
    queryKey: ['notas-marcas', ids.join(',')],
    queryFn: () => pedir<MarcasDeNota>('POST', '/api/notas/marcas', { militarIds: ids }),
    enabled: ids.length > 0,
    retry: false,
    staleTime: 60_000,
  });
};

/** As pessoas e as unidades que o "Lembrar" sugere; sem busca, as do militar. */
export const consultaSugestoesDeLembrete = (militarId: string, busca: string) =>
  queryOptions({
    queryKey: ['notas-do-militar', militarId, 'sugestoes', busca],
    queryFn: () => pedir<SugestoesDeLembrete>('GET', `/api/militares/${militarId}/notas/sugestoes?q=${encodeURIComponent(busca)}`),
    retry: false,
    staleTime: 0,
  });

export const escreverNota = (militarId: string, nota: NovaNota) => pedir<NotaGravada>('POST', `/api/militares/${militarId}/notas`, nota);
export const encerrarNota = (notaId: string, d: EncerramentoDaNota) => pedir<void>('POST', `/api/notas/${notaId}/encerrar`, d);
