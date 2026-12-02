// Peças das competências sem as rotas (6.93.1): a vigência e a unidade assessorada. A soma da hierarquia com as competências (quem cuida de quê) é `podeNoAssunto`/`alcancesDe`, em acesso.ts.
import type { Consulta } from '../banco/banco.ts';

export const VIGENTE_EM = (c: string, h: string) => `${c}.desde <= ${h}::date and (${c}.ate is null or ${c}.ate >= ${h}::date)`;

/** A unidade que a seção assessora: a primeira acima cujo tipo aparece na lotação (pula a divisão). null na raiz. */
export async function unidadeAssessorada(c: Consulta, unidadeId: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string }>(
    `select a.id from unidade a join unidade u on u.id = $1 left join tipo_unidade t on t.codigo = a.tipo
      where a.caminho @> u.caminho and a.id <> u.id and coalesce(t.aparece_na_lotacao, true) order by nlevel(a.caminho) desc limit 1`,
    [unidadeId],
  );
  return rows[0]?.id ?? null;
}
