import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { Cota, CotasDaUnidadeAbaixo, DiaDaCota, EdicaoCota, EscaladosNoDia, ItemDaCopiaDeCotas, NovaCota, ResultadoDaCopiaDeCotas } from 'contratos';
import { pedir } from './cliente';

export const consultaCotas = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['cotas', unidadeId, mes], queryFn: () => pedir<Cota[]>('GET', `/api/unidades/${unidadeId}/cotas?mes=${mes}`) });

/** As cotas das unidades abaixo desta (6.202), só para ver e exportar. A chave começa por 'cotas': o que atualiza as cotas atualiza estas também. */
export const consultaCotasAbaixo = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['cotas', unidadeId, mes, 'abaixo'], queryFn: () => pedir<CotasDaUnidadeAbaixo[]>('GET', `/api/unidades/${unidadeId}/cotas/abaixo?mes=${mes}`) });

export const criarCota = (unidadeId: string, d: NovaCota) => pedir<Cota>('POST', `/api/unidades/${unidadeId}/cotas`, d);
export const editarCota = (id: string, d: EdicaoCota) => pedir<Cota>('PATCH', `/api/cotas/${id}`, d);
/** Trocar os dias da cota (a lista nova substitui a inteira). */
export const trocarDiasDaCota = (id: string, dias: DiaDaCota[]) => pedir<Cota>('PUT', `/api/cotas/${id}/dias`, { dias });
export const removerCota = (id: string) => pedir<null>('DELETE', `/api/cotas/${id}`);
/** "Copiar cotas de <mês>": sem `itens` copia tudo o que entra; com `itens` (6.296), só os serviços da lista, cada um com a quantidade dada (0 vale). */
export const copiarCotas = (unidadeId: string, de: string, para: string, itens?: { servicoId: string; quantidade: number }[]) =>
  pedir<ResultadoDaCopiaDeCotas>('POST', `/api/unidades/${unidadeId}/cotas/copiar`, itens ? { de, para, itens } : { de, para });

/** A leitura prévia da cópia (6.296): uma linha por cota do mês de origem, com o que a cópia faz com ela. A chave começa por 'cotas', e cada abertura da janela lê de novo. */
export const consultaCopiaDeCotas = (unidadeId: string, de: string, para: string) =>
  queryOptions({
    queryKey: ['cotas', unidadeId, para, 'copia', de],
    queryFn: () => pedir<ItemDaCopiaDeCotas[]>('GET', `/api/unidades/${unidadeId}/cotas/copiar?de=${de}&para=${para}`),
    gcTime: 0,
    staleTime: 0,
  });

/** Quem está escalado no serviço da cota num dia (6.296): a conferência antes de marcar "Sem cota neste dia". */
export const escaladosNoDia = (cotaId: string, data: string) => pedir<EscaladosNoDia>('GET', `/api/cotas/${cotaId}/escalados?data=${data}`);

/** Depois de gravar (ou importar): a lista do mês volta a buscar. */
export function atualizarCotas(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['cotas'] });
}
