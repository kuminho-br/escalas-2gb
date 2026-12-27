// O "Zerar escala" (6.182): recomeçar o mês antes de ele começar. Sai o que a pré-escala pôs (o Pronto, inclusive o que já está numa função, e o expediente que ela lançou) e as remoções do mês dos serviços
// do Pronto e do expediente da escala, para quem foi removido voltar na próxima pré-escala. Fica o que foi lançado à mão e a alocação de uma permuta vigente. Só em rascunho e antes de o mês começar.
import { mesParaData, somarMeses, type PreviaDoZerar } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { ehDoPapelSql, servicosDoPapelNoCaminho } from '../cadastros/servico-do-papel.ts';
import { hojeRecife } from '../datas.ts';
import { Recusa } from './alocacoes.ts';
import { estadoDoMes, estadoParaAlterar } from './estado.ts';

export const MSG_ZERAR_ANTES_DO_MES = 'Só dá para zerar antes de o mês começar.';
export const MSG_ZERAR_EM_RASCUNHO = 'Só dá para zerar em rascunho. Esta escala já tem prévia.';
export const MSG_NADA_PARA_ZERAR = 'Nada para zerar: a pré-escala ainda não foi gerada neste mês.';

/** Uma permuta vigente segura a alocação: ela fica (o `permuta_item` perderia a alocação sem aviso). */
const NA_PERMUTA = 'exists (select 1 from permuta_item i where i.alocacao_id = a.id and i.vigente)';

/**
 * Os serviços do Pronto da escala no mês e o serviço Expediente que a unidade enxerga (o mesmo que a pré-escala lança). O expediente não é de uma escala só (`escala_id` nulo): ele só entra no que o Zerar leva
 * quando esta é a única escala da unidade com pré-escala no mês; se outra também a gerou, o expediente e as remoções dele ficam (`expedienteFica` diz que havia o que ficar).
 */
