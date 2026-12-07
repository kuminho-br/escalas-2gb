// Os links da unidade (6.128), em /api/links-da-unidade: GET (os que a conta vê), POST (cadastrar), PUT /:id (editar), DELETE /:id (retirar), GET /:id/imagem e GET /unidades (onde a conta pode cadastrar).
// As gravações levam a conta à auditoria (`comUsuario`). O ícone, o PNG e as validações são os dos links pessoais (`rotas/links-uteis.ts`).
import {
  Id, LIMITE_DE_LINKS_DA_UNIDADE, MSG_LINK_FORA_DO_ALCANCE, MSG_LINK_NAO_ENCONTRADO, MSG_UNIDADE_EXTINTA, MSG_UNIDADE_NAO_ENCONTRADA, MudarLinkDaUnidade, iniciaisDoNome, msgLimiteDeLinksDaUnidade,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, recusaDoEsquema } from '../erros.ts';
import { CamposDoEnvio, doFormulario, doJson, type Novo } from '../rotas/links-uteis.ts';
import { COLUNAS_DO_LINK, imagemVisivel, linksVisiveis, paraLinkDaUnidade, podeAlterarEm, umLink, unidadesDoAlcance, type LinhaDaUnidade } from './links.ts';

const SEM_UNIDADE = { erro: 'Informe a unidade.', campos: { unidadeId: 'Informe a unidade.' } };
const ehFormulario = (c: Context) => (c.req.header('content-type') ?? '').startsWith('multipart/form-data');

/** O `unidadeId` do pedido, no JSON ou no formulário; null se não veio um identificador. */
async function unidadeDoPedido(c: Context): Promise<string | null> {
  const bruto = ehFormulario(c) ? (await c.req.parseBody().catch(() => null))?.unidadeId : ((await c.req.json().catch(() => null)) as { unidadeId?: unknown } | null)?.unidadeId;
  const id = Id.safeParse(bruto);
  return id.success ? id.data : null;
}

