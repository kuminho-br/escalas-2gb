// Quem edita o voluntariado de um militar e de quando a quando (6.186). Não há coleta: muda-se de hoje até o último dia do mês seguinte, e dia que passou nunca muda.
import { mesPorExtenso, nomeDoMes, somarMeses } from 'contratos';
import { diasDoMes } from 'dominio';
import { alcancesDe, donaDaCompetencia, ehAdministrador, podeNoAssunto, unidadeAtualDoMilitar } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';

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

const postoENome = async (c: Consulta, militarId: string) =>
  (await c.query<{ posto: string; nome_guerra: string }>('select p.sigla as posto, m.nome_guerra from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = $1', [militarId])).rows[0];

/** A recusa de quem está na seção no mês com situação que não permite escala: ao próprio militar fala dele mesmo; a quem grava o de outro, fala do militar (6.194). */
export async function mensagemSemEscala(c: Consulta, militarId: string, mes: string, proprio: boolean): Promise<string> {
  const ele = proprio ? undefined : await postoENome(c, militarId);
  if (!ele) return `A sua situação em ${mesPorExtenso(mes)} não permite escala. Fale com quem cuida do seu cadastro.`;
  return `A situação de ${ele.posto} ${ele.nome_guerra} em ${mesPorExtenso(mes)} não permite escala. Fale com quem cuida do cadastro dele.`;
}

/**
 * 6.316: o militar trazido de outra unidade (`vinculo_externo` aberto: sem fim, ou com fim de hoje em diante, inclusive o que ainda vai começar) é editado por quem escala na unidade que o trouxe: o mesmo
 * `podeNoAssunto` de trazer e tirar o externo (nível de cadastro na unidade do vínculo ou acima, ou a competência Escalas sobre ela). Basta uma das unidades; vale a primeira, por sigla. Null se nenhuma serve.
 */
async function trazidoPorQuemEscala(c: Consulta, usuarioId: string, militarId: string, hoje: string): Promise<{ podeEditar: true; motivo: string } | null> {
  const { rows } = await c.query<{ unidade_id: string; sigla: string }>(
    `select distinct ve.unidade_id, u.sigla from vinculo_externo ve join unidade u on u.id = ve.unidade_id
      where ve.militar_id = $1 and (ve.ate is null or ve.ate >= $2::date) order by u.sigla, ve.unidade_id`,
    [militarId, hoje],
  );
  for (const v of rows) {
    if (!(await podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: v.unidade_id }, hoje))) continue;
    const ele = await postoENome(c, militarId);
    if (!ele) return null;
    const origemId = await unidadeAtualDoMilitar(c, militarId, hoje);
    const origem = (origemId ? (await rotuloDaLotacao(c, [origemId], hoje)).get(origemId) : undefined) ?? 'outra unidade';
    return { podeEditar: true, motivo: `Você pode editar: o ${ele.posto} ${ele.nome_guerra} foi trazido de ${origem} para a escala de ${v.sigla}.` };
  }
  return null;
}

/**
 * Se a conta edita o voluntariado do militar, e a linha que diz por quê: o próprio (sem linha); quem tem nível de acesso na unidade em que ele está lotado hoje ou numa acima (o administrador,
 * sempre); ou quem recebe a competência Escalas que o alcança. O sim e o não são os do `podeNoAssunto`, mais o próprio militar; e, desde a 6.316, quem escala na unidade que trouxe o militar de
 * outra unidade enquanto o vínculo de externo estiver aberto (`trazidoPorQuemEscala`).
 */
export async function quemEdita(c: Consulta, usuarioId: string, militarId: string, hoje: string): Promise<{ podeEditar: boolean; motivo: string | null }> {
  const conta = (await c.query<{ militar_id: string | null }>('select militar_id from usuario where id = $1', [usuarioId])).rows[0];
  if (conta?.militar_id === militarId) return { podeEditar: true, motivo: null };
  if (!(await podeNoAssunto(c, usuarioId, 'escalas', { militarId }, hoje))) return (await trazidoPorQuemEscala(c, usuarioId, militarId, hoje)) ?? { podeEditar: false, motivo: MSG_SO_PARA_VER };
  const ele = await postoENome(c, militarId);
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