async function servicosDoZerar(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<{ pronto: string[]; expediente: string[]; expedienteFica: boolean }> {
  const pronto = (
    // 6.307.1: o Pronto é o serviço do papel do rodízio na unidade, e não o de nome "Pronto"
    await c.query<{ id: string; rodizio: boolean }>(
      `select s.id, ${ehDoPapelSql('rodizio', 's.id', '$2')} as rodizio from servicos_da_escala($1, $2, $3::date) es join servico s on s.id = es.servico_id where s.tipo = 'ordinario'`,
      [escalaId, unidadeId, mesParaData(mes)],
    )
  ).rows.filter((s) => s.rodizio);
  // 6.300: o expediente é o Serviço Administrativo da unidade (e o das de cima, e as adaptações deles), e não o serviço de nome Expediente
  const doExpediente = await servicosDoPapelNoCaminho(c, 'administrativo', unidadeId);
  const inicio = mesParaData(mes);
  const fim = mesParaData(somarMeses(mes, 1));
  const outra = (
    await c.query(
      `select 1 from alocacao a where a.escala_id <> $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.origem = 'pre_escala' limit 1`,
      [escalaId, unidadeId, inicio, fim],
    )
  ).rows.length > 0;
  if (!outra || !doExpediente.length) return { pronto: pronto.map((s) => s.id), expediente: doExpediente, expedienteFica: false };
  const temExpediente = (
    await c.query(
      `select 1 from alocacao a where a.escala_id is null and a.unidade_id = $1 and a.data >= $2::date and a.data < $3::date and a.origem = 'pre_escala' and a.servico_id = any($4::uuid[])
       union all
       select 1 from remocao r where r.escala_id is null and r.unidade_id = $1 and r.data >= $2::date and r.data < $3::date and r.servico_id = any($4::uuid[]) limit 1`,
      [unidadeId, inicio, fim, doExpediente],
    )
  ).rows.length > 0;
  return { pronto: pronto.map((s) => s.id), expediente: [], expedienteFica: temExpediente };
}

/** O que o Zerar faria no mês, e se pode. A ordem dos motivos: o mês já começou, a escala já tem prévia, não há o que zerar. */
export async function previaDoZerar(c: Consulta, escalaId: string, unidadeId: string, mes: string, estadoJaLido?: { estado: string }): Promise<PreviaDoZerar> {
  const { pronto, expediente, expedienteFica } = await servicosDoZerar(c, escalaId, unidadeId, mes);
  const inicio = mesParaData(mes);
  const fim = mesParaData(somarMeses(mes, 1));
  const saem = (
    await c.query<{ n: number }>(
      `select count(*)::int as n from alocacao a
        where a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.origem = 'pre_escala' and not ${NA_PERMUTA}
          and (a.escala_id = $1 or (a.escala_id is null and a.servico_id = any($5::uuid[])))`,
      [escalaId, unidadeId, inicio, fim, expediente],
    )
  ).rows[0]!.n;
  const remocoes = (
    await c.query<{ n: number }>(
      `select count(*)::int as n from remocao r
        where r.unidade_id = $2 and r.data >= $3::date and r.data < $4::date
          and ((r.escala_id = $1 and r.servico_id = any($5::uuid[])) or (r.escala_id is null and r.servico_id = any($6::uuid[])))`,
      [escalaId, unidadeId, inicio, fim, pronto, expediente],
    )
  ).rows[0]!.n;
  const ficam = (
    await c.query<{ tipo: string; n: number }>(
      `select s.tipo, count(*)::int as n from alocacao a join servico s on s.id = a.servico_id
        where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and (a.origem <> 'pre_escala' or ${NA_PERMUTA}) group by s.tipo`,
      [escalaId, unidadeId, inicio, fim],
    )
  ).rows;
  const de = (tipo: string) => ficam.find((f) => f.tipo === tipo)?.n ?? 0;
  const total = ficam.reduce((s, f) => s + f.n, 0);
  const estado = estadoJaLido ?? (await estadoDoMes(c, escalaId, mes, unidadeId));
  const motivo = hojeRecife() >= inicio ? MSG_ZERAR_ANTES_DO_MES : estado.estado !== 'rascunho' ? MSG_ZERAR_EM_RASCUNHO : saem === 0 ? MSG_NADA_PARA_ZERAR : null;
  return { pode: motivo === null, motivo, saem, remocoes, expedienteFica, ficam: { total, pjes: de('pjes'), diarias: de('diaria'), trocas: total - de('pjes') - de('diaria') } };
}

/**
 * Zera o mês, numa transação, com a trava da pré-escala (gerar e zerar não correm juntos) e o estado lido para alterar. Fora das condições, `Recusa` com o motivo (a rota responde 409). Devolve quantos
 * serviços saíram; os acúmulos saem junto, em cascata.
 */
export async function zerar(tx: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<{ sairam: number }> {
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`pre-escala|${escalaId}|${mes}`]);
  const estado = await estadoParaAlterar(tx, escalaId, mes, unidadeId);
  const previa = await previaDoZerar(tx, escalaId, unidadeId, mes, estado);
  if (!previa.pode) throw new Recusa(previa.motivo!);
  const { pronto, expediente } = await servicosDoZerar(tx, escalaId, unidadeId, mes);
  const inicio = mesParaData(mes);
  const fim = mesParaData(somarMeses(mes, 1));
  const apagadas = await tx.query<{ id: string }>(
    `delete from alocacao a
      where a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date and a.origem = 'pre_escala' and not ${NA_PERMUTA}
        and (a.escala_id = $1 or (a.escala_id is null and a.servico_id = any($5::uuid[])))
      returning a.id`,
    [escalaId, unidadeId, inicio, fim, expediente],
  );
  await tx.query(
    `delete from remocao r
      where r.unidade_id = $2 and r.data >= $3::date and r.data < $4::date
        and ((r.escala_id = $1 and r.servico_id = any($5::uuid[])) or (r.escala_id is null and r.servico_id = any($6::uuid[])))`,
    [escalaId, unidadeId, inicio, fim, pronto, expediente],
  );
  return { sairam: apagadas.rows.length };
}
