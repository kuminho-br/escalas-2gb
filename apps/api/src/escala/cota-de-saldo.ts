// A cota de saldo do Adm à vista (6.38): quantos Saldos o militar tem no mês, em qualquer escala e unidade, contra o parâmetro "Saldos por militar do Adm".
import type { SaldosDoMes } from 'contratos';
import { diasDoMes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { parametroEmVigorDasUnidades } from '../cadastros/configuracoes.ts';
import { servicosDosPapeisSql } from '../cadastros/servico-do-papel.ts';

/**
 * Os saldos do mês de cada militar (os que não têm nenhum entram com 0) e o total do parâmetro. Passar do total é permitido: `feitos` pode ser maior.
 * 6.95: o total é o do parâmetro na unidade onde o militar está lotado (o período que cobre o dia 1 ou, sem ele, o mais recente que começa no mês ou antes); sem lotação, o de `unidadePadrao`.
 */
export async function cotasDeSaldo(c: Consulta, unidadePadrao: string, militarIds: string[], mes: string): Promise<Map<string, SaldosDoMes>> {
  const cotas = new Map<string, SaldosDoMes>();
  if (!militarIds.length) return cotas;
  const ids = [...new Set(militarIds)];
  const dias = diasDoMes(mes);
  const lotacoes = (
    await c.query<{ militar_id: string; unidade_id: string }>(
      `select distinct on (militar_id) militar_id, unidade_id from rastreio
        where militar_id = any($1::uuid[]) and desde <= $3::date
        order by militar_id, (desde <= $2::date and (ate is null or ate >= $2::date)) desc, desde desc`,
      [ids, dias[0]!, dias[dias.length - 1]!],
    )
  ).rows;
  const unidadeDe = new Map(lotacoes.map((l) => [l.militar_id, l.unidade_id]));
  const totais = await parametroEmVigorDasUnidades(c, [...new Set(ids.map((id) => unidadeDe.get(id) ?? unidadePadrao))], 'SALDOS_ADM_POR_MILITAR', mes);
  const { rows } = await c.query<{ militar_id: string; n: number }>(
    `select a.militar_id, count(*)::int as n
       from alocacao a join servico s on s.id = a.servico_id
      where a.militar_id = any($1::uuid[]) and a.data between $2::date and $3::date and s.id = ${servicosDosPapeisSql('operacional', 'a.unidade_id')}
      group by a.militar_id`,
    [ids, dias[0]!, dias[dias.length - 1]!],
  );
  const feitos = new Map(rows.map((r) => [r.militar_id, r.n]));
  for (const id of ids) cotas.set(id, { feitos: feitos.get(id) ?? 0, total: Number(totais.get(unidadeDe.get(id) ?? unidadePadrao)) });
  return cotas;
}
