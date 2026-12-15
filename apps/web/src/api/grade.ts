import { queryOptions } from '@tanstack/react-query';
import type { AgrupamentoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDia } from 'contratos';
import { pedir } from './cliente';

/** A grade do mês: todo o efetivo da seção, em grupos. `deBaixo` (6.111): com as unidades de baixo, agrupadas por unidade ou por equipe. As gravações de escala invalidam `['grade']`. */
export const consultaGrade = (unidadeId: string, mes: string, deBaixo: AgrupamentoDaGrade | null = null) =>
  queryOptions({ queryKey: ['grade', unidadeId, mes, deBaixo], queryFn: () => pedir<GradeDoMes>('GET', `/api/unidades/${unidadeId}/grade/${mes}${deBaixo ? `?abaixo=1&agrupar=${deBaixo}` : ''}`), staleTime: 60_000 });

/**
 * O dia de um militar na grade: serviços, choques e onde ele pode entrar. Fica sob `['grade']`: as gravações de escala o invalidam junto. `daGrade` (6.111): a unidade da Grade, quando o militar é de
 * uma unidade de baixo e o painel é o dela: o serviço lançado pela de cima também é daqui.
 */
export const consultaPainelDoDia = (unidadeId: string, mes: string, militarId: string, data: string, daGrade?: string) =>
  queryOptions({
    queryKey: ['grade', 'dia', unidadeId, militarId, data, daGrade ?? null],
    queryFn: () => pedir<PainelDoDia>('GET', `/api/unidades/${unidadeId}/grade/${mes}/militares/${militarId}/dias/${data}${daGrade ? `?daGrade=${daGrade}` : ''}`),
  });

/** Quem não está no mês da Grade, pelo nome de guerra ou pela matrícula (6.95): as linhas vêm só para ler. */
export const consultaBuscaNaGrade = (unidadeId: string, mes: string, texto: string) =>
  queryOptions({
    queryKey: ['grade', 'busca', unidadeId, mes, texto],
    queryFn: () => pedir<LinhaDaGrade[]>('GET', `/api/unidades/${unidadeId}/grade/${mes}/busca?texto=${encodeURIComponent(texto)}`),
  });
