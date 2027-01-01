// O catálogo do ESE (6.264.1): as opções de lista do sistema antigo de escalas, que os campos de equivalência dos cadastros escolhem. Todo nível de acesso lê; só o administrador altera.
// O item não se apaga: desativa-se (`ativo = false`). O item inativo continua valendo onde já está marcado, mas não aparece para escolher.
import { EdicaoItemDoEse, MSG_ITEM_EM_USO, NovoItemDoEse, TIPOS_DO_ESE, type ItemDoEse, type TipoDeItemDoEse } from 'contratos';
import { Hono } from 'hono';
import { exigirAdministradorRaiz, exigirAlgumPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUNAS = `id, tipo, nome, codigo_ese as "codigoEse", pai_id as "paiId", so_no_editar as "soNoEditar", ativo, ordem`;
/** O tipo do item de cima, por tipo de item (só o lançamento e a função têm pai). */
const TIPO_DO_PAI: Partial<Record<TipoDeItemDoEse, TipoDeItemDoEse>> = { lancamento: 'grupo', funcao: 'lancamento' };
const NOME_DO_PAI: Partial<Record<TipoDeItemDoEse, string>> = { lancamento: 'o grupo', funcao: 'o lançamento' };

export const itemDoEse = async (c: Consulta, id: string): Promise<ItemDoEse | undefined> =>
  UUID.test(id) ? (await c.query<ItemDoEse>(`select ${COLUNAS} from ese_item where id = $1`, [id])).rows[0] : undefined;

/** O item está marcado em algum cadastro (unidade, bloco do ESE de uma guarnição, função do bloco, serviço ou turno)? A 6.268.1 trocou as colunas antigas da guarnição pelos blocos por unidade. */
export async function itemEstaEmUso(c: Consulta, id: string): Promise<boolean> {
  const { rows } = await c.query<{ em_uso: boolean }>(
    `select (exists (select 1 from unidade where ese_ome_id = $1 or ese_ponto_base_id = $1)
          or exists (select 1 from modelo_guarnicao_ese where lancamento_id = $1)
          or exists (select 1 from modelo_guarnicao_ese_funcao where ese_funcao_id = $1)
          or exists (select 1 from servico where ese_categoria_id = $1)
          or exists (select 1 from turno where ese_turno_id = $1)) as em_uso`,
    [id],
  );
  return rows[0]!.em_uso;
}

/** 400 por campo se `paiId` não é o item de cima que o tipo pede (o grupo para o lançamento, o lançamento para a função). */
async function recusaDoPai(c: Consulta, tipo: TipoDeItemDoEse, paiId: string): Promise<Record<string, string> | null> {
  const esperado = TIPO_DO_PAI[tipo];
  if (!esperado) return { paiId: 'Este tipo de item não tem item de cima.' };
  const pai = await itemDoEse(c, paiId);
  return pai?.tipo === esperado ? null : { paiId: `Escolha ${NOME_DO_PAI[tipo]}.` };
}

export function rotasDoCatalogoDoEse(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  for (const caminho of ['/ese/itens', '/ese/itens/*']) r.use(caminho, exigirSessao(dep.banco, dep.auth));

  // todos os itens, os inativos também (a tela do catálogo os mostra e a dos cadastros os esconde)
  r.get('/ese/itens', async (c) => {
    const negado = await exigirAlgumPapel(c);
    if (negado) return negado;
    const { rows } = await c.get('banco').query<ItemDoEse>(`select ${COLUNAS} from ese_item order by array_position($1::text[], tipo), ordem, nome`, [TIPOS_DO_ESE]);
    return c.json(rows);
  });

  r.post('/ese/itens', async (c) => {
    const negado = await exigirAdministradorRaiz(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoItemDoEse);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.paiId) {
      const campos = await recusaDoPai(c.get('banco'), d.tipo, d.paiId);
      if (campos) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    }
    try {
      const item = await comUsuario(c.get('banco'), c.get('usuarioId'), async (tx) =>
        (
          await tx.query<ItemDoEse>(
            // sem `ordem`, o item vai para o fim da lista do mesmo tipo e do mesmo item de cima
            `insert into ese_item (tipo, nome, codigo_ese, pai_id, so_no_editar, ordem)
             values ($1, $2, $3, $4, coalesce($5, false), coalesce($6, (select coalesce(max(ordem), 0) + 1 from ese_item where tipo = $1 and pai_id is not distinct from $4::uuid)))
             returning ${COLUNAS}`,
            [d.tipo, d.nome, d.codigoEse ?? null, d.paiId ?? null, d.soNoEditar ?? null, d.ordem ?? null],
          )
        ).rows[0]!,
      );
      return c.json(item, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': `Já existe "${d.nome}" nesta lista do ESE.` });
    }
  });

  r.patch('/ese/itens/:id', async (c) => {
    const negado = await exigirAdministradorRaiz(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, EdicaoItemDoEse);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const banco = c.get('banco');
    const atual = await itemDoEse(banco, c.req.param('id'));
    if (!atual) return c.json({ erro: 'Item do ESE não encontrado.' }, 404);
    if (d.soNoEditar && atual.tipo !== 'funcao') return c.json({ erro: 'Confira os campos destacados.', campos: { soNoEditar: 'A marca "só no Editar" é só das funções.' } }, 400);
    const mudaOPai = d.paiId !== undefined && d.paiId !== atual.paiId;
    if (mudaOPai) {
      const campos = await recusaDoPai(banco, atual.tipo, d.paiId!);
      if (campos) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
      // mudar o item de cima de quem já está marcado desfaria o caminho que o cadastro usa (grupo › lançamento › função)
      if (await itemEstaEmUso(banco, atual.id)) return c.json({ erro: MSG_ITEM_EM_USO }, 409);
    }
    const nome = d.nome ?? atual.nome;
    try {
      const item = await comUsuario(banco, c.get('usuarioId'), async (tx) =>
        (
          await tx.query<ItemDoEse>(
            `update ese_item set nome = $2, codigo_ese = case when $3::boolean then $4 else codigo_ese end, pai_id = coalesce($5::uuid, pai_id),
                    so_no_editar = coalesce($6, so_no_editar), ativo = coalesce($7, ativo), ordem = coalesce($8, ordem)
              where id = $1 returning ${COLUNAS}`,
            [atual.id, nome, d.codigoEse !== undefined, d.codigoEse ?? null, d.paiId ?? null, d.soNoEditar ?? null, d.ativo ?? null, d.ordem ?? null],
          )
        ).rows[0]!,
      );
      return c.json(item);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, { '23505': `Já existe "${nome}" nesta lista do ESE.` });
    }
  });

  return r;
}
