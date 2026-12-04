// Quem faz o quê no quiz (6.118): o acervo é de quem cuida da Instrução da unidade (o nível de acesso ou a competência); ver os baralhos para conduzir, também quem pode registrar a instrução do
// dia (a regra da 6.88).
import { podeNoAssunto, unidadeAtualDoMilitar } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { podeRegistrar } from '../instrucoes/aplicacao.ts';

export const MSG_SEM_INSTRUCAO = 'Você não cuida da Instrução desta unidade.';
export const MSG_SEM_UNIDADE = 'Escolha a unidade.';

export const militarDaConta = async (c: Consulta, usuarioId: string): Promise<string | null> =>
  (await c.query<{ militar_id: string | null }>('select militar_id from usuario where id = $1 and ativo', [usuarioId])).rows[0]?.militar_id ?? null;

/** A unidade pedida ou, sem pedido, a da lotação de quem pede (ou a primeira em que tem nível). */
export async function unidadeDaPessoa(c: Consulta, usuarioId: string, pedida: string | undefined, hoje: string): Promise<string | null> {
  if (pedida) return pedida;
  const militarId = await militarDaConta(c, usuarioId);
  const lotada = militarId ? await unidadeAtualDoMilitar(c, militarId, hoje) : null;
  if (lotada) return lotada;
  return (await c.query<{ unidade_id: string }>('select unidade_id from papel_usuario where usuario_id = $1 order by desde limit 1', [usuarioId])).rows[0]?.unidade_id ?? null;
}

export const cuidaDaInstrucao = (c: Consulta, usuarioId: string, unidadeId: string, hoje: string) => podeNoAssunto(c, usuarioId, 'instrucao', { unidadeId }, hoje);

/** Conduzir (e ver os baralhos para escolher): quem cuida da Instrução, ou quem pode registrar a instrução do dia. */
export async function podeConduzir(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<boolean> {
  return (await cuidaDaInstrucao(c, usuarioId, unidadeId, hoje)) || podeRegistrar(c, unidadeId, hoje, usuarioId);
}
