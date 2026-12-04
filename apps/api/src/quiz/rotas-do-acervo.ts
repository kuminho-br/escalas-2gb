// As rotas do acervo e da planilha do quiz (6.118). O que se vê com a resposta certa (os cartões) é só de quem cuida da Instrução da unidade.
import { CopiaDeBaralho, DadosCartao, Id, NomeDoBaralho, NomeDoTema, NovoBaralho, NovoTema, type BaralhoDeBaixo, type PreviaDaPlanilha, type TemaDoQuiz } from 'contratos';
import type { Context, Hono } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { lerCorpo } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { lerPlanilha } from '../importacao/planilha.ts';
import { cuidaDaInstrucao, MSG_SEM_INSTRUCAO, MSG_SEM_UNIDADE, podeConduzir, unidadeDaPessoa } from './acesso.ts';
import {
  apagarBaralho, apagarCartao, apagarTema, baralhosDeBaixo, baralhosDoTema, cartoesDoBaralho, copiarBaralho, criarBaralho, criarCartao, criarTema, estaAbaixo, lerBaralho, lerTema,
  mudarCartao, MSG_SO_DE_BAIXO, temasDaUnidade,
} from './acervo.ts';
import { lerPerguntas, modeloDoQuiz, type Lida } from './importacao.ts';

