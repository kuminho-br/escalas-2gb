import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { FiltrosDoMural, ORIGENS_PADRAO_DO_MURAL, type NovosFiltrosDoMural, type OrigemNoMural } from 'contratos';
import { consultaEu, type EuDaApi } from './eu';
import { pedir } from './cliente';

export type PainelDoMural = 'avisos' | 'publicacoes';

/** As caixas do mural são as da conta (6.228): sem escolha, "acima" e "minha". */
export const FILTROS_PADRAO: FiltrosDoMural = { avisos: [...ORIGENS_PADRAO_DO_MURAL], publicacoes: [...ORIGENS_PADRAO_DO_MURAL] };

/** A query dos pedidos do mural: as caixas marcadas, na ordem fixa, para a chave da consulta e o endereço não mudarem à toa. */
export const textoDasOrigens = (origens: OrigemNoMural[]) => (['acima', 'minha', 'abaixo'] as const).filter((o) => origens.includes(o)).join(',');

export const gravarFiltrosDoMural = (corpo: NovosFiltrosDoMural) => pedir<void>('PUT', '/api/eu/filtros-do-mural', corpo);

/** Quantos militares lotados uma publicação ou um aviso na unidade alcança (a unidade e as de baixo). Só quem publica nela pergunta. */
export const consultaAlcanceDoMural = (unidadeId: string) =>
  queryOptions({ queryKey: ['mural', 'alcance', unidadeId], queryFn: () => pedir<{ militares: number }>('GET', `/api/unidades/${unidadeId}/alcance-do-mural`), retry: false, staleTime: 60_000 });

/** O que um painel recebe para mostrar as caixas: o que está marcado, se vale a "abaixo" e como mudar. */
export type CaixasDoPainel = { origens: OrigemNoMural[]; comAbaixo: boolean; mudar: (novas: OrigemNoMural[]) => void };

/**
 * As caixas de um painel do mural: o que está marcado (a escolha da conta, no `/api/eu`), se a pessoa tem as três (quem tem nível de acesso; o militar comum não vê caixa nenhuma) e como mudar.
 * Mudar atualiza a conta na hora (a tela relê o painel pela chave da consulta) e grava; se a gravação falha, volta ao que estava.
 */
export function useCaixasDoMural(painel: PainelDoMural) {
  const queryClient = useQueryClient();
  const { data: eu } = useQuery(consultaEu);
  const origens = eu?.filtrosDoMural?.[painel] ?? FILTROS_PADRAO[painel];
  const comCaixas = (eu?.papeis?.length ?? 0) > 0;
  async function mudar(novas: OrigemNoMural[]) {
    const antes = queryClient.getQueryData<EuDaApi>(consultaEu.queryKey);
    queryClient.setQueryData<EuDaApi | undefined>(consultaEu.queryKey, (e) => (e ? { ...e, filtrosDoMural: { ...FILTROS_PADRAO, ...e.filtrosDoMural, [painel]: novas } } : e));
    try {
      await gravarFiltrosDoMural({ [painel]: novas });
    } catch {
      queryClient.setQueryData(consultaEu.queryKey, antes);
    }
  }
  // quem só tem nível de acesso em unidade extinta não tem o que ver "abaixo": a caixa não aparece
  const comAbaixo = comCaixas && !eu?.nivelSoEmUnidadeExtinta;
  return { origens, comCaixas, comAbaixo, mudar };
}
