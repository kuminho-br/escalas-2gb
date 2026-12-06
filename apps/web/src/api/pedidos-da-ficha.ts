import { queryOptions } from '@tanstack/react-query';
import type { MeuPedidoDaFicha, PedidoDaFicha, PedidoNaFila, SecaoDoPedido, SecaoEditavelNaUnidade } from 'contratos';
import { pedir } from './cliente';

/** O que "Minha ficha" e a tela inicial sabem do pedido do próprio militar (6.116). */
export const consultaMeuPedido = queryOptions({ queryKey: ['meu-pedido-da-ficha'], queryFn: () => pedir<MeuPedidoDaFicha>('GET', '/api/eu/ficha/pedido') });

export type CampoPedido = { secao: SecaoDoPedido; campo: string; valor: unknown };
/** "Pedir atualização": só os campos que mudaram. Devolve o pedido (ou `null`, quando ele deixou de ter o que pedir). */
export const pedirAtualizacao = (campos: CampoPedido[]) => pedir<PedidoDaFicha | null>('POST', '/api/eu/ficha/pedido', { campos });
/** O militar abriu "Minha ficha": o resultado analisado passa a visto. */
export const marcarPedidoVisto = () => pedir<null>('POST', '/api/eu/ficha/pedido/visto');

/** A fila de quem cuida do Pecúlio: os pedidos aguardando da unidade e de baixo. */
export const consultaFilaDePedidos = (unidadeId: string) =>
  queryOptions({ queryKey: ['pedidos-da-ficha', unidadeId], queryFn: () => pedir<PedidoNaFila[]>('GET', `/api/unidades/${unidadeId}/pedidos-da-ficha`) });
/** A decisão leva o valor que a tela mostrava: se o militar mudou o pedido enquanto a pessoa olhava a fila, o servidor recusa (409) e a fila é lida de novo. */
export const decidirCampo = (campoId: string, acao: 'aprovar' | 'recusar', valor: unknown, motivo?: string) =>
  pedir<PedidoDaFicha>('POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, acao === 'recusar' ? { motivo, valor } : { valor });

/** As seções que o militar edita, na unidade (a mais próxima na hierarquia vale). */
export const consultaSecoesEditaveis = (unidadeId: string) =>
  queryOptions({ queryKey: ['secoes-editaveis', unidadeId], queryFn: () => pedir<SecaoEditavelNaUnidade[]>('GET', `/api/unidades/${unidadeId}/secoes-editaveis`) });
export const marcarSecaoEditavel = (unidadeId: string, secao: SecaoDoPedido, editavel: boolean) =>
  pedir<SecaoEditavelNaUnidade[]>('PUT', `/api/unidades/${unidadeId}/secoes-editaveis`, { secao, editavel });