type Ctx = Context<AmbienteApi>;
const idValido = (id: string | undefined) => (id && Id.safeParse(id).success ? id : null);
const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function rotasDoAcervo(r: Hono<AmbienteApi>, dep: { banco: Banco }, hoje: () => string, agora: () => Date): void {
  const { banco } = dep;
  const naoAchado = (c: Ctx, o: string) => c.json({ erro: `${o} não encontrado.` }, 404);
  const cuida = (c: Ctx, unidadeId: string) => cuidaDaInstrucao(banco, c.get('usuarioId'), unidadeId, hoje());
  /** O tema, e a recusa se quem pede não cuida da Instrução da unidade dele. */
  const temaCuidado = async (c: Ctx, id: string | undefined) => {
    const tema = idValido(id) ? await lerTema(banco, id!) : null;
    if (!tema) return { resposta: naoAchado(c, 'Tema') };
    return (await cuida(c, tema.unidadeId)) ? { tema } : { resposta: c.json({ erro: MSG_SEM_INSTRUCAO }, 403) };
  };
  const baralhoCuidado = async (c: Ctx, id: string | undefined) => {
    const baralho = idValido(id) ? await lerBaralho(banco, id!) : null;
    if (!baralho) return { resposta: naoAchado(c, 'Baralho') };
    return (await cuida(c, baralho.unidadeId)) ? { baralho } : { resposta: c.json({ erro: MSG_SEM_INSTRUCAO }, 403) };
  };
  const cartaoCuidado = async (c: Ctx, id: string | undefined) => {
    const linha = idValido(id) ? (await banco.query<{ unidade_id: string }>('select b.unidade_id from quiz_cartao k join quiz_baralho b on b.id = k.baralho_id where k.id = $1 and k.retirado_em is null', [id])).rows[0] : undefined;
    if (!linha) return { resposta: naoAchado(c, 'Cartão') };
    return (await cuida(c, linha.unidade_id)) ? { id: id! } : { resposta: c.json({ erro: MSG_SEM_INSTRUCAO }, 403) };
  };
  const gravar = async <T>(c: Ctx, fn: Parameters<typeof comUsuario<T>>[2], ok: (v: T) => Response) => {
    try {
      return ok(await comUsuario(banco, c.get('usuarioId'), fn));
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      throw e;
    }
  };

  r.get('/quiz/temas', async (c) => {
    const unidadeId = await unidadeDaPessoa(banco, c.get('usuarioId'), c.req.query('unidade'), hoje());
    if (!unidadeId || !idValido(unidadeId)) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await podeConduzir(banco, c.get('usuarioId'), unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return c.json<TemaDoQuiz[]>(await temasDaUnidade(banco, unidadeId));
  });

  r.post('/quiz/temas', async (c) => {
    const corpo = await lerCorpo(c, NovoTema);
    if (!corpo.ok) return corpo.resposta;
    const unidadeId = await unidadeDaPessoa(banco, c.get('usuarioId'), corpo.dados.unidadeId, hoje());
    if (!unidadeId) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await cuida(c, unidadeId))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return gravar(c, (tx) => criarTema(tx, unidadeId, c.get('usuarioId'), corpo.dados.nome, corpo.dados.temaPaiId ?? null), (id) => c.json({ id }, 201));
  });

  // o tema com os baralhos: quem conduz escolhe aqui (sem as perguntas)
  r.get('/quiz/temas/:id', async (c) => {
    const tema = idValido(c.req.param('id')) ? await lerTema(banco, c.req.param('id')) : null;
    if (!tema) return naoAchado(c, 'Tema');
    if (!(await podeConduzir(banco, c.get('usuarioId'), tema.unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return c.json({ ...tema, podeMexer: await cuida(c, tema.unidadeId), baralhos: await baralhosDoTema(banco, tema.id) });
  });

  r.patch('/quiz/temas/:id', async (c) => {
    const t = await temaCuidado(c, c.req.param('id'));
    if (!t.tema) return t.resposta;
    const corpo = await lerCorpo(c, NomeDoTema);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => tx.query('update quiz_tema set nome = $2 where id = $1', [t.tema.id, corpo.dados.nome]), () => c.body(null, 204));
  });

  r.delete('/quiz/temas/:id', async (c) => {
    const t = await temaCuidado(c, c.req.param('id'));
    if (!t.tema) return t.resposta;
    return gravar(c, (tx) => apagarTema(tx, t.tema.id), () => c.body(null, 204));
  });

  r.post('/quiz/baralhos', async (c) => {
    const corpo = await lerCorpo(c, NovoBaralho);
    if (!corpo.ok) return corpo.resposta;
    const t = await temaCuidado(c, corpo.dados.temaId);
    if (!t.tema) return t.resposta;
    return gravar(c, (tx) => criarBaralho(tx, t.tema, c.get('usuarioId'), corpo.dados.nome), (id) => c.json({ id }, 201));
  });

  r.get('/quiz/baralhos/:id', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    return c.json({ baralho: b.baralho, cartoes: await cartoesDoBaralho(banco, b.baralho.id) });
  });

  r.patch('/quiz/baralhos/:id', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    const corpo = await lerCorpo(c, NomeDoBaralho);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => tx.query('update quiz_baralho set nome = $2 where id = $1', [b.baralho.id, corpo.dados.nome]), () => c.body(null, 204));
  });

  r.delete('/quiz/baralhos/:id', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    return gravar(c, (tx) => apagarBaralho(tx, b.baralho.id), () => c.body(null, 204));
  });

  r.post('/quiz/baralhos/:id/cartoes', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    const corpo = await lerCorpo(c, DadosCartao);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => criarCartao(tx, b.baralho.id, corpo.dados), (id) => c.json({ id }, 201));
  });

  r.patch('/quiz/cartoes/:id', async (c) => {
    const k = await cartaoCuidado(c, c.req.param('id'));
    if (!k.id) return k.resposta;
    const corpo = await lerCorpo(c, DadosCartao);
    if (!corpo.ok) return corpo.resposta;
    return gravar(c, (tx) => mudarCartao(tx, k.id, corpo.dados, agora()), () => c.body(null, 200));
  });

  r.delete('/quiz/cartoes/:id', async (c) => {
    const k = await cartaoCuidado(c, c.req.param('id'));
    if (!k.id) return k.resposta;
    return gravar(c, (tx) => apagarCartao(tx, k.id, agora()), () => c.body(null, 204));
  });

  // os níveis de cima veem os baralhos dos de baixo e podem pegá-los (decisão 6)
  r.get('/quiz/baralhos-de-baixo', async (c) => {
    const t = await temaCuidado(c, c.req.query('temaId'));
    if (!t.tema) return t.resposta;
    return c.json<BaralhoDeBaixo[]>(await baralhosDeBaixo(banco, t.tema));
  });

  r.post('/quiz/baralhos/:id/copiar', async (c) => {
    const corpo = await lerCorpo(c, CopiaDeBaralho);
    if (!corpo.ok) return corpo.resposta;
    const t = await temaCuidado(c, corpo.dados.temaId);
    if (!t.tema) return t.resposta;
    const origem = idValido(c.req.param('id')) ? await lerBaralho(banco, c.req.param('id')) : null;
    if (!origem) return naoAchado(c, 'Baralho');
    if (!(await estaAbaixo(banco, origem.unidadeId, t.tema.unidadeId))) return c.json({ erro: MSG_SO_DE_BAIXO }, 403);
    return gravar(c, (tx) => copiarBaralho(tx, origem, t.tema, c.get('usuarioId')), (id) => c.json({ id }, 201));
  });

  r.get('/quiz/modelo.xlsx', async (c) =>
    c.body(await modeloDoQuiz(), 200, { 'Content-Type': TIPO_XLSX, 'Content-Disposition': 'attachment; filename="modelo-perguntas.xlsx"', 'Cache-Control': 'no-store' }),
  );

  const perguntasDoPedido = async (c: Ctx): Promise<{ linhas: Lida[] } | { resposta: Response }> => {
    const corpo = await c.req.parseBody().catch(() => null);
    const arquivo = corpo?.arquivo;
    if (!(arquivo instanceof File)) return { resposta: c.json({ erro: 'Escolha o arquivo .xlsx da planilha.' }, 400) };
    let abas;
    try {
      abas = await lerPlanilha(await arquivo.arrayBuffer());
    } catch {
      return { resposta: c.json({ erro: 'Não foi possível ler o arquivo. Baixe o modelo, preencha e salve como .xlsx.' }, 400) };
    }
    const lidas = lerPerguntas(abas);
    return 'erro' in lidas ? { resposta: c.json({ erro: lidas.erro }, 400) } : lidas;
  };

  r.post('/quiz/baralhos/:id/planilha/previa', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    const lidas = await perguntasDoPedido(c);
    if ('resposta' in lidas) return lidas.resposta;
    const linhas = lidas.linhas.map(({ cartao: _c, ...l }) => l);
    return c.json<PreviaDaPlanilha>({ linhas, prontas: linhas.filter((l) => !l.erro).length, comErro: linhas.filter((l) => l.erro).length });
  });

  r.post('/quiz/baralhos/:id/planilha/gravar', async (c) => {
    const b = await baralhoCuidado(c, c.req.param('id'));
    if (!b.baralho) return b.resposta;
    const lidas = await perguntasDoPedido(c);
    if ('resposta' in lidas) return lidas.resposta;
    const boas = lidas.linhas.flatMap((l) => (l.cartao ? [l.cartao] : []));
    return gravar(c, async (tx) => {
      for (const d of boas) await criarCartao(tx, b.baralho.id, d);
      return boas.length;
    }, (gravados) => c.json({ gravados }));
  });
}
