import { queryOptions } from '@tanstack/react-query';
import { ESTADOS_DO_PAINEL, type EstadoDoPainel, type PainelDoMes } from 'contratos';
import { pedir } from './cliente';

/** O mês agregado do Painel (6.139). Fica sob `['grade']`: as gravações de escala o invalidam junto com a Grade. */
export const consultaPainelDoMes = (unidadeId: string, mes: string, { abaixo, estados }: { abaixo: boolean; estados: EstadoDoPainel[] }) => {
  const busca = new URLSearchParams();
  if (abaixo) busca.set('abaixo', '1');
  // sem `estados` vêm todos; vazio é nenhum
  if (estados.length < ESTADOS_DO_PAINEL.length) busca.set('estados', estados.join(','));
  const q = busca.toString();
  return queryOptions({
    queryKey: ['grade', 'painel-do-mes', unidadeId, mes, abaixo, estados.join(',')],
    queryFn: () => pedir<PainelDoMes>('GET', `/api/unidades/${unidadeId}/painel-do-mes/${mes}${q ? `?${q}` : ''}`),
  });
};
