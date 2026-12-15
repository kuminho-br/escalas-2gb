// O registro de ocorrências (6.210.2), sobre as rotas da 6.210.1 (pacotes/contratos/src/ocorrencias.ts). A tela relê o serviço a cada 10 segundos enquanto está aberta e visível
// (o TanStack Query para o intervalo com a aba escondida) e logo depois de cada ação da própria pessoa.
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AlteracaoDaOcorrencia, BaixaDaGuarnicao, CatalogosDeOcorrencias, FinalizacaoDaOcorrencia, HorarioDaGuarnicao, MensagemDaOcorrencia, NovaOcorrencia, NovoAndamento, NovoEmpenho, NovoHorario, Ocorrencia,
  ServicoDeOcorrencias,
} from 'contratos';
import { useMemo } from 'react';
import { pedir } from './cliente';
import { useFila } from './fila-sem-sinal';
import { comMarca, lerComMarca } from './ocorrencias-marca';
import { CHAVE_DO_SERVICO, ehOcorrencia, guardarOcorrencia } from './ocorrencias-cache';
import { aplicarFilaEmCache, SEM_PENDENTES, type AcaoDaFila, type Pendentes, type ServicoNaTela } from '@/lib/fila-sem-sinal';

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

/**
 * A leitura do servidor com o que falta enviar (a fila sem sinal, 6.210.5) deitado por cima: o que a tela mostra. Sem a leitura, `undefined`.
 */
export function useServicoNaTela(): { servico: ServicoNaTela | undefined; consulta: ReturnType<typeof useQuery<ServicoDeOcorrencias>> } {
  const consulta = useQuery(consultaServico());
  const fila = useFila();
  // os nomes dos catálogos só fazem falta para desenhar o que está na fila
  const catalogos = useQuery({ ...consultaCatalogos(), enabled: fila.itens.length > 0 });
  const servico = consulta.data ? aplicarFilaEmCache(consulta.data, fila.itens, catalogos.data) : undefined;
  return { servico, consulta };
}

/** O que ainda não foi enviado, para o selo "Não enviado" das peças da tela: lê o que já está na memória, sem pedir nada ao servidor. */
export function usePendentes(): Pendentes {
  const fila = useFila();
  const leitura = useQuery({ ...consultaServico(), enabled: false, refetchInterval: false });
  const catalogos = useQuery({ ...consultaCatalogos(), enabled: false });
  return leitura.data && fila.itens.length ? aplicarFilaEmCache(leitura.data, fila.itens, catalogos.data).pendentes : SEM_PENDENTES;
}

/**
 * As ações sobre o serviço. Cada uma passa pela fila sem sinal (6.210.5): com sinal vai na hora; sem sinal fica guardada no aparelho e a ação devolve só o `{ id }`. Depois de cada uma (também da recusada) a tela relê:
 * o que outra pessoa fez no meio aparece na hora. "Assumir o despacho" fica fora da fila: depende do servidor na hora.
 */
export function useAcoes() {
  const queryClient = useQueryClient();
  const { fazer: naFila, exigirSinal } = useFila();
  return useMemo(() => {
    const reler = () => queryClient.invalidateQueries({ queryKey: CHAVE_DO_SERVICO });
    const fazer = async <T,>(f: () => Promise<T>): Promise<T> => {
      try {
        return await f();
      } finally {
        void reler();
      }
    };
    /** Envia (ou guarda) a ação; a ocorrência que a API devolve entra na lista na hora. Guardada, só o id se sabe. */
    const daOcorrencia = (acao: AcaoDaFila, id: string): Promise<{ id: string }> =>
      fazer(async () => {
        const r = await naFila<unknown>(acao);
        if (ehOcorrencia(r)) {
          guardarOcorrencia(queryClient, r);
          return r;
        }
        return { id };
      });
    const doServidor = <T,>(acao: AcaoDaFila): Promise<T | null> => fazer(() => naFila<T>(acao));
    const novoId = () => crypto.randomUUID();
    return {
      acionar: (corpo: NovaOcorrencia) => {
        const id = novoId();
        return daOcorrencia({ tipo: 'acionar', corpo: { ...corpo, id, acionadaEm: corpo.acionadaEm ?? new Date().toISOString() } }, id);
      },
      alterar: (id: string, corpo: AlteracaoDaOcorrencia) => daOcorrencia({ tipo: 'alterar', ocorrenciaId: id, corpo }, id),
      andamento: (id: string, corpo: NovoAndamento) => daOcorrencia({ tipo: 'andamento', ocorrenciaId: id, corpo: { ...corpo, id: novoId() } }, id),
      finalizar: (id: string, corpo: FinalizacaoDaOcorrencia) => daOcorrencia({ tipo: 'finalizar', ocorrenciaId: id, corpo }, id),
      reabrir: (id: string) => daOcorrencia({ tipo: 'reabrir', ocorrenciaId: id }, id),
      empenhar: (ocorrenciaId: string, corpo: NovoEmpenho) => daOcorrencia({ tipo: 'empenhar', ocorrenciaId, corpo: { ...corpo, id: novoId() } }, ocorrenciaId),
      marcarHorario: (empenhoId: string, corpo: NovoHorario) => daOcorrencia({ tipo: 'horario', empenhoId, corpo }, empenhoId),
      desfazerHorario: (empenhoId: string, horario: HorarioDaGuarnicao) => daOcorrencia({ tipo: 'desfazer', empenhoId, horario }, empenhoId),
      baixar: (guarnicaoId: string, corpo: BaixaDaGuarnicao) => doServidor<{ id: string }>({ tipo: 'baixar', guarnicaoId, corpo }),
      voltou: (guarnicaoId: string) => doServidor<{ id: string }>({ tipo: 'voltou', guarnicaoId }),
      assumir: () =>
        fazer(() => {
          // o servidor decide quem despacha: sem sinal não há o que guardar
          exigirSinal();
          return pedir<ServicoDeOcorrencias['eu']>('POST', '/api/ocorrencias/despacho/assumir');
        }),
    };
  }, [queryClient, naFila, exigirSinal]);
}
export type Acoes = ReturnType<typeof useAcoes>;
