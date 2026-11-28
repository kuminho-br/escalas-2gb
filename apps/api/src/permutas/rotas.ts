// As rotas das permutas (6.85). Registrar e conferir: quem escala (`CADASTRO`); registrar "como gestor", autorizar, recusar e desfazer: a gestão da unidade. Toda rota que muda a escala passa por
// `comPassado` com os turnos das duas alocações; a recusa das regras é 409 com a frase.
import { DecisaoDaPermuta, Mes, NovaPermuta, ParaConferir, RecusaDaPermuta } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { comPassado, respostaDoPassado, tocadoDaAlocacao, type Tocado } from '../escala/passado.ts';
import { alocacoesDaPermuta, autorizar, conferir, desfazer, listar, MSG_ESCALA_MUDOU_DESDE_O_REGISTRO, recusar, registrar } from './permutas.ts';

/** A permuta não retifica a escala publicada (decisão de 28/11): ela só aparece no Efetivo do dia e na Grade. */
const SEM_RETIFICAR = { retificar: false };

export function rotasPermutas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/permutas', '/permutas/*', '/unidades/:u/permutas']) r.use(caminho, sessao);

  /** Os turnos das alocações (cada um uma vez só). */
  const tocadosDe = async (c: Consulta, ids: string[]): Promise<Tocado[]> => {
    const todos = (await Promise.all(ids.map((i) => tocadoDaAlocacao(c, i)))).flat();
    return todos.filter((x, i) => todos.findIndex((y) => y.escalaId === x.escalaId && y.data === x.data && y.turnoId === x.turnoId) === i);
  };
  const resposta = (c: Context<AmbienteApi>, e: unknown) => {
    const p = respostaDoPassado(c, e);
    if (p) return p;
    if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
    return respostaDoErroDoBanco(c, e);
  };

  r.post('/permutas/conferir', async (c) => {
    const corpo = await lerCorpo(c, ParaConferir);
    if (!corpo.ok) return corpo.resposta;
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', corpo.dados.alocacaoA);
    if (!unidadeId) return c.json({ erro: MSG_ESCALA_MUDOU_DESDE_O_REGISTRO }, 409);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => conferir(tx, corpo.dados.alocacaoA, corpo.dados.alocacaoB)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  r.post('/permutas', async (c) => {
    const corpo = await lerCorpo(c, NovaPermuta);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const unidadeId = await unidadeDoRegistro(dep.banco, 'alocacao', d.alocacaoA);
    if (!unidadeId) return c.json({ erro: MSG_ESCALA_MUDOU_DESDE_O_REGISTRO }, 409);
    const negado = await exigirPapel(c, unidadeId, d.comoGestor ? GESTAO : CADASTRO);
    if (negado) return negado;
    const gestor = await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hojeRecife());
    try {
      // só muda a escala (e então confere o passado) quando autoriza na hora; registrar para aprovar depois não toca em nada
      const fazer = (tx: Consulta) => registrar(tx, d, c.get('usuarioId'), gestor ? 'gestor' : 'escalante');
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        d.comoGestor === 'autorizar' ? comPassado(tx, c.get('usuarioId'), (t) => tocadosDe(t, [d.alocacaoA, d.alocacaoB]), d.justificativa, () => fazer(tx), undefined, undefined, SEM_RETIFICAR) : fazer(tx),
      );
      return c.json(permuta, 201);
    } catch (e) {
      return resposta(c, e);
    }
  });

  /** Autorizar e desfazer: só a gestão da unidade da permuta. */
  const decisao = (acao: 'autorizar' | 'desfazer') => async (c: Context<AmbienteApi>) => {
    const id = c.req.param('id') ?? '';
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, DecisaoDaPermuta);
    if (!corpo.ok) return corpo.resposta;
    try {
      const permuta = await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        comPassado(tx, c.get('usuarioId'), async (t) => tocadosDe(t, await alocacoesDaPermuta(t, id)), corpo.dados.justificativa, () => (acao === 'autorizar' ? autorizar(tx, id, c.get('usuarioId')) : desfazer(tx, id, c.get('usuarioId'))), undefined, undefined, SEM_RETIFICAR),
      );
      return c.json(permuta);
    } catch (e) {
      return resposta(c, e);
    }
  };
  r.post('/permutas/:id/autorizar', decisao('autorizar'));
  r.post('/permutas/:id/desfazer', decisao('desfazer'));

  r.post('/permutas/:id/recusar', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'permuta', id);
    if (!unidadeId) return c.json({ erro: 'Permuta não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, RecusaDaPermuta);
    if (!corpo.ok) return corpo.resposta;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), (tx) => recusar(tx, id, c.get('usuarioId'), corpo.dados.motivo)));
    } catch (e) {
      return resposta(c, e);
    }
  });

  r.get('/unidades/:u/permutas', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = Mes.safeParse(c.req.query('mes'));
    if (!mes.success) return c.json({ erro: 'Mês inválido.' }, 400);
    return c.json(await listar(dep.banco, unidadeId, mes.data));
  });

  return r;
}
