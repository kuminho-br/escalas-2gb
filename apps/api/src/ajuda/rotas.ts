// A ajuda das telas de escalas (6.91): GET /unidades/:u/ajuda (os textos em vigor, só com sessão), PUT /unidades/:u/ajuda/:chave (grava o texto da unidade) e DELETE (volta ao texto de cima),
// os dois para quem tem gestão naquela unidade (ou acima). A leitura não pede nível: a ajuda não é dado sensível, e quem só consulta a unidade também vê a Grade.
import { ChaveDeAjudaEsquema, CHAVES_DE_AJUDA, NovoTextoDeAjuda, ROTULO_DA_AJUDA, type ChaveDeAjuda, type TextoDeAjuda } from 'contratos';
import { Hono } from 'hono';
import { exigirPapel, exigirSessao, GESTAO, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { TEXTOS_INICIAIS } from './textos-iniciais.ts';
import { exigirSemTrava } from '../travas/travas.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAVE_INVALIDA = { erro: 'Esta ajuda não existe.', campos: { chave: 'Esta ajuda não existe.' } };

/** Os textos em vigor numa unidade: por chave, o da própria unidade ou o da unidade de cima mais próxima que tenha (o caminho da árvore), ou o inicial. Null se a unidade não existe. */
export async function textosEmVigor(c: Consulta, unidadeId: string): Promise<TextoDeAjuda[] | null> {
  if (!UUID.test(unidadeId) || !(await c.query('select 1 from unidade where id = $1', [unidadeId])).rows.length) return null;
  const { rows } = await c.query<{ chave: string; texto: string; unidade_id: string; sigla: string; nivel: number }>(
    `select h.chave, h.texto, h.unidade_id, a.sigla, nlevel(a.caminho) as nivel
       from ajuda_texto h join unidade a on a.id = h.unidade_id join unidade u on u.id = $1
      where a.caminho @> u.caminho`,
    [unidadeId],
  );
  return CHAVES_DE_AJUDA.map((chave): TextoDeAjuda => {
    const linha = rows.filter((r) => r.chave === chave).sort((x, y) => y.nivel - x.nivel)[0];
    const base = { chave, rotulo: ROTULO_DA_AJUDA[chave] };
    if (!linha) return { ...base, texto: TEXTOS_INICIAIS[chave], origem: 'inicial', deQuem: null };
    return { ...base, texto: linha.texto, origem: linha.unidade_id === unidadeId ? 'propria' : 'herdada', deQuem: { id: linha.unidade_id, sigla: linha.sigla } };
  });
}

export function rotasAjuda(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/ajuda', exigirSessao(dep.banco, dep.auth));
  r.use('/unidades/:u/ajuda/*', exigirSessao(dep.banco, dep.auth));

  r.get('/unidades/:u/ajuda', async (c) => {
    const lista = await textosEmVigor(dep.banco, c.req.param('u'));
    return lista ? c.json(lista) : c.json({ erro: 'Unidade não encontrada.' }, 404);
  });

  r.put('/unidades/:u/ajuda/:chave', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'ajuda');
    if (travado) return travado;
    const chave = ChaveDeAjudaEsquema.safeParse(c.req.param('chave'));
    if (!chave.success) return c.json(CHAVE_INVALIDA, 400);
    const corpo = await lerCorpo(c, NovoTextoDeAjuda);
    if (!corpo.ok) return corpo.resposta;
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        tx.query(
          `insert into ajuda_texto (unidade_id, chave, texto, atualizado_por) values ($1, $2, $3, $4)
           on conflict (unidade_id, chave) do update set texto = excluded.texto, atualizado_por = excluded.atualizado_por, atualizado_em = now()`,
          [u, chave.data, corpo.dados.texto, c.get('usuarioId')],
        ),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.json((await textosEmVigor(dep.banco, u))!.find((t) => t.chave === (chave.data as ChaveDeAjuda))!);
  });

  r.delete('/unidades/:u/ajuda/:chave', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'ajuda');
    if (travado) return travado;
    const chave = ChaveDeAjudaEsquema.safeParse(c.req.param('chave'));
    if (!chave.success) return c.json(CHAVE_INVALIDA, 400);
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from ajuda_texto where unidade_id = $1 and chave = $2', [u, chave.data]));
    return c.body(null, 204);
  });

  return r;
}
