// 6.300 (etapa 1 da migração da herança): o serviço que cumpre cada papel na unidade, no lugar do nome do serviço. Três papéis: o rodízio das equipes do Pronto (hoje o Pronto), o Serviço Administrativo
// do Adm (hoje o Expediente) e o Serviço Operacional do Adm (hoje o Saldo). O valor que vale é o da unidade mais próxima, subindo a árvore (a unidade que não tem linha herda da de cima); nenhum
// resultado muda em relação ao nome. O papel vale pela unidade do registro: a alocação pela `alocacao.unidade_id`, a escala pela unidade dela e o militar pela lotação no dia.
import { NOME_DO_PAPEL, PapelDoServico, type ServicoDoPapelDaUnidade } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';

export const PAPEIS_DO_SERVICO = PapelDoServico.options;
export type { PapelDoServico };


/**
 * Um trecho de SQL que dá o id do serviço do papel para a unidade (`unidadeSql` é uma expressão: `a.unidade_id`, `$1`…): a linha da unidade mais próxima, subindo a árvore. Cabe em qualquer `select` e
 * `where`, para as leituras em lote (a pré-escala, o painel). Sem linha em nenhuma unidade do caminho, dá nulo.
 */
export const servicosDosPapeisSql = (papel: PapelDoServico, unidadeSql: string): string =>
  `(select p.servico_id from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = ${unidadeSql} where p.papel = '${papel}' and up.caminho @> alvo.caminho order by nlevel(up.caminho) desc limit 1)`;

/** Os três papéis da unidade de uma vez, numa consulta só (uma por pedido): o id do serviço de cada um, ou nulo se nenhuma unidade do caminho o define. */
export async function servicosDosPapeis(c: Consulta, unidadeId: string): Promise<Record<PapelDoServico, string | null>> {
  const { rows } = await c.query<{ papel: PapelDoServico; servico_id: string }>(
    `select distinct on (p.papel) p.papel, p.servico_id
       from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = $1
      where up.caminho @> alvo.caminho order by p.papel, nlevel(up.caminho) desc`,
    [unidadeId],
  );
  const dos: Record<PapelDoServico, string | null> = { rodizio: null, administrativo: null, operacional: null };
  for (const r of rows) dos[r.papel] = r.servico_id;
  return dos;
}

/**
 * O serviço cumpre o papel para a unidade? É um trecho de SQL booleano (nunca nulo): o serviço é o de alguma unidade do caminho da unidade (a dela e as de cima) ou é adaptação (6.98.6) de um deles. É o que
 * as conferências do REGISTRO usam (a alocação, a remoção): a escala da unidade pode ligar o serviço de cima mesmo quando ela tem a própria cópia, e a alocação gravada antes da cópia guarda o id de cima; pelo
 * nome, os dois contavam. `servicosDosPapeisSql`, ao contrário, dá o serviço que se LANÇA (o da unidade mais próxima).
 */
export const ehDoPapelSql = (papel: PapelDoServico, servicoSql: string, unidadeSql: string): string =>
  `exists (select 1 from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = ${unidadeSql}
            where p.papel = '${papel}' and up.caminho @> alvo.caminho and (p.servico_id = ${servicoSql} or p.servico_id = (select ad.adapta_id from servico ad where ad.id = ${servicoSql})))`;

/**
 * 6.310: o serviço é o do rodízio que se LANÇA na unidade no mês: o da unidade mais próxima, na adaptação que vale no mês (como o expediente da pré-escala). É para o que a pré-escala e as funções padrão
 * planejam; `ehDoPapelSql` (qualquer serviço do caminho) fica para o que já está gravado. Com a unidade tendo trocado o rodízio, o serviço de cima, ainda na escala, deixa de receber equipe.
 */
export const rodizioQueSeLanca = (servicoSql: string, unidadeSql: string, mesSql: string): string =>
  `(${servicoSql} = servico_em_vigor(${servicosDosPapeisSql('rodizio', unidadeSql)}, ${unidadeSql}, ${mesSql}::date))`;

/**
 * 6.310: os papéis que cada serviço cumpre (o que o protege na ficha e na planilha): os dele (linhas de `servico_do_papel`) e, se é adaptação (6.98.6), os da origem, mas só enquanto a origem for o papel
 * EFETIVO da unidade da cópia (trocado o papel na unidade, a cópia deixa de ser o papel e volta a se desativar). Na ordem rodízio, administrativo, operacional.
 */
