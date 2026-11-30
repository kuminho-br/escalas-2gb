// A leitura das competências em vigor (6.93), sem as rotas: `acesso.ts` a usa em `podeNoAssunto`, e as rotas (competencias.ts) a reexportam. A competência vale para a unidade e as de baixo,
// e a mais próxima em vigor vence, sem somar.
import type { Alcance, Assunto } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export const VIGENTE_EM = (c: string, h: string) => `${c}.desde <= ${h}::date and (${c}.ate is null or ${c}.ate >= ${h}::date)`;

export type CompetenciaEmVigor = { alcance: Alcance; alcanceUnidadeId: string | null; daUnidadeId: string };

/** A competência do assunto que vale para a unidade em `hoje`: a da própria unidade ou a da mais próxima acima. null se nenhuma está em vigor. */
export async function competenciaEmVigor(c: Consulta, unidadeId: string, assunto: Assunto, hoje: string): Promise<CompetenciaEmVigor | null> {
  const { rows } = await c.query<{ alcance: Alcance; alcance_unidade_id: string | null; da_unidade_id: string }>(
    `select k.alcance, k.alcance_unidade_id, k.unidade_id as da_unidade_id
       from competencia k join unidade a on a.id = k.unidade_id join unidade u on u.id = $1
      where a.caminho @> u.caminho and k.assunto = $2 and ${VIGENTE_EM('k', '$3')}
      order by nlevel(a.caminho) desc limit 1`,
    [unidadeId, assunto, hoje],
  );
  const k = rows[0];
  return k ? { alcance: k.alcance, alcanceUnidadeId: k.alcance_unidade_id, daUnidadeId: k.da_unidade_id } : null;
}

/** A unidade cuja árvore é o alcance do assunto para `unidadeId`: ela mesma (própria árvore) ou a unidade fixa. null se nenhuma competência está em vigor. */
export async function alcanceDe(c: Consulta, unidadeId: string, assunto: Assunto, hoje: string): Promise<string | null> {
  const k = await competenciaEmVigor(c, unidadeId, assunto, hoje);
  if (!k) return null;
  return k.alcance === 'propria_arvore' ? unidadeId : k.alcanceUnidadeId;
}

/** A unidade que a seção assessora: a primeira acima cujo tipo aparece na lotação (pula a divisão). null na raiz. */
export async function unidadeAssessorada(c: Consulta, unidadeId: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string }>(
    `select a.id from unidade a join unidade u on u.id = $1 left join tipo_unidade t on t.codigo = a.tipo
      where a.caminho @> u.caminho and a.id <> u.id and coalesce(t.aparece_na_lotacao, true) order by nlevel(a.caminho) desc limit 1`,
    [unidadeId],
  );
  return rows[0]?.id ?? null;
}
