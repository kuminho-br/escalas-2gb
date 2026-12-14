// Quem edita o voluntariado de um militar e de quando a quando (6.186). Não há coleta: muda-se de hoje até o último dia do mês seguinte, e dia que passou nunca muda.
import { nomeDoMes, somarMeses } from 'contratos';
import { diasDoMes } from 'dominio';
import { alcancesDe, donaDaCompetencia, ehAdministrador, podeNoAssunto, unidadeAtualDoMilitar } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';

export const MSG_SO_PARA_VER = 'Só para ver: quem edita é ele ou quem cuida das escalas dele.';

/** "Fevereiro" */
export const nomeDoMesNoInicio = (mes: string): string => nomeDoMes(mes).replace(/^./, (l) => l.toUpperCase());

/** O que se edita no mês: de hoje (ou do dia 1, no mês seguinte) ao último dia; null no mês passado e do segundo mês à frente em diante. */
export function janelaDeEdicao(mes: string, hoje: string): { de: string; ate: string } | null {
  const atual = hoje.slice(0, 7);
  if (mes !== atual && mes !== somarMeses(atual, 1)) return null;
  return { de: mes === atual ? hoje : `${mes}-01`, ate: diasDoMes(mes).at(-1)! };
}

/** A frase do mês sem janela. */
export function mensagemSemJanela(mes: string, hoje: string): string {
  if (mes < hoje.slice(0, 7)) return `${nomeDoMesNoInicio(mes)} já passou: fica só para ver.`;
  return `${nomeDoMesNoInicio(mes)} ainda não dá para marcar. Abre em 1º de ${nomeDoMes(somarMeses(mes, -1))}.`;
}

/**
 * Se a conta edita o voluntariado do militar, e a linha que diz por quê: o próprio (sem linha); quem tem nível de acesso na unidade em que ele está lotado hoje ou numa acima (o administrador,
 * sempre); ou quem recebe a competência Escalas que o alcança. O sim e o não são os do `podeNoAssunto`, mais o próprio militar.
 */
export async function quemEdita(c: Consulta, usuarioId: string, militarId: string, hoje: string): Promise<{ podeEditar: boolean; motivo: string | null }> {
  const conta = (await c.query<{ militar_id: string | null }>('select militar_id from usuario where id = $1', [usuarioId])).rows[0];
  if (conta?.militar_id === militarId) return { podeEditar: true, motivo: null };
  if (!(await podeNoAssunto(c, usuarioId, 'escalas', { militarId }, hoje))) return { podeEditar: false, motivo: MSG_SO_PARA_VER };
  const ele = (await c.query<{ posto: string; nome_guerra: string }>('select p.sigla as posto, m.nome_guerra from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1', [militarId])).rows[0];
  if (!ele) return { podeEditar: false, motivo: MSG_SO_PARA_VER };
  const unidadeId = await unidadeAtualDoMilitar(c, militarId, hoje);
  const hierarquia = (await alcancesDe(c, usuarioId, 'escalas', hoje)).filter((a) => a.origem === 'hierarquia').map((a) => a.unidadeId);
  const daSecao =
    (await ehAdministrador(c, usuarioId, hoje)) ||
    (await c.query('select 1 from unidade n, unidade t where n.id = any($1::uuid[]) and t.id = $2 and n.caminho @> t.caminho limit 1', [hierarquia, unidadeId])).rows.length > 0;
  if (daSecao) return { podeEditar: true, motivo: `Você pode editar: o ${ele.posto} ${ele.nome_guerra} é da sua seção.` };
  const dona = await donaDaCompetencia(c, usuarioId, 'escalas', unidadeId!, hoje);
  return { podeEditar: true, motivo: `Você pode editar: a ${dona} escala o ${ele.posto} ${ele.nome_guerra}, que é de outra seção.` };
}
