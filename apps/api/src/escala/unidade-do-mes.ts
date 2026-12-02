// A unidade do mês (6.98.4): a escala do mês é da escala, da unidade e do mês. Toda rota `/escalas/:id/...` do mês aceita `?unidade=<id>`: sem ela, a unidade é a dona da escala (como antes); com ela,
// precisa ser a dona ou uma unidade abaixo dela. O acesso é conferido na unidade do mês, e não na dona.
import type { Context } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import type { Banco, Consulta } from '../banco/banco.ts';

export const MSG_ESCALA_FORA = 'Esta escala não é desta unidade nem de uma acima dela.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A unidade do mês e a dona da escala; `'nao-encontrada'` se a escala não existe, `'fora'` se a unidade pedida não é a dona nem está abaixo dela. */
export async function resolverUnidadeDoMes(c: Consulta, escalaId: string, pedida: string | undefined): Promise<{ unidadeId: string; donaId: string } | 'nao-encontrada' | 'fora'> {
  if (!UUID.test(escalaId)) return 'nao-encontrada';
  const dona = (await c.query<{ unidade_id: string }>('select unidade_id from escala where id = $1', [escalaId])).rows[0]?.unidade_id;
  if (!dona) return 'nao-encontrada';
  if (pedida === undefined || pedida === dona) return { unidadeId: dona, donaId: dona };
  const abaixo = (await c.query('select 1 from unidade d join unidade u on u.id = $2 where d.id = $1 and d.caminho @> u.caminho', [dona, pedida])).rows.length > 0;
  return abaixo ? { unidadeId: pedida, donaId: dona } : 'fora';
}

/** Para as rotas: lê `?unidade=` e devolve a unidade do mês, ou a resposta de erro (400 unidade inválida ou fora da árvore da dona; 404 escala que não existe). */
export async function unidadeDoMes(c: Context<AmbienteApi>, banco: Banco, escalaId: string): Promise<{ unidadeId: string; donaId: string } | Response> {
  const pedida = c.req.query('unidade');
  if (pedida !== undefined && !UUID.test(pedida)) return c.json({ erro: 'Unidade inválida.' }, 400);
  const r = await resolverUnidadeDoMes(banco, escalaId, pedida);
  if (r === 'nao-encontrada') return c.json({ erro: 'Escala não encontrada.' }, 404);
  if (r === 'fora') return c.json({ erro: MSG_ESCALA_FORA }, 400);
  return r;
}
