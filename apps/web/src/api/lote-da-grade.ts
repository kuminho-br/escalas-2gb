import { queryOptions } from '@tanstack/react-query';
import type { MapaDoLote } from 'contratos';
import { pedir } from './cliente';

/**
 * O mapa do lote da Grade (6.84): o estado de cada célula (militar e dia) para o turno escolhido e, com `vaga` (6.187), visto naquela função. Fica sob `['lote']`: as gravações de escala de fora do lote o invalidam.
 * 6.279: o lote o lê uma vez por escolha (nunca fica velho por tempo) e o descarta ao sair da tela: os cliques do lote não o leem de novo, a tela acerta a cota e a vaga, e "Atualizar o mapa" o lê quando se quer.
 */
export const consultaMapaDoLote = (escalaId: string, unidadeId: string, mes: string, turnoId: string, vaga: { guarnicaoId: string; funcaoId: string } | null = null) => {
  const daVaga = vaga ? `&guarnicaoId=${vaga.guarnicaoId}&funcaoId=${vaga.funcaoId}` : '';
  return queryOptions({ queryKey: ['lote', escalaId, unidadeId, mes, turnoId, daVaga], queryFn: () => pedir<MapaDoLote>('GET', `/api/escalas/${escalaId}/mes/${mes}/lote?unidade=${unidadeId}&turnoId=${turnoId}${daVaga}`), staleTime: Infinity, gcTime: 0 });
};
