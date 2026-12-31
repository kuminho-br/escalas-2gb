import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlteracaoDaPermuta, ConferenciaDaPermuta, ConferenciaDoDesfazer, DocumentoParaOSei, ListaDeTroca, MinhaPermuta, Mural, NovaPermuta, OpcoesDaPermuta, OutroMesDaPermuta, PedidoDePermuta, Permuta } from 'contratos';
import { pedir } from './cliente';

/** As permutas da unidade no mês. As gravações de permuta invalidam `['permutas']`. */
export const consultaPermutas = (unidadeId: string, mes: string) =>
  queryOptions({ queryKey: ['permutas', unidadeId, mes], queryFn: () => pedir<Permuta[]>('GET', `/api/unidades/${unidadeId}/permutas?mes=${mes}`) });

/** A conferência antes de gravar (o que vale e o que só avisa): sempre busca de novo, e não grava nada. */
export const conferirPermuta = (alocacaoA: string, alocacaoB: string) => pedir<ConferenciaDaPermuta>('POST', '/api/permutas/conferir', { alocacaoA, alocacaoB });

/** Autorizar, desfazer e registrar mudam a Grade, o Efetivo do dia e a escala do mês: tudo isso é lido de novo. */
function atualizar(queryClient: QueryClient) {
  for (const chave of ['permutas', 'grade', 'efetivo-do-dia', 'escala-do-mes', 'cotas', 'registro-do-passado']) void queryClient.invalidateQueries({ queryKey: [chave] });
}

async function gravando<T>(queryClient: QueryClient, pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } finally {
    // a recusa quase sempre quer dizer que a escala mudou: a tela lê de novo, deu certo ou não
    atualizar(queryClient);
  }
}

export const registrarPermuta = (queryClient: QueryClient, d: NovaPermuta) => gravando(queryClient, pedir<Permuta>('POST', '/api/permutas', d));
export const alterarPermuta = (queryClient: QueryClient, id: string, d: AlteracaoDaPermuta) => gravando(queryClient, pedir<Permuta>('PATCH', `/api/permutas/${id}`, d));
export const autorizarPermuta = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/autorizar`, {}));
export const recusarPermuta = (queryClient: QueryClient, id: string, motivo: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/recusar`, { motivo }));
/** O que impede desfazer (6.109): conferido sempre de novo ao abrir o "Desfazer" do painel. */
export const consultaDoDesfazer = (id: string) => queryOptions({ queryKey: ['permutas', 'desfazer', id], queryFn: () => pedir<ConferenciaDoDesfazer>('POST', `/api/permutas/${id}/desfazer/conferir`, {}), gcTime: 0, staleTime: 0, retry: false });
export const desfazerPermuta = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<Permuta>('POST', `/api/permutas/${id}/desfazer`, {}));

/** As permutas do militar da conta, nas duas pontas (6.86); com `mes`, só as daquele mês. */
export const consultaMinhasPermutas = (mes: string | null) => queryOptions({ queryKey: ['permutas', 'minhas', mes ?? 'todas'], queryFn: () => pedir<MinhaPermuta[]>('GET', mes ? `/api/minhas-permutas?mes=${mes}` : '/api/minhas-permutas'), retry: false });

/** Tudo o que pode trocar com um serviço do militar, já conferido, com o militar de cada um (os dois caminhos da janela "Permuta"). Sempre busca de novo (a escala muda). */
export const consultaListaDeTroca = (alocacaoId: string) =>
  queryOptions({ queryKey: ['permutas', 'lista', alocacaoId], queryFn: () => pedir<ListaDeTroca>('GET', `/api/permutas/opcoes/${alocacaoId}/lista`), gcTime: 0, staleTime: 0, retry: false });

