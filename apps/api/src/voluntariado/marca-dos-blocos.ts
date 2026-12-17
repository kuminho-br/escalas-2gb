// A marca "Entra nos blocos" por unidade (6.236). A dona da escala guarda a marca na coluna `escala.monta_blocos_voluntariado`; cada unidade de baixo pode ter a sua, em `marca_de_blocos`. Para a
// unidade U vale a marca da unidade mais próxima de U (ela mesma ou uma acima) que marcou, desde que essa unidade não esteja estritamente abaixo de uma que trava o Voluntariado (a trava de cima deixa
// as marcas de baixo guardadas, sem valer: tirar a trava as devolve); sem nenhuma, vale a coluna da dona.
import type { Consulta } from '../banco/banco.ts';

/**
 * O pedaço do WHERE que diz que a unidade `a` (uma linha de `marca_de_blocos` que vale para a unidade lida) não está estritamente abaixo de uma unidade com a trava ativa do tema Voluntariado.
 * Os apelidos dos pedaços de baixo (`tv`, `ut`) são só desta função.
 */
const SEM_TRAVA_ACIMA = (a: string): string =>
  `not exists (select 1 from trava tv join unidade ut on ut.id = tv.unidade_id
                where tv.assunto = 'voluntariado' and tv.item_id is null and tv.retirada_em is null and ut.caminho @> ${a}.caminho and ut.id <> ${a}.id)`;

/**
 * A expressão SQL boolean da marca que vale para a unidade `unidade` na escala `escala` (cada um, uma expressão SQL: `e.id`, `$3`). Os apelidos de dentro (`mb`, `ua`, `ub`, `ed`) são só dela, e a
 * expressão de fora pode usar os que quiser.
 */
export function marcaDosBlocosSql(escala: string, unidade: string): string {
  return `coalesce(
    (select mb.monta from marca_de_blocos mb join unidade ua on ua.id = mb.unidade_id join unidade ub on ub.id = ${unidade}
      where mb.escala_id = ${escala} and ua.caminho @> ub.caminho and ${SEM_TRAVA_ACIMA('ua')}
      order by nlevel(ua.caminho) desc limit 1),
    (select ed.monta_blocos_voluntariado from escala ed where ed.id = ${escala}))`;
}

/**
 * A unidade cuja marca vale para `unidade` em cada escala, entre as unidades de baixo da dona: a própria ou a mais próxima acima que marcou e não está sob a trava do Voluntariado. Sem a linha da
 * escala no mapa, quem decide é a dona. Uma consulta só para várias escalas.
 */
export async function quemMarcou(c: Consulta, escalaIds: string[], unidadeId: string): Promise<Map<string, { unidadeId: string; sigla: string }>> {
  if (!escalaIds.length) return new Map();
  const { rows } = await c.query<{ escala_id: string; unidade_id: string; sigla: string }>(
    `select distinct on (mb.escala_id) mb.escala_id, ua.id as unidade_id, ua.sigla
       from marca_de_blocos mb join unidade ua on ua.id = mb.unidade_id join unidade ub on ub.id = $2
      where mb.escala_id = any($1::uuid[]) and ua.caminho @> ub.caminho and ${SEM_TRAVA_ACIMA('ua')}
      order by mb.escala_id, nlevel(ua.caminho) desc`,
    [escalaIds, unidadeId],
  );
  return new Map(rows.map((r) => [r.escala_id, { unidadeId: r.unidade_id, sigla: r.sigla }]));
}

/** A marca que a unidade receberia sem a linha dela: a da unidade acima mais próxima que marcou (e vale), ou a da dona; e a sigla de quem a decide. */
export async function marcaQueVem(c: Consulta, escalaId: string, unidadeId: string): Promise<{ monta: boolean; deSigla: string }> {
  const de = (
    await c.query<{ monta: boolean; sigla: string }>(
      `select mb.monta, ua.sigla
         from marca_de_blocos mb join unidade ua on ua.id = mb.unidade_id join unidade ub on ub.id = $2
        where mb.escala_id = $1 and ua.caminho @> ub.caminho and ua.id <> ub.id and ${SEM_TRAVA_ACIMA('ua')}
        order by nlevel(ua.caminho) desc limit 1`,
      [escalaId, unidadeId],
    )
  ).rows[0];
  if (de) return { monta: de.monta, deSigla: de.sigla };
  const dona = (await c.query<{ monta: boolean; sigla: string }>('select e.monta_blocos_voluntariado as monta, un.sigla from escala e join unidade un on un.id = e.unidade_id where e.id = $1', [escalaId])).rows[0]!;
  return { monta: dona.monta, deSigla: dona.sigla };
}
