// As rotas do acervo das Instruções (6.245.1). Todas com sessão. A unidade é o `:u` da URL, como nas Instruções: quem lê como `:u` vê o que é de `:u` e de cima; quem monta em `:u` cria com `:u` por dona.
// Alterar e apagar valem na unidade dona: quem monta nela (ou acima, pelo nível de gestão) e mais ninguém (ponto 13).
import { MSG_MATERIAL_DE_CIMA, MSG_MATERIAL_EM_USO, MSG_PASTA_DE_CIMA, Espalhar, Id, NomeDaPasta, NovaPasta, NovoMaterial, MudarMaterial, OrdemDosMateriais, TagDoAcervo, type AchadoNoAcervo, type ConteudoDaPasta } from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { apagarPasta, buscarNoAcervo, conteudoDaPasta, criarMaterial, instrucoesQueUsam, criarPasta, lerMaterial, lerPasta, mudarMaterial, ordenarMateriais, pastaDeCimaVisivel } from './acervo.ts';
import { adaptarNome, avisarQuemEspalhou, deixarDeEspalhar, destravarAdaptacao, espalhar, lerEspalhado, pastaVisivelSemMontar, RecusaDoAcervo, tirarAdaptacao, travarAdaptacao } from './espalhar.ts';
import { podeLerComo, podeMontarAcervo } from './visao.ts';

type Ctx = Context<AmbienteApi>;
export const MSG_NAO_VE = 'Você não vê o acervo desta unidade.';
export const MSG_NAO_MONTA = 'Você não monta o acervo desta unidade.';
export const MSG_BUSCA_CURTA = 'Digite pelo menos 2 letras.';
const idValido = (id: string | undefined): string | null => (id && Id.safeParse(id).success ? id : null);

