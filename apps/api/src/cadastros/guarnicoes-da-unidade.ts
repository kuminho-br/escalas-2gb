// 9.1.2: as guarnições cadastradas de um modelo numa unidade (ABS - SEDE e ABS - QCG são duas guarnições do modelo ABS). O modelo é o molde; a guarnição é o que a unidade põe na rua, com o nome dela.
// A guarnição pertence ao modelo de ORIGEM (G6): a adaptação do modelo é outro modelo, mas a alocação dela cai na mesma guarnição da meta.
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/recusa.ts';

export const MSG_ESCOLHA_A_GUARNICAO = 'Este modelo tem mais de uma guarnição na unidade: escolha qual.';

export type GuarnicaoDaUnidade = { id: string; modeloId: string; nome: string; ativa: boolean };

/**
 * A guarnição que vale para o modelo na unidade quando quem grava não diz qual: a ativa, se há uma só; se não há nenhuma, cria a do nome do modelo ("<modelo> 2", "<modelo> 3"… se o nome
 * é de uma desativada). Com mais de uma ativa, `Recusa` com a frase de escolher. É a mesma regra do gatilho de transição do banco (`guarnicao_da_unidade`, migração 0138), que a API repete para recusar
 * antes de o banco recusar.
 */
export async function guarnicaoPadrao(c: Consulta, modeloId: string, unidadeId: string): Promise<string> {
  const { n } = (await c.query<{ n: number }>('select count(*)::int as n from guarnicao g where g.unidade_id = $2 and g.ativa and g.modelo_id = any (cadeia_do_modelo($1))', [modeloId, unidadeId])).rows[0]!;
  if (n > 1) throw new Recusa(MSG_ESCOLHA_A_GUARNICAO);
  return (await c.query<{ id: string }>('select guarnicao_da_unidade($1, $2) as id', [modeloId, unidadeId])).rows[0]!.id;
}

/**
 * A guarnição de uma vaga que está sendo gravada: a que veio, conferida (é do modelo ou de uma adaptação dele, é da unidade e está ativa), ou a padrão do modelo na unidade. Sem modelo (o militar
 * no turno sem vaga), não há guarnição.
 */
export async function guarnicaoDaVaga(c: Consulta, modeloId: string | null | undefined, unidadeId: string, guarnicaoId?: string | null): Promise<string | null> {
  if (!modeloId) return null;
  if (!guarnicaoId) return guarnicaoPadrao(c, modeloId, unidadeId);
  const g = (await c.query<{ unidade_id: string; ativa: boolean; do_modelo: boolean }>('select g.unidade_id, g.ativa, g.modelo_id = any (cadeia_do_modelo($2)) as do_modelo from guarnicao g where g.id = $1', [guarnicaoId, modeloId])).rows[0];
  if (!g?.do_modelo) throw new Recusa('Esta guarnição não é deste modelo.');
  if (g.unidade_id !== unidadeId) throw new Recusa('Esta guarnição é de outra unidade.');
  if (!g.ativa) throw new Recusa('Esta guarnição está desativada.');
  return guarnicaoId;
}

/** As guarnições da unidade (ativas e desativadas), na ordem em que foram cadastradas; com `modeloIds`, só as dos modelos de origem dados. */
export async function guarnicoesDaUnidade(c: Consulta, unidadeId: string, modeloIds?: string[]): Promise<GuarnicaoDaUnidade[]> {
  const { rows } = await c.query<GuarnicaoDaUnidade>(
    `select g.id, g.modelo_id as "modeloId", g.nome, g.ativa from guarnicao g
      where g.unidade_id = $1 and ($2::uuid[] is null or g.modelo_id = any ($2::uuid[]))
      order by g.criada_em, g.id`,
    [unidadeId, modeloIds ?? null],
  );
  return rows;
}
