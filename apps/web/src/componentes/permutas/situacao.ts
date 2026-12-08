import type { SituacaoDaPermuta } from 'contratos';
import { diaDaSemana } from 'dominio';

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