export function rotasDoAcervo(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const { banco } = dep;
  const hoje = () => hojeRecife(dep.agora?.() ?? new Date());
  r.use('/unidades/:u/acervo', exigirSessao(banco, dep.auth));
  r.use('/unidades/:u/acervo/*', exigirSessao(banco, dep.auth));
  r.use('/acervo/*', exigirSessao(banco, dep.auth));
  const naoAchado = (c: Ctx, o: string) => c.json({ erro: `${o} não encontrada.` }, 404);

  /** A unidade da URL, e a recusa de quem não lê (ou não monta) como ela. */
  const daUnidade = async (c: Ctx, montar: boolean): Promise<{ unidadeId: string } | { resposta: Response }> => {
    const unidadeId = idValido(c.req.param('u'));
    if (!unidadeId || !(await banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length) return { resposta: c.json({ erro: 'Unidade não encontrada.' }, 404) };
    if (montar) return (await podeMontarAcervo(banco, c.get('usuarioId'), unidadeId, hoje())) ? { unidadeId } : { resposta: c.json({ erro: MSG_NAO_MONTA }, 403) };
    return (await podeLerComo(banco, c.get('usuarioId'), unidadeId, hoje())) ? { unidadeId } : { resposta: c.json({ erro: MSG_NAO_VE }, 403) };
  };
  const gravar = async <T>(c: Ctx, fn: Parameters<typeof comUsuario<T>>[2], ok: (v: T) => Response) => {
    try {
      return ok(await comUsuario(banco, c.get('usuarioId'), fn));
    } catch (e) {
      if (e instanceof RecusaDoAcervo) return c.json({ erro: e.message }, e.status);
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      throw e;
    }
  };

  r.get('/unidades/:u/acervo', async (c) => {
    const u = await daUnidade(c, false);
    if ('resposta' in u) return u.resposta;
    const pedida = c.req.query('pasta');
    if (pedida !== undefined && !idValido(pedida)) return naoAchado(c, 'Pasta');
    const conteudo = await conteudoDaPasta(banco, c.get('usuarioId'), u.unidadeId, pedida ?? null, hoje());
    return conteudo ? c.json<ConteudoDaPasta>(conteudo) : naoAchado(c, 'Pasta');
  });

  r.get('/unidades/:u/acervo/busca', async (c) => {
    const u = await daUnidade(c, false);
    if ('resposta' in u) return u.resposta;
    const q = (c.req.query('q') ?? '').trim();
    const tag = c.req.query('tag');
    const tagLida = tag ? TagDoAcervo.safeParse(tag) : null;
    if (tagLida && !tagLida.success) return c.json({ erro: 'Escolha uma tag da lista.' }, 400);
    if (q.length < 2 && !tagLida) return c.json({ erro: MSG_BUSCA_CURTA }, 400);
    return c.json<AchadoNoAcervo[]>(await buscarNoAcervo(banco, c.get('usuarioId'), u.unidadeId, q, tagLida?.data ?? null, hoje()));
  });

  r.post('/unidades/:u/acervo/pastas', async (c) => {
    const u = await daUnidade(c, true);
    if ('resposta' in u) return u.resposta;
    const corpo = await lerCorpo(c, NovaPasta);
    if (!corpo.ok) return corpo.resposta;
    const pai = corpo.dados.pastaPaiId;
    if (pai && !(await pastaDeCimaVisivel(banco, u.unidadeId, pai))) return naoAchado(c, 'Pasta');
    return gravar(c, (tx) => criarPasta(tx, u.unidadeId, c.get('usuarioId'), corpo.dados.nome, pai), (id) => c.json({ id }, 201));
  });

  /** A pasta, e a recusa de quem não monta na unidade dona dela. */
  const pastaDaDona = async (c: Ctx) => {
    const id = idValido(c.req.param('id'));
    const pasta = id ? await lerPasta(banco, id) : null;
    if (!pasta) return { resposta: naoAchado(c, 'Pasta') };
    return (await podeMontarAcervo(banco, c.get('usuarioId'), pasta.unidadeId, hoje())) ? { pasta } : { resposta: c.json({ erro: MSG_PASTA_DE_CIMA }, 403) };
  };

  r.patch('/acervo/pastas/:id', async (c) => {
    const p = await pastaDaDona(c);
    if (!p.pasta) return p.resposta;
    const corpo = await lerCorpo(c, NomeDaPasta);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => tx.query('update acervo_pasta set nome = $2 where id = $1', [p.pasta.id, corpo.dados.nome]), () => c.body(null, 204));
  });

  r.delete('/acervo/pastas/:id', async (c) => {
    const p = await pastaDaDona(c);
    if (!p.pasta) return p.resposta;
    return gravar(c, async (tx) => {
      await avisarQuemEspalhou(tx, { pastaId: p.pasta.id });
      await apagarPasta(tx, p.pasta.id);
    }, () => c.body(null, 204));
  });

  r.post('/unidades/:u/acervo/materiais', async (c) => {
    const u = await daUnidade(c, true);
    if ('resposta' in u) return u.resposta;
    const corpo = await lerCorpo(c, NovoMaterial);
    if (!corpo.ok) return corpo.resposta;
    if (!(await pastaDeCimaVisivel(banco, u.unidadeId, corpo.dados.pastaId))) return naoAchado(c, 'Pasta');
    return gravar(c, (tx) => criarMaterial(tx, u.unidadeId, c.get('usuarioId'), corpo.dados), (id) => c.json({ id }, 201));
  });

  const materialDaDona = async (c: Ctx) => {
    const id = idValido(c.req.param('id'));
    const material = id ? await lerMaterial(banco, id) : null;
    if (!material) return { resposta: c.json({ erro: 'Material não encontrado.' }, 404) };
    return (await podeMontarAcervo(banco, c.get('usuarioId'), material.unidadeId, hoje())) ? { material } : { resposta: c.json({ erro: MSG_MATERIAL_DE_CIMA }, 403) };
  };

  r.patch('/acervo/materiais/:id', async (c) => {
    const m = await materialDaDona(c);
    if (!m.material) return m.resposta;
    const corpo = await lerCorpo(c, MudarMaterial);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => mudarMaterial(tx, m.material.id, corpo.dados), () => c.body(null, 204));
  });

  /** O uso do material em instruções em andamento ou futuras (a lista do 409): a tela pergunta antes de confirmar o apagar. Só quem monta na unidade dona. */
  r.get('/acervo/materiais/:id/uso', async (c) => {
    const m = await materialDaDona(c);
    if (!m.material) return m.resposta;
    return c.json(await instrucoesQueUsam(banco, m.material.id, hoje()));
  });

  /**
   * Apagar o material (6.245.3): se uma instrução em andamento ou futura o usa, pede a confirmação antes (409, com as instruções, 6.245.3); com `?confirmar=1` apaga, e as instruções (as passadas também)
   * mostram "material apagado".
   */
  r.delete('/acervo/materiais/:id', async (c) => {
    const m = await materialDaDona(c);
    if (!m.material) return m.resposta;
    if (c.req.query('confirmar') !== '1') {
      const usam = await instrucoesQueUsam(banco, m.material.id, hoje());
      if (usam.length) return c.json({ erro: MSG_MATERIAL_EM_USO, instrucoes: usam }, 409);
    }
    return gravar(c, async (tx) => {
      await avisarQuemEspalhou(tx, { materialId: m.material.id });
      await tx.query('delete from acervo_material where id = $1', [m.material.id]);
    }, () => c.body(null, 204));
  });

  r.put('/acervo/pastas/:id/ordem', async (c) => {
    const p = await pastaDaDona(c);
    if (!p.pasta) return p.resposta;
    const corpo = await lerCorpo(c, OrdemDosMateriais);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => ordenarMateriais(tx, p.pasta.id, corpo.dados.ids), () => c.body(null, 204));
  });

  // ---- adaptar o nome, travar a adaptação e espalhar (6.245.2): a unidade é a da URL, e quem monta nela decide ----
  /** A pasta da URL, para a unidade da URL (que monta): 404 se ela não a vê. */
  const pastaDaUnidade = async (c: Ctx) => {
    const u = await daUnidade(c, true);
    if ('resposta' in u) return u;
    const id = idValido(c.req.param('id'));
    if (!id || !(await pastaVisivelSemMontar(banco, u.unidadeId, id))) return { resposta: naoAchado(c, 'Pasta') };
    return { unidadeId: u.unidadeId, pastaId: id };
  };

  r.put('/unidades/:u/acervo/pastas/:id/nome', async (c) => {
    const id = idValido(c.req.param('id'));
    const u = await daUnidade(c, true);
    if ('resposta' in u) return u.resposta;
    if (!id) return naoAchado(c, 'Pasta');
    const corpo = await lerCorpo(c, NomeDaPasta);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => adaptarNome(tx, u.unidadeId, c.get('usuarioId'), id, corpo.dados.nome), () => c.body(null, 204));
  });

  r.delete('/unidades/:u/acervo/pastas/:id/nome', async (c) => {
    const p = await pastaDaUnidade(c);
    if ('resposta' in p) return p.resposta;
    return gravar(c, (tx) => tirarAdaptacao(tx, p.unidadeId, p.pastaId), () => c.body(null, 204));
  });

  r.post('/unidades/:u/acervo/pastas/:id/trava', async (c) => {
    const p = await pastaDaUnidade(c);
    if ('resposta' in p) return p.resposta;
    return gravar(c, (tx) => travarAdaptacao(tx, p.unidadeId, c.get('usuarioId'), p.pastaId), () => c.body(null, 204));
  });

  r.delete('/unidades/:u/acervo/pastas/:id/trava', async (c) => {
    const p = await pastaDaUnidade(c);
    if ('resposta' in p) return p.resposta;
    return gravar(c, (tx) => destravarAdaptacao(tx, p.unidadeId, p.pastaId), () => c.body(null, 204));
  });

  r.post('/unidades/:u/acervo/espalhar', async (c) => {
    const u = await daUnidade(c, true);
    if ('resposta' in u) return u.resposta;
    const corpo = await lerCorpo(c, Espalhar);
    if (!corpo.ok) return corpo.resposta;
    const alvo = corpo.dados.pastaId ? { pastaId: corpo.dados.pastaId } : { materialId: corpo.dados.materialId! };
    return gravar(c, (tx) => espalhar(tx, u.unidadeId, c.get('usuarioId'), alvo), (feito) => c.json({ id: feito.id }, feito.jaExistia ? 200 : 201));
  });

  /** Deixar de espalhar: quem monta na unidade que espalhou. */
  r.delete('/acervo/espalhados/:id', async (c) => {
    const id = idValido(c.req.param('id'));
    const e = id ? await lerEspalhado(banco, id) : null;
    if (!e) return c.json({ erro: 'Registro não encontrado.' }, 404);
    if (!(await podeMontarAcervo(banco, c.get('usuarioId'), e.unidadeId, hoje()))) return c.json({ erro: MSG_NAO_MONTA }, 403);
    return gravar(c, (tx) => deixarDeEspalhar(tx, e.id), () => c.body(null, 204));
  });

  return r;
}
