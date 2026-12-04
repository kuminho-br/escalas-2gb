// O acervo do quiz (6.118): os temas (pastas) da unidade e os baralhos de cada um.
import type { TemaDoQuiz } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export async function temasDaUnidade(c: Consulta, unidadeId: string): Promise<TemaDoQuiz[]> {
  const { rows } = await c.query<{ id: string; nome: string; tema_pai_id: string | null; baralhos: number }>(
    `select t.id, t.nome, t.tema_pai_id, (select count(*)::int from quiz_baralho b where b.tema_id = t.id) as baralhos
       from quiz_tema t where t.unidade_id = $1 order by lower(t.nome)`,
    [unidadeId],
  );
  return rows.map((r) => ({ id: r.id, nome: r.nome, temaPaiId: r.tema_pai_id, baralhos: r.baralhos }));
}

export async function criarTema(tx: Consulta, unidadeId: string, usuarioId: string, nome: string, temaPaiId: string | null): Promise<string> {
  return (await tx.query<{ id: string }>('insert into quiz_tema (unidade_id, nome, tema_pai_id, criado_por) values ($1, $2, $3, $4) returning id', [unidadeId, nome, temaPaiId, usuarioId])).rows[0]!.id;
}