export const pedirPermuta = (queryClient: QueryClient, d: PedidoDePermuta) => gravando(queryClient, pedir<MinhaPermuta>('POST', '/api/minhas-permutas', d));
export const cancelarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/cancelar`, {}));
export const aceitarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/aceitar`, {}));
export const recusarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/recusar`, {}));

/** O mural de ofertas (6.140.2): o que o militar pode atender, o que ele publicou e as respostas que deu. */
// o mural confere cada oferta no servidor: não se pede de novo a cada volta à janela (o que o próprio militar faz invalida na hora)
export const consultaMural = queryOptions({ queryKey: ['permutas', 'mural'], queryFn: () => pedir<Mural>('GET', '/api/minhas-permutas/mural'), retry: false, staleTime: 60_000 });
/** A tela inicial só conta o que o militar pode atender. */
export const consultaMuralDaInicial = queryOptions({ queryKey: ['permutas', 'mural', 'inicial'], queryFn: () => pedir<Mural>('GET', '/api/minhas-permutas/mural?so=ofertas'), retry: false, staleTime: 60_000 });
export const publicarOferta = (queryClient: QueryClient, d: { alocacaoId: string; motivo: string }) => gravando(queryClient, pedir<{ id: string }>('POST', '/api/minhas-permutas/mural', d));
export const responderOferta = (queryClient: QueryClient, ofertaId: string, alocacaoId: string) => gravando(queryClient, pedir<{ id: string }>('POST', `/api/minhas-permutas/mural/${ofertaId}/responder`, { alocacaoId }));
export const escolherResposta = (queryClient: QueryClient, ofertaId: string, respostaId: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/mural/${ofertaId}/escolher`, { respostaId }));
export const retirarOferta = (queryClient: QueryClient, ofertaId: string) => gravando(queryClient, pedir<{ ok: true }>('POST', `/api/minhas-permutas/mural/${ofertaId}/retirar`, {}));

/**
 * As opções de troca de um serviço, para a Grade (6.85.1): cada serviço do mês, com o motivo de quem não pode. Sempre busca de novo. Com `unidadeDaGrade` (a Grade com "Unidades subordinadas", 6.324), a API
 * também traz os serviços das outras seções dessa unidade, se ela liga a permuta entre seções.
 */
export const consultaOpcoesDaPermuta = (alocacaoId: string, unidadeDaGrade?: string) =>
  queryOptions({
    queryKey: ['permutas', 'opcoes-da-grade', alocacaoId, unidadeDaGrade ?? null],
    queryFn: () => pedir<OpcoesDaPermuta>('GET', `/api/permutas/opcoes?alocacaoId=${alocacaoId}${unidadeDaGrade ? `&unidade=${unidadeDaGrade}` : ''}`),
    gcTime: 0, staleTime: 0, retry: false,
  });

/**
 * O "Outro mês" do Registrar permuta (6.325): sem `data`, se a chave dos meses diferentes vale para o serviço que sai; com o dia de outro mês, os serviços dele, cada um com o motivo de quem não pode trocar.
 * Os serviços de um dia buscam sempre de novo (a escala muda); a pergunta só da chave (sem `data`) vale por um minuto, para a faixa da Grade (6.325.1) e a janela dividirem uma resposta só.
 * Com `unidadeDaGrade`, a unidade de cima: a chave e os serviços são os dela (a permuta entre seções).
 */
export const consultaOutroMes = (alocacaoId: string, data: string | null, unidadeDaGrade?: string) =>
  queryOptions({
    queryKey: ['permutas', 'outro-mes', alocacaoId, data, unidadeDaGrade ?? null],
    queryFn: () => pedir<OutroMesDaPermuta>('GET', `/api/permutas/outro-mes?alocacaoId=${alocacaoId}${data ? `&data=${data}` : ''}${unidadeDaGrade ? `&unidade=${unidadeDaGrade}` : ''}`),
    gcTime: 0, staleTime: data === null ? 60_000 : 0, retry: false,
  });

/**
 * O documento da permuta para colar no SEI (6.327), desde o registro: o HTML da prévia e o texto puro, e as permutas que ele cobre (as duas, nas 24 h). Sempre lido de novo ao abrir a janela (leva nomes e
 * matrículas e o dia de hoje) e fora da chave `['permutas']`: um 409 (a permuta mudou de situação) faz a janela ler as permutas de novo, e não esta consulta.
 */
export const consultaDocumentoSei = (id: string) =>
  queryOptions({ queryKey: ['documento-sei', id], queryFn: () => pedir<DocumentoParaOSei>('GET', `/api/permutas/${id}/documento-sei`), gcTime: 0, staleTime: 0, retry: false });
