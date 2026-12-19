import { queryOptions } from '@tanstack/react-query';
import type { MeuPedidoDaFicha, PedidoDaFicha, PedidoNaFicha, PedidoNaFila, SecaoDoPedido, SecaoEditavelNaUnidade } from 'contratos';
import { pedir } from './cliente';

/** O que "Minha ficha" e a tela inicial sabem do pedido do próprio militar (6.116). */
export const consultaMeuPedido = queryOptions({ queryKey: ['meu-pedido-da-ficha'], queryFn: () => pedir<MeuPedidoDaFicha>('GET', '/api/eu/ficha/pedido') });

export type CampoPedido = { secao: SecaoDoPedido; campo: string; valor: unknown };
/** "Pedir atualização": só os campos que mudaram. Devolve o pedido (ou `null`, quando ele deixou de ter o que pedir). */
export const pedirAtualizacao = (campos: CampoPedido[]) => pedir<PedidoDaFicha | null>('POST', '/api/eu/ficha/pedido', { campos });
/** "Ciente" (6.127): o militar viu a decisão de um campo (aprovado ou recusado) e tira a marca daquele campo. */
export const darCiente = (campoId: string) => pedir<null>('POST', `/api/eu/ficha/pedido/campos/${campoId}/ciente`);

/** A fila de quem cuida do Pecúlio: os pedidos aguardando da unidade e de baixo. */
export const consultaFilaDePedidos = (unidadeId: string) =>
  queryOptions({ queryKey: ['pedidos-da-ficha', unidadeId], queryFn: () => pedir<PedidoNaFila[]>('GET', `/api/unidades/${unidadeId}/pedidos-da-ficha`) });
/** A decisão leva o valor que a tela mostrava: se o militar mudou o pedido enquanto a pessoa olhava a fila, o servidor recusa (409) e a fila é lida de novo. */
export const decidirCampo = (campoId: string, acao: 'aprovar' | 'recusar', valor: unknown, motivo?: string, processo?: string) =>
  pedir<PedidoDaFicha>('POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, acao === 'recusar' ? { motivo, valor } : processo === undefined ? { valor } : { valor, processo });

/** "Assumir" e "Largar" a análise de um campo (6.127): só um sinal para o setor ("Em análise por … desde …"), sem trava. Devolvem o pedido na forma da fila. */
export const assumirAnalise = (campoId: string) => pedir<PedidoNaFila>('POST', `/api/pedidos-da-ficha/campos/${campoId}/assumir`);
export const largarAnalise = (campoId: string) => pedir<PedidoNaFila>('POST', `/api/pedidos-da-ficha/campos/${campoId}/largar`);

/** As seções que o militar edita, na unidade (a mais próxima na hierarquia vale). */
export const consultaSecoesEditaveis = (unidadeId: string) =>
  queryOptions({ queryKey: ['secoes-editaveis', unidadeId], queryFn: () => pedir<SecaoEditavelNaUnidade[]>('GET', `/api/unidades/${unidadeId}/secoes-editaveis`) });
export const marcarSecaoEditavel = (unidadeId: string, secao: SecaoDoPedido, editavel: boolean) =>
  pedir<SecaoEditavelNaUnidade[]>('PUT', `/api/unidades/${unidadeId}/secoes-editaveis`, { secao, editavel });

/** O pedido do militar, para a ficha dele (6.130): o que espera e, por seção, se quem olha decide. A ficha do Pecúlio e a das Escalas leem a mesma rota. */
export const consultaPedidoDaFicha = (militarId: string) =>
  queryOptions({ queryKey: ['pedido-da-ficha', militarId], queryFn: () => pedir<PedidoNaFicha>('GET', `/api/militares/${militarId}/pedido-da-ficha`), retry: false });
