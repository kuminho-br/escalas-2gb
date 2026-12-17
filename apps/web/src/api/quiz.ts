import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AvancoDaSessao, BaralhoDeBaixo, BaralhoDoQuiz, CartaoDoQuiz, DadosCartao, DeficienciasDoQuiz, EstadoDoQuiz, MilitarDoQuiz, GrupoDeBaralhos, NovaSessaoDoQuiz, NovoBaralho, PreviaDaPlanilha, RespostaDoQuiz, SalaAberta, TelaDoQuiz } from 'contratos';
import { baixarPorGet, ErroApi, enviarArquivo, pedir } from './cliente';

// O quiz da instrução (6.118). Toda gravação invalida `['quiz']`.

/** O estado da sala para uma das telas, lido a cada segundo até a sala encerrar (ou a API dizer que a pessoa não a vê). */
export const consultaEstado = (id: string, para: TelaDoQuiz) =>
  queryOptions({
    queryKey: ['quiz', 'estado', id, para],
    queryFn: () => pedir<EstadoDoQuiz>('GET', `/api/quiz/sessoes/${id}/estado?para=${para}`),
    retry: false,
    refetchInterval: (q) => {
      if (q.state.data?.estado === 'encerrada') return false;
      const e = q.state.error;
      return e instanceof ErroApi && (e.status === 403 || e.status === 404) ? false : 1000;
    },
  });

/** As salas abertas que a pessoa vê (as que conduz, as em que entrou e as de quem está de serviço no horário). */
export const consultaSalasAbertas = () => queryOptions({ queryKey: ['quiz', 'salas-abertas'], queryFn: () => pedir<SalaAberta[]>('GET', '/api/quiz/salas-abertas'), refetchInterval: 10_000, retry: false });
/** Os baralhos que a unidade vê (os dela e os de cima), por pasta do acervo, para quem pode conduzir (403 para os outros). */
export const consultaBaralhosParaConduzir = (unidadeId: string) => queryOptions({ queryKey: ['quiz', 'baralhos', unidadeId], queryFn: () => pedir<GrupoDeBaralhos[]>('GET', `/api/quiz/baralhos?unidade=${unidadeId}`), retry: false });
/** Entrar na sala: gravar de novo não muda nada (a API aceita quem já entrou). */
export const consultaEntrada = (id: string) =>
  queryOptions({ queryKey: ['quiz', 'entrada', id], queryFn: async () => (await pedir<null>('POST', `/api/quiz/sessoes/${id}/entrar`), true), retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false });

async function gravando<T>(queryClient: QueryClient, pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } finally {
    // a entrada na sala não: ela é do momento de abrir a tela
    void queryClient.invalidateQueries({ queryKey: ['quiz'], predicate: (q) => q.queryKey[1] !== 'entrada' });
  }
}

export const abrirSala = (qc: QueryClient, d: NovaSessaoDoQuiz) => gravando(qc, pedir<{ id: string }>('POST', '/api/quiz/sessoes', d));
export const avancarSala = (qc: QueryClient, id: string, d: AvancoDaSessao) => gravando(qc, pedir<null>('POST', `/api/quiz/sessoes/${id}/avancar`, d));
export const responderQuiz = (qc: QueryClient, id: string, d: RespostaDoQuiz) => gravando(qc, pedir<null>('POST', `/api/quiz/sessoes/${id}/responder`, d));

// O acervo, a planilha e as deficiências (Task 5).
export const consultaBaralho = (id: string) => queryOptions({ queryKey: ['quiz', 'baralho', id], queryFn: () => pedir<{ baralho: BaralhoDoQuiz; cartoes: CartaoDoQuiz[] }>('GET', `/api/quiz/baralhos/${id}`) });
export const consultaDeBaixo = (pastaId: string, unidadeId: string) => queryOptions({ queryKey: ['quiz', 'de-baixo', pastaId, unidadeId], queryFn: () => pedir<BaralhoDeBaixo[]>('GET', `/api/quiz/baralhos-de-baixo?pastaId=${pastaId}&unidade=${unidadeId}`), retry: false });
export const consultaDeficiencias = (militarId: string | undefined) => queryOptions({ queryKey: ['quiz', 'deficiencias', militarId ?? ''], queryFn: () => pedir<DeficienciasDoQuiz>('GET', `/api/quiz/deficiencias${militarId ? `?militarId=${militarId}` : ''}`), retry: false });
/** Quem já respondeu, para quem cuida da Instrução escolher (403 para os outros). */
export const consultaMilitaresDoQuiz = (unidadeId: string) => queryOptions({ queryKey: ['quiz', 'militares', unidadeId], queryFn: () => pedir<MilitarDoQuiz[]>('GET', `/api/quiz/deficiencias/militares?unidade=${unidadeId}`), retry: false });

export const criarBaralho = (qc: QueryClient, d: NovoBaralho) => gravando(qc, pedir<{ id: string }>('POST', '/api/quiz/baralhos', d));
export const copiarBaralho = (qc: QueryClient, id: string, pastaId: string, unidadeId: string) => gravando(qc, pedir<{ id: string }>('POST', `/api/quiz/baralhos/${id}/copiar`, { pastaId, unidadeId }));
export const criarCartao = (qc: QueryClient, baralhoId: string, d: DadosCartao) => gravando(qc, pedir<{ id: string }>('POST', `/api/quiz/baralhos/${baralhoId}/cartoes`, d));
export const mudarCartao = (qc: QueryClient, id: string, d: DadosCartao) => gravando(qc, pedir<null>('PATCH', `/api/quiz/cartoes/${id}`, d));
export const apagarCartao = (qc: QueryClient, id: string) => gravando(qc, pedir<null>('DELETE', `/api/quiz/cartoes/${id}`));
export const verPreviaDaPlanilha = (baralhoId: string, arquivo: File) => enviarArquivo<PreviaDaPlanilha>(`/api/quiz/baralhos/${baralhoId}/planilha/previa`, arquivo);
export const gravarPlanilha = (qc: QueryClient, baralhoId: string, arquivo: File) => gravando(qc, enviarArquivo<{ gravados: number }>(`/api/quiz/baralhos/${baralhoId}/planilha/gravar`, arquivo));
export const baixarModeloDoQuiz = () => baixarPorGet('/api/quiz/modelo.xlsx', 'modelo-perguntas.xlsx');