export async function papeisDosServicos(c: Consulta, ids: string[]): Promise<Map<string, PapelDoServico[]>> {
  const achados = new Map<string, Set<PapelDoServico>>();
  if (!ids.length) return new Map();
  const juntar = (id: string, papel: PapelDoServico) => achados.set(id, (achados.get(id) ?? new Set()).add(papel));
  for (const r of (await c.query<{ id: string; papel: PapelDoServico }>('select servico_id as id, papel from servico_do_papel where servico_id = any($1::uuid[])', [ids])).rows) juntar(r.id, r.papel);
  const copias = (
    await c.query<{ id: string; unidade_id: string; origem: string; papel: PapelDoServico }>(
      'select x.id, x.unidade_id, x.adapta_id as origem, p.papel from servico x join servico_do_papel p on p.servico_id = x.adapta_id where x.id = any($1::uuid[])',
      [ids],
    )
  ).rows;
  const efetivos = new Map<string, Record<PapelDoServico, string | null>>();
  for (const r of copias) {
    if (!efetivos.has(r.unidade_id)) efetivos.set(r.unidade_id, await servicosDosPapeis(c, r.unidade_id));
    if (efetivos.get(r.unidade_id)![r.papel] === r.origem) juntar(r.id, r.papel);
  }
  return new Map([...achados].map(([id, papeis]) => [id, PAPEIS_DO_SERVICO.filter((p) => papeis.has(p))]));
}

/**
 * 6.310: o serviço já cumpre OUTRO papel que não `papel`, para a unidade `unidadeId`? Vale o serviço de qualquer unidade do caminho (o que `ehDoPapelSql` aceita), as adaptações dele e a linha própria de uma
 * unidade de baixo. É o que impede o mesmo serviço de ser dois papéis; devolve o outro papel, ou nulo.
 */
export async function outroPapelDoServico(c: Consulta, unidadeId: string, papel: PapelDoServico, servicoId: string): Promise<PapelDoServico | null> {
  const origem = (await c.query<{ adapta_id: string | null }>('select adapta_id from servico where id = $1', [servicoId])).rows[0]?.adapta_id ?? null;
  for (const outro of PAPEIS_DO_SERVICO) {
    if (outro === papel) continue;
    const doCaminho = await servicosDoPapelNoCaminho(c, outro, unidadeId);
    if (doCaminho.includes(servicoId) || (origem !== null && doCaminho.includes(origem))) return outro;
    const embaixo = await c.query(
      'select 1 from servico_do_papel p join unidade d on d.id = p.unidade_id join unidade alvo on alvo.id = $1 where p.papel = $2 and d.caminho <@ alvo.caminho and p.servico_id = $3 limit 1',
      [unidadeId, outro, servicoId],
    );
    if (embaixo.rows.length) return outro;
  }
  return null;
}

/** O serviço cumpre algum dos três papéis (rodízio, administrativo ou operacional) para a unidade? Trecho de SQL booleano, como `ehDoPapelSql`. */
export const ehDeAlgumPapelSql = (servicoSql: string, unidadeSql: string): string =>
  `(${PAPEIS_DO_SERVICO.map((papel) => ehDoPapelSql(papel, servicoSql, unidadeSql)).join(' or ')})`;

/** Os serviços que cumprem o papel em alguma unidade do caminho da unidade (a dela e as de cima): o que "zerar" e as leituras em lote precisam reconhecer. */
export async function servicosDoPapelNoCaminho(c: Consulta, papel: PapelDoServico, unidadeId: string): Promise<string[]> {
  const { rows } = await c.query<{ servico_id: string }>(
    `select p.servico_id from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = $2 where p.papel = $1 and up.caminho @> alvo.caminho
     union select ad.id from servico_do_papel p join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = $2 join servico ad on ad.adapta_id = p.servico_id where p.papel = $1 and up.caminho @> alvo.caminho`,
    [papel, unidadeId],
  );
  return rows.map((r) => r.servico_id);
}

/**
 * Os três papéis na unidade para a tela (a aba Equipes): o serviço, o nome dele e quem o define (a unidade mais próxima que tem a linha). Uma consulta dos papéis mais o rótulo da unidade que define.
 */
export async function papeisDaUnidade(c: Consulta, unidadeId: string): Promise<ServicoDoPapelDaUnidade[]> {
  const { rows } = await c.query<{ papel: PapelDoServico; servico_id: string; servico: string; unidade_id: string }>(
    `select distinct on (p.papel) p.papel, p.servico_id, btrim(s.nome) as servico, p.unidade_id
       from servico_do_papel p join servico s on s.id = p.servico_id join unidade up on up.id = p.unidade_id join unidade alvo on alvo.id = $1
      where up.caminho @> alvo.caminho order by p.papel, nlevel(up.caminho) desc`,
    [unidadeId],
  );
  const rotulos = rows.length ? await rotuloDaLotacao(c, [...new Set(rows.map((r) => r.unidade_id))], hojeRecife()) : new Map<string, string>();
  return PAPEIS_DO_SERVICO.map((papel): ServicoDoPapelDaUnidade => {
    const r = rows.find((x) => x.papel === papel);
    return r
      ? { papel, servicoId: r.servico_id, servico: r.servico, deQuem: rotulos.get(r.unidade_id) ?? null, propria: r.unidade_id === unidadeId }
      : { papel, servicoId: null, servico: null, deQuem: null, propria: false };
  });
}

export { NOME_DO_PAPEL };
