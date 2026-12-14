import { queryOptions } from '@tanstack/react-query';
import type { MapaDoLote } from 'contratos';
import { pedir } from './cliente';

/** O mapa do lote da Grade (6.84): o estado de cada célula (militar e dia) para o turno escolhido e, com `vaga` (6.187), visto naquela função. Fica sob `['lote']`: as gravações de escala o invalidam. */
export const consultaMapaDoLote = (escalaId: string, unidadeId: string, mes: string, turnoId: string, vaga: { guarnicaoId: string; funcaoId: string } | null = null) => {
  const daVaga = vaga ? `&guarnicaoId=${vaga.guarnicaoId}&funcaoId=${vaga.funcaoId}` : '';
  return queryOptions({ queryKey: ['lote', escalaId, unidadeId, mes, turnoId, daVaga], queryFn: () => pedir<MapaDoLote>('GET', `/api/escalas/${escalaId}/mes/${mes}/lote?unidade=${unidadeId}&turnoId=${turnoId}${daVaga}`), staleTime: 0 });
};
