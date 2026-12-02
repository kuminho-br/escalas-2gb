import { queryOptions } from '@tanstack/react-query';
import type { MapaDoLote } from 'contratos';
import { pedir } from './cliente';

/** O mapa do lote da Grade (6.84): o estado de cada célula (militar e dia) para o turno escolhido. Fica sob `['lote']`: as gravações de escala o invalidam. */
export const consultaMapaDoLote = (escalaId: string, unidadeId: string, mes: string, turnoId: string) =>
  queryOptions({ queryKey: ['lote', escalaId, unidadeId, mes, turnoId], queryFn: () => pedir<MapaDoLote>('GET', `/api/escalas/${escalaId}/mes/${mes}/lote?unidade=${unidadeId}&turnoId=${turnoId}`), staleTime: 0 });
