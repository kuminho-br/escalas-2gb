// O registro de ocorrências (6.210.2), sobre as rotas da 6.210.1 (pacotes/contratos/src/ocorrencias.ts). A tela relê o serviço a cada 10 segundos enquanto está aberta e visível
// (o TanStack Query para o intervalo com a aba escondida) e logo depois de cada ação da própria pessoa.
import { queryOptions, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  AlteracaoDaOcorrencia, BaixaDaGuarnicao, CatalogosDeOcorrencias, FinalizacaoDaOcorrencia, HorarioDaGuarnicao, MensagemDaOcorrencia, NovaOcorrencia, NovoAndamento, NovoEmpenho, NovoHorario, Ocorrencia,
  ServicoDeOcorrencias,
} from 'contratos';
import { useMemo } from 'react';
import { pedir } from './cliente';
import { comMarca, lerComMarca } from './ocorrencias-marca';

const CHAVE_DO_SERVICO = ['ocorrencias', 'servico'] as const;
export const DE_QUANTO_EM_QUANTO = 10_000;

export const consultaServico = () =>
  queryOptions({ queryKey: CHAVE_DO_SERVICO, queryFn: ({ client, queryKey }) => lerComMarca<ServicoDeOcorrencias>(client, queryKey, (marca) => comMarca('/api/ocorrencias/servico', marca)), refetchInterval: DE_QUANTO_EM_QUANTO,
    // dado ao vivo (6.213): relê a cada 10 s e ao voltar à aba, sem esperar; o cache padrão de 30 s não vale aqui, porque o formulário e o "Desfazer" não podem gravar por cima do que outra pessoa fez
    staleTime: 0, refetchOnWindowFocus: true });

export const consultaCatalogos = () =>
  queryOptions({ queryKey: ['ocorrencias', 'catalogos'], queryFn: () => pedir<CatalogosDeOcorrencias>('GET', '/api/ocorrencias/catalogos'), staleTime: 5 * 60_000 });

/** A mensagem do WhatsApp, pelo estado atual: relida quando a ocorrência muda. */
export const consultaMensagem = (id: string, atualizadoEm: string) =>
  queryOptions({ queryKey: ['ocorrencias', 'mensagem', id, atualizadoEm], queryFn: () => pedir<MensagemDaOcorrencia>('GET', `/api/ocorrencias/${id}/mensagem`), retry: false, staleTime: Infinity });

/** A ocorrência que a gravação devolveu entra na lista na hora; a releitura logo em seguida traz o resto (as guarnições, a versão). */
function guardar(queryClient: QueryClient, o: Ocorrencia) {
  queryClient.setQueryData<ServicoDeOcorrencias>(CHAVE_DO_SERVICO, (s) =>
    s && { ...s, ocorrencias: s.ocorrencias.some((x) => x.id === o.id) ? s.ocorrencias.map((x) => (x.id === o.id ? o : x)) : [o, ...s.ocorrencias] },
  );
}

/** As ações sobre o serviço. Depois de cada uma (também da recusada) a tela relê: o que outra pessoa fez no meio aparece na hora. */
export function useAcoes() {
  const queryClient = useQueryClient();
  return useMemo(() => {
    const reler = () => queryClient.invalidateQueries({ queryKey: CHAVE_DO_SERVICO });
    const fazer = async <T,>(f: () => Promise<T>): Promise<T> => {
      try {
        return await f();
      } finally {
        void reler();
      }
    };
    const daOcorrencia = (metodo: 'POST' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown) =>
      fazer(async () => {
        const o = await pedir<Ocorrencia>(metodo, caminho, corpo);
        guardar(queryClient, o);
        return o;
      });
    return {
      acionar: (corpo: NovaOcorrencia) => daOcorrencia('POST', '/api/ocorrencias', corpo),
      alterar: (id: string, corpo: AlteracaoDaOcorrencia) => daOcorrencia('PATCH', `/api/ocorrencias/${id}`, corpo),
      andamento: (id: string, corpo: NovoAndamento) => daOcorrencia('POST', `/api/ocorrencias/${id}/andamentos`, corpo),
      finalizar: (id: string, corpo: FinalizacaoDaOcorrencia) => daOcorrencia('POST', `/api/ocorrencias/${id}/finalizar`, corpo),
      reabrir: (id: string) => daOcorrencia('POST', `/api/ocorrencias/${id}/reabrir`),
      empenhar: (ocorrenciaId: string, corpo: NovoEmpenho) => daOcorrencia('POST', `/api/ocorrencias/${ocorrenciaId}/empenhos`, corpo),
      marcarHorario: (empenhoId: string, corpo: NovoHorario) => daOcorrencia('POST', `/api/empenhos/${empenhoId}/horarios`, corpo),
      desfazerHorario: (empenhoId: string, horario: HorarioDaGuarnicao) => daOcorrencia('DELETE', `/api/empenhos/${empenhoId}/horarios/${horario}`),
      baixar: (guarnicaoId: string, corpo: BaixaDaGuarnicao) => fazer(() => pedir<{ id: string }>('POST', `/api/guarnicoes/${guarnicaoId}/baixa`, corpo)),
      voltou: (guarnicaoId: string) => fazer(() => pedir<{ id: string }>('POST', `/api/guarnicoes/${guarnicaoId}/voltou`)),
      assumir: () => fazer(() => pedir<ServicoDeOcorrencias['eu']>('POST', '/api/ocorrencias/despacho/assumir')),
    };
  }, [queryClient]);
}
export type Acoes = ReturnType<typeof useAcoes>;
