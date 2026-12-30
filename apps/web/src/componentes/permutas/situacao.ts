import type { SituacaoDaPermuta } from 'contratos';
import { diaDaSemana } from 'dominio';
import { cn } from '@/lib/utils';

/** A cor da etiqueta de cada situação da permuta (a mesma no painel da Grade e na Minha escala). */
export const TOM_DA_SITUACAO: Record<SituacaoDaPermuta, string> = {
  aguardando_aceite: 'bg-pendencia-fundo text-pendencia',
  aguardando_aprovacao: 'bg-pendencia-fundo text-pendencia',
  autorizada: 'bg-passa text-tinta',
  recusada: 'bg-alerta/10 text-alerta',
  desfeita: 'bg-passa text-apagado',
  cancelada: 'bg-passa text-apagado',
};

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** O que o militar vê no lugar dos avisos de CNH e voluntariado (6.109): o detalhe fica com o gestor. */
export const OBSERVACAO_PARA_O_MILITAR = 'Há uma observação neste serviço; o gestor vai conferir.';

/** "ter 1" */
export const diaCurto = (data: string) => `${SEMANA_CURTA[diaDaSemana(data)]} ${Number(data.slice(8))}`;

/** A plaquinha de um serviço na procura pelo nome e no "Outro mês" (6.325): clicável, marcada ou travada (hachurada, com o motivo na dica). */
export const classeDaPlaca = (livre: boolean, marcada: boolean) =>
  cn('relative inline-flex min-h-8 items-center gap-1.5 rounded-controle border px-2 font-cond text-corpo font-semibold max-sm:min-h-11', livre ? (marcada ? 'border-tinta bg-passa' : 'border-encaixe hover:border-tinta hover:bg-passa') : 'escolha-placa-travada cursor-help border-linha text-apagado');

/** "qui 05/02": o dia com o mês, para o serviço de outro mês (6.325). */
export const diaComMes = (data: string) => `${SEMANA_CURTA[diaDaSemana(data)]} ${data.slice(8)}/${data.slice(5, 7)}`;
