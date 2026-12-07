import { queryOptions } from '@tanstack/react-query';
import type { EncerramentoDaNota, NotaDoMilitar, NotaGravada, NovaNota, SugestoesDeLembrete } from 'contratos';
import { pedir } from './cliente';

/** As notas do militar (6.130): a lista das duas fichas, as abertas primeiro e depois as encerradas. */
export const consultaNotasDoMilitar = (militarId: string) =>
  queryOptions({ queryKey: ['notas-do-militar', militarId], queryFn: () => pedir<NotaDoMilitar[]>('GET', `/api/militares/${militarId}/notas`), retry: false });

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
