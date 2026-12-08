import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { AlteracaoDaPermuta, ConferenciaDaPermuta, ConferenciaDoDesfazer, MinhaPermuta, NovaPermuta, OpcoesDaPermuta, OpcoesDoPedido, PedidoDePermuta, Permuta } from 'contratos';
import { baixarPorGet, pedir } from './cliente';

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

/** Os militares que podem trocar com um serviço do militar; com `militarId`, os serviços dele, já conferidos. Sempre busca de novo (a escala muda). */
export const consultaOpcoesDoPedido = (alocacaoId: string, colegaId: string | null) =>
  queryOptions({
    queryKey: ['permutas', 'opcoes', alocacaoId, colegaId],
    queryFn: () => pedir<OpcoesDoPedido>('GET', `/api/minhas-permutas/opcoes?alocacaoId=${alocacaoId}${colegaId ? `&militarId=${colegaId}` : ''}`),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });

export const pedirPermuta = (queryClient: QueryClient, d: PedidoDePermuta) => gravando(queryClient, pedir<MinhaPermuta>('POST', '/api/minhas-permutas', d));
export const cancelarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/cancelar`, {}));
export const aceitarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/aceitar`, {}));
export const recusarPedido = (queryClient: QueryClient, id: string) => gravando(queryClient, pedir<MinhaPermuta>('POST', `/api/minhas-permutas/${id}/recusar`, {}));

/** As opções de troca de um serviço, para a Grade (6.85.1): cada serviço do mês, com o motivo de quem não pode. Sempre busca de novo. */
export const consultaOpcoesDaPermuta = (alocacaoId: string) =>
  queryOptions({ queryKey: ['permutas', 'opcoes-da-grade', alocacaoId], queryFn: () => pedir<OpcoesDaPermuta>('GET', `/api/permutas/opcoes?alocacaoId=${alocacaoId}`), gcTime: 0, staleTime: 0, retry: false });

/** O documento .docx de uma permuta (6.87), desde o registro: o nome do arquivo é o da API (permuta-12-2026.docx). */
export const baixarDocumentoDaPermuta = (id: string, numero: string) => baixarPorGet(`/api/permutas/${id}/documento`, `permuta-${numero.replace('/', '-')}.docx`);
