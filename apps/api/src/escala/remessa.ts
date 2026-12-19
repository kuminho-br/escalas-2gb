// A remessa da escala (6.273, fase 9): o chefe da SB remessa a escala do mês já terminado, e ela passa para "remessada" (a máquina de estados de `estado.ts`, com a mesma trava exclusiva do publicar).
// O que é só da remessa (o número do SEI, o estado de antes e o desfazer) mora em `escala_remessa` (migração 0120): corrigir o SEI não mexe em `escala_estado` e não acende o "desatualizado" dos PDFs.
// O escalante nunca é bloqueado: o prazo é só aviso, e a escala em retificação remessa sem exigir o "Republicar" antes.
import { mesParaData, somarMeses, type EstadoDoMes, type RemessaDoMes } from 'contratos';
import { ehAdministrador } from '../acesso.ts';
import { hojeRecife } from '../datas.ts';
import { parametroEmVigor } from '../cadastros/configuracoes.ts';
import type { Consulta } from '../banco/banco.ts';
import { aoMudarEstadoDosOficiais } from '../oficiais/publicacao.ts';
import { registrar } from '../registro.ts';
import { Recusa } from './alocacoes.ts';
import { chaveDoEstado, gravarEstado, mudarEstado, MSG_AINDA_NAO_PUBLICADA } from './estado.ts';
import { SemJustificativa } from './passado.ts';

export const MSG_SO_ADMINISTRADOR_DESFAZ = 'Só o administrador desfaz a remessa.';
export const MSG_NAO_REMESSADA = 'Esta escala não está remessada.';
const dois = (n: number) => String(n).padStart(2, '0');
/** "O mês ainda não terminou: remessa a partir de 01/01 às 08:00." (a hora é a de Recife, UTC−3). */
export const MSG_MES_NAO_TERMINOU = (libera: Date) => {
  const local = new Date(libera.getTime() - 3 * 3_600_000);
  return `O mês ainda não terminou: remessa a partir de ${dois(local.getUTCDate())}/${dois(local.getUTCMonth() + 1)} às ${dois(local.getUTCHours())}:${dois(local.getUTCMinutes())}.`;
};

/**
 * Quando o botão liga: o maior fim de turno das alocações da escala, da unidade e do mês (o turno que não termina depois do início acaba no dia seguinte), na hora de Recife, mas nunca antes das 00h do dia
 * 1º do mês seguinte. Sem alocação, é essa meia-noite. Devolve o instante (UTC).
 */