/** `agora`: o relógio (os testes o trocam). */
export function rotasLinksDaUnidade(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/links-da-unidade', exigirSessao(dep.banco, dep.auth));
  r.use('/links-da-unidade/*', exigirSessao(dep.banco, dep.auth));
  const hoje = () => hojeRecife(dep.agora?.());

  r.get('/links-da-unidade', async (c) => c.json(await linksVisiveis(dep.banco, c.get('usuarioId'), hoje())));

  // onde a conta pode cadastrar: o alcance de cadastro dela (lista vazia = não cadastra)
  r.get('/links-da-unidade/unidades', async (c) => c.json(await unidadesDoAlcance(dep.banco, c.get('usuarioId'), hoje())));

  r.post('/links-da-unidade', async (c) => {
    const usuarioId = c.get('usuarioId');
    const dia = hoje();
    const unidadeId = await unidadeDoPedido(c);
    if (!unidadeId) return c.json(SEM_UNIDADE, 400);
    const unidade = (await dep.banco.query<{ sigla: string; extinta: boolean }>('select sigla, (ate is not null and ate < $2::date) as extinta from unidade where id = $1', [unidadeId, dia])).rows[0];
    if (!unidade) return c.json({ erro: MSG_UNIDADE_NAO_ENCONTRADA }, 404);
    if (unidade.extinta) return c.json({ erro: MSG_UNIDADE_EXTINTA }, 400);
    if (!(await podeAlterarEm(dep.banco, usuarioId, dia, unidadeId))) return c.json({ erro: MSG_LINK_FORA_DO_ALCANCE }, 403);
    const novo = ehFormulario(c) ? await doFormulario(c) : await doJson(c);
    if (novo instanceof Response) return novo;
    const gravado = await comUsuario(dep.banco, usuarioId, async (tx) => {
      // a linha da unidade presa até o fim: dois pedidos ao mesmo tempo não passam do limite
      await tx.query('select 1 from unidade where id = $1 for no key update', [unidadeId]);
      const { n, ultima } = (await tx.query<{ n: number; ultima: number }>('select count(*)::int as n, coalesce(max(ordem), 0)::int as ultima from link_da_unidade where unidade_id = $1', [unidadeId])).rows[0]!;
      if (n >= LIMITE_DE_LINKS_DA_UNIDADE) return null;
      const id = (
        await tx.query<{ id: string }>(
          'insert into link_da_unidade (unidade_id, autor_id, ordem, nome, endereco, icone, galeria, iniciais, cor, imagem) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id',
          [unidadeId, usuarioId, ultima + 1, novo.nome, novo.endereco, novo.icone, novo.galeria, novo.iniciais, novo.cor, novo.imagem],
        )
      ).rows[0]!.id;
      return (await tx.query<LinhaDaUnidade>(`select ${COLUNAS_DO_LINK} from link_da_unidade l join unidade u on u.id = l.unidade_id where l.id = $1`, [id])).rows[0]!;
    });
    return gravado ? c.json(paraLinkDaUnidade(gravado, true), 201) : c.json({ erro: msgLimiteDeLinksDaUnidade(unidade.sigla) }, 409);
  });

  /** O link e a permissão de alterá-lo: 404 se não existe, 403 se a conta não tem alcance de cadastro sobre a unidade dele. */
  async function doLink(c: Context<AmbienteApi>, id: string): Promise<{ resposta: Response } | { link: LinhaDaUnidade }> {
    if (!Id.safeParse(id).success) return { resposta: c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404) };
    const link = await umLink(dep.banco, id);
    if (!link) return { resposta: c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404) };
    if (!(await podeAlterarEm(dep.banco, c.get('usuarioId'), hoje(), link.unidade_id))) return { resposta: c.json({ erro: MSG_LINK_FORA_DO_ALCANCE }, 403) };
    return { link };
  }

  r.put('/links-da-unidade/:id', async (c) => {
    const acesso = await doLink(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    const atual = acesso.link;
    // o corpo: o nome e o endereço, e o ícone novo se vier (JSON: galeria ou iniciais; formulário: o PNG); sem ícone, o atual fica
    let troca: Novo | null = null;
    let nome: string;
    let endereco: string;
    if (ehFormulario(c)) {
      // o formulário traz o PNG novo; sem ele, só o nome e o endereço mudam e o ícone fica
      const form = await c.req.parseBody().catch(() => null);
      if (form && !(form.imagem instanceof File)) {
        const campos = CamposDoEnvio.safeParse({ nome: typeof form.nome === 'string' ? form.nome : '', endereco: typeof form.endereco === 'string' ? form.endereco : '' });
        if (!campos.success) return recusaDoEsquema(c, campos.error);
        ({ nome, endereco } = campos.data);
      } else {
        const novo = await doFormulario(c);
        if (novo instanceof Response) return novo;
        troca = novo;
        ({ nome, endereco } = novo);
      }
    } else {
      const corpo = await lerCorpo(c, MudarLinkDaUnidade);
      if (!corpo.ok) return corpo.resposta;
      ({ nome, endereco } = corpo.dados);
      const icone = corpo.dados.icone;
      if (icone) troca = icone.tipo === 'galeria' ? { nome, endereco, icone: 'galeria', galeria: icone.galeria, iniciais: null, cor: null, imagem: null } : { nome, endereco, icone: 'iniciais', galeria: null, iniciais: iniciaisDoNome(nome), cor: icone.cor, imagem: null };
    }
    const usuarioId = c.get('usuarioId');
    const gravou = await comUsuario(dep.banco, usuarioId, async (tx) => {
      const gravar = (extra: string, valores: unknown[]) => tx.query(`update link_da_unidade set nome = $2, endereco = $3${extra} where id = $1 returning id`, [atual.id, nome, endereco, ...valores]);
      if (troca) return gravar(', icone = $4, galeria = $5, iniciais = $6, cor = $7, imagem = $8', [troca.icone, troca.galeria, troca.iniciais, troca.cor, troca.imagem]);
      // o ícone fica; só as iniciais acompanham o nome (a cor é a mesma)
      if (atual.icone === 'iniciais') return gravar(', iniciais = $4', [iniciaisDoNome(nome)]);
      return gravar('', []);
    });
    // a retirada que chegou entre a conferência e a gravação: o link já não existe
    if (!gravou.rows.length) return c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
    const [link] = (await dep.banco.query<LinhaDaUnidade>(`select ${COLUNAS_DO_LINK} from link_da_unidade l join unidade u on u.id = l.unidade_id where l.id = $1`, [atual.id])).rows;
    return link ? c.json(paraLinkDaUnidade(link, true)) : c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
  });

  r.delete('/links-da-unidade/:id', async (c) => {
    const acesso = await doLink(c, c.req.param('id'));
    if ('resposta' in acesso) return acesso.resposta;
    const tirou = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from link_da_unidade where id = $1 returning id', [acesso.link.id]));
    // duas retiradas ao mesmo tempo: a que chegou depois acha o link já retirado
    if (!tirou.rows.length) return c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
    return c.body(null, 204);
  });

  r.get('/links-da-unidade/:id/imagem', async (c) => {
    const id = c.req.param('id');
    const achada = Id.safeParse(id).success ? await imagemVisivel(dep.banco, c.get('usuarioId'), hoje(), id) : null;
    if (!achada) return c.json({ erro: MSG_LINK_NAO_ENCONTRADO }, 404);
    // o ícone de um link da unidade pode ser trocado na edição: o navegador confere, a cada uso, se o resumo mudou (e recebe 304 se não mudou)
    const etag = `"${achada.resumo}"`;
    const cabecalhos = { 'Cache-Control': 'private, no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff' };
    if (c.req.header('if-none-match') === etag) return new Response(null, { status: 304, headers: cabecalhos });
    return new Response(new Uint8Array(achada.imagem), { headers: { ...cabecalhos, 'Content-Type': 'image/png' } });
  });

  return r;
}