export async function liberacaoDaRemessa(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<Date> {
  const { rows } = await c.query<{ fim: string | null }>(
    `select to_char(max((a.data + case when t.fim <= t.inicio then 1 else 0 end) + t.fim), 'YYYY-MM-DD"T"HH24:MI:SS') as fim
       from alocacao a join turno t on t.id = a.turno_id
      where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < ($3::date + interval '1 month')`,
    [escalaId, unidadeId, mesParaData(mes)],
  );
  const piso = `${somarMeses(mes, 1)}-01T00:00:00`;
  const local = rows[0]?.fim && rows[0].fim > piso ? rows[0].fim : piso;
  return new Date(new Date(`${local}Z`).getTime() + 3 * 3_600_000);
}

/** O dia-limite da remessa ('aaaa-mm-dd'), no mês seguinte: só aviso. */
export async function prazoDaRemessa(c: Consulta, unidadeId: string, mes: string): Promise<string> {
  const dia = Number(await parametroEmVigor(c, unidadeId, 'REMESSA_DIA_LIMITE', mes));
  return `${somarMeses(mes, 1)}-${dois(dia)}`;
}

export type RemessaViva = { id: string; sei: string | null; em: string; por: string | null; estadoAntes: 'publicada' | 'retificada' };
/** A remessa viva (sem `desfeita_em`) da escala, da unidade e do mês; null se não há. */
export async function remessaViva(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<RemessaViva | null> {
  const r = (
    await c.query<{ id: string; sei: string | null; em: string; estado_antes: 'publicada' | 'retificada'; patente: string | null; nome_guerra: string | null }>(
      `select r.id, r.sei, to_char(r.remessada_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, r.estado_antes, p.sigla as patente, m.nome_guerra
         from escala_remessa r left join usuario u on u.id = r.remessada_por left join militar m on m.id = u.militar_id left join posto_grad p on p.id = m.posto_grad_id
        where r.escala_id = $1 and r.unidade_id = $2 and r.mes = $3::date and r.desfeita_em is null`,
      [escalaId, unidadeId, mesParaData(mes)],
    )
  ).rows[0];
  return r ? { id: r.id, sei: r.sei, em: r.em, por: r.patente && r.nome_guerra ? `${r.patente} ${r.nome_guerra}` : null, estadoAntes: r.estado_antes } : null;
}

/** A trava da passagem de estado, na ordem de `mudarEstado` (o mês dos oficiais primeiro, depois a trava da chave); diz se a escala é a dos oficiais. */
async function travar(tx: Consulta, escalaId: string, mes: string): Promise<boolean> {
  const dosOficiais = (await tx.query("select 1 from escala where id = $1 and distribuicao = 'rodada_de_cotas'", [escalaId])).rows.length > 0;
  if (dosOficiais) await tx.query('select 1 from oficiais_mes where escala_id = $1 and mes = $2::date for update', [escalaId, mesParaData(mes)]);
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [chaveDoEstado(escalaId, mes)]);
  return dosOficiais;
}

const ehDaUnidadeDona = async (tx: Consulta, escalaId: string, unidadeId: string) => (await tx.query('select 1 from escala where id = $1 and unidade_id = $2', [escalaId, unidadeId])).rows.length > 0;

const estadoAtual = async (tx: Consulta, escalaId: string, mes: string, unidadeId: string) =>
  (await tx.query<{ estado: EstadoDoMes['estado']; em_retificacao: boolean }>('select estado, em_retificacao from escala_estado where escala_id = $1 and mes = $2::date and unidade_id = $3', [escalaId, mesParaData(mes), unidadeId])).rows[0];

/**
 * Remessa a escala do mês (numa transação do chamador). `'ja-estava'` quando já está remessada (repetir não é erro). Recusa o rascunho e a prévia, e o mês que ainda não terminou. A escala em retificação é
 * republicada antes (o mesmo caminho do "Republicar", inclusive o saldo dos oficiais), e o estado de antes guardado é "retificada".
 */
export async function remessar(tx: Consulta, a: { escalaId: string; unidadeId: string; mes: string; usuarioId: string; sei: string | null; agora: Date }): Promise<'remessou' | 'ja-estava'> {
  const dosOficiais = await travar(tx, a.escalaId, a.mes);
  const atual = await estadoAtual(tx, a.escalaId, a.mes, a.unidadeId);
  if (atual?.estado === 'remessada') return 'ja-estava';
  if (!atual || atual.estado === 'previa') throw new Recusa(MSG_AINDA_NAO_PUBLICADA);
  const libera = await liberacaoDaRemessa(tx, a.escalaId, a.unidadeId, a.mes);
  if (a.agora < libera) throw new Recusa(MSG_MES_NAO_TERMINOU(libera));
  let estadoAntes: 'publicada' | 'retificada' = atual.estado === 'retificada' ? 'retificada' : 'publicada';
  if (atual.em_retificacao) {
    await mudarEstado(tx, a.escalaId, a.mes, 'republicar', a.usuarioId, a.unidadeId);
    estadoAntes = 'retificada';
  }
  await gravarEstado(tx, a.escalaId, a.mes, a.unidadeId, 'remessada', a.usuarioId);
  await tx.query('insert into escala_remessa (escala_id, unidade_id, mes, sei, estado_antes, remessada_por, remessada_em) values ($1, $2, $3::date, $4, $5, $6, $7)', [a.escalaId, a.unidadeId, mesParaData(a.mes), a.sei?.trim() || null, estadoAntes, a.usuarioId, a.agora]);
  // o mês dos oficiais é o da unidade dona da escala: a remessa de uma unidade de baixo não o encerra
  if (dosOficiais && (await ehDaUnidadeDona(tx, a.escalaId, a.unidadeId))) await aoMudarEstadoDosOficiais(tx, a.escalaId, a.mes, 'remessada', a.usuarioId);
  return 'remessou';
}

/** Desfaz a remessa viva: o estado volta ao de antes, a linha fica guardada (com o SEI) e a justificativa vai ao registro. Quem pode é decidido pela rota (só o administrador). */
export async function desfazerRemessa(tx: Consulta, a: { escalaId: string; unidadeId: string; mes: string; usuarioId: string; justificativa: string }): Promise<void> {
  const motivo = a.justificativa.trim();
  if (motivo.length < 10) throw new SemJustificativa();
  await travar(tx, a.escalaId, a.mes);
  const viva = await remessaViva(tx, a.escalaId, a.unidadeId, a.mes);
  if (!viva) throw new Recusa(MSG_NAO_REMESSADA);
  await tx.query('update escala_estado set estado = $4, em_retificacao = false, mudou_por = $5, mudou_em = now() where escala_id = $1 and unidade_id = $2 and mes = $3::date', [a.escalaId, a.unidadeId, mesParaData(a.mes), viva.estadoAntes, a.usuarioId]);
  await tx.query('update escala_remessa set desfeita_em = now(), desfeita_por = $2 where id = $1', [viva.id, a.usuarioId]);
  await registrar(tx, { usuarioId: a.usuarioId, unidadeId: a.unidadeId, tipo: 'remessa_desfeita', escalaId: a.escalaId, mes: a.mes, antes: { estado: 'remessada', sei: viva.sei }, depois: { estado: viva.estadoAntes }, justificativa: motivo });
  // na escala dos oficiais, o mês reabre (a próxima remessa encerra de novo; o saldo do mês só se refaz pela republicação, que apaga o `mes` e grava de novo)
  if (await ehDaUnidadeDona(tx, a.escalaId, a.unidadeId)) await tx.query('update oficiais_mes set encerrada_em = null where escala_id = $1 and mes = $2::date', [a.escalaId, mesParaData(a.mes)]);
}

/** Põe ou corrige o número do SEI da remessa viva: só `escala_remessa`, sem tocar no estado. */
export async function mudarSeiDaRemessa(tx: Consulta, a: { escalaId: string; unidadeId: string; mes: string; sei: string | null }): Promise<void> {
  const { rows } = await tx.query('update escala_remessa set sei = $4 where escala_id = $1 and unidade_id = $2 and mes = $3::date and desfeita_em is null returning id', [a.escalaId, a.unidadeId, mesParaData(a.mes), a.sei?.trim() || null]);
  if (!rows.length) throw new Recusa(MSG_NAO_REMESSADA);
}

/** O que a confirmação mostra: os serviços e os dias do mês, as permutas autorizadas sobre eles e as alterações em turnos que já tinham começado. Duas consultas. */
export async function resumoDaRemessa(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<{ servicos: number; dias: number; permutas: number; alteracoes: number }> {
  const doMes = "a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < ($3::date + interval '1 month')";
  const r = (
    await c.query<{ servicos: string; dias: string; permutas: string; alteracoes: string }>(
      `select count(*) as servicos, count(distinct a.data) as dias,
              (select count(distinct p.id) from permuta_item i join permuta p on p.id = i.permuta_id join alocacao x on x.id = i.alocacao_id
                where x.escala_id = $1 and x.unidade_id = $2 and x.data >= $3::date and x.data < ($3::date + interval '1 month') and i.vigente and p.situacao = 'autorizada') as permutas,
              (select count(*) from registro_de_alteracao g where g.tipo = 'escala_no_passado' and g.escala_id = $1 and g.unidade_id = $2 and g.mes = $3::date) as alteracoes
         from alocacao a where ${doMes}`,
      [escalaId, unidadeId, mesParaData(mes)],
    )
  ).rows[0]!;
  return { servicos: Number(r.servicos), dias: Number(r.dias), permutas: Number(r.permutas), alteracoes: Number(r.alteracoes) };
}

/**
 * O campo `remessa` da escala do mês (6.273): quando o botão liga, o prazo (só aviso), a remessa viva e quem pode remessar e desfazer. Nulo fora de publicada, retificada e remessada. Até três consultas
 * (a liberação, o prazo e a remessa viva), mais a do administrador só quando há remessa viva.
 */
export async function remessaDoMes(c: Consulta, a: { escalaId: string; unidadeId: string; mes: string; estado: EstadoDoMes['estado']; usuarioId: string | undefined; gestor: boolean }): Promise<RemessaDoMes | null> {
  if (a.estado !== 'publicada' && a.estado !== 'retificada' && a.estado !== 'remessada') return null;
  const [libera, prazo, viva] = [await liberacaoDaRemessa(c, a.escalaId, a.unidadeId, a.mes), await prazoDaRemessa(c, a.unidadeId, a.mes), await remessaViva(c, a.escalaId, a.unidadeId, a.mes)];
  const administrador = viva && a.usuarioId ? await ehAdministrador(c, a.usuarioId, hojeRecife()) : false;
  return { liberaEm: libera.toISOString(), prazo, sei: viva?.sei ?? null, em: viva?.em ?? null, por: viva?.por ?? null, podeRemessar: a.gestor, podeDesfazer: administrador };
}
