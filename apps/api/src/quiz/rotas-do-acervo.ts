// As rotas do acervo e da planilha do quiz (6.118). O que se vê com a resposta certa (os cartões) é só de quem cuida da Instrução da unidade.
import { CopiaDeBaralho, DadosCartao, Id, NomeDoBaralho, NovoBaralho, type BaralhoDeBaixo, type GrupoDeBaralhos, type PreviaDaPlanilha } from 'contratos';
import type { Context, Hono } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { lerCorpo } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { lerPasta, pastaDeCimaVisivel } from '../acervo/acervo.ts';
import { lerPlanilha } from '../importacao/planilha.ts';
import { cuidaDaInstrucao, MSG_SEM_INSTRUCAO, MSG_SEM_UNIDADE, podeConduzir, unidadeDaPessoa } from './acesso.ts';
import {
  apagarBaralho, apagarCartao, baralhosDeBaixo, baralhosParaConduzir, cartoesDoBaralho, copiarBaralho, criarBaralho, criarCartao, estaAbaixo, lerBaralho, mudarCartao, MSG_SO_DE_BAIXO,
} from './acervo.ts';
import { lerPerguntas, modeloDoQuiz, type Lida } from './importacao.ts';

type Ctx = Context<AmbienteApi>;
const idValido = (id: string | undefined) => (id && Id.safeParse(id).success ? id : null);
const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function rotasDoAcervo(r: Hono<AmbienteApi>, dep: { banco: Banco }, hoje: () => string, agora: () => Date): void {
  const { banco } = dep;
  const naoAchado = (c: Ctx, o: string) => c.json({ erro: `${o} não encontrado.` }, 404);
  const cuida = (c: Ctx, unidadeId: string) => cuidaDaInstrucao(banco, c.get('usuarioId'), unidadeId, hoje());
  /** A pasta que a unidade vê, e a recusa se quem pede não cuida da Instrução dela (o baralho nasce com a unidade que pede por dona). */
  const pastaDaUnidade = async (c: Ctx, pastaId: string | undefined, unidadePedida: string | undefined) => {
    const unidadeId = await unidadeDaPessoa(banco, c.get('usuarioId'), unidadePedida, hoje());
    if (!unidadeId || !idValido(unidadeId)) return { resposta: c.json({ erro: MSG_SEM_UNIDADE }, 400) };
    if (!(await cuida(c, unidadeId))) return { resposta: c.json({ erro: MSG_SEM_INSTRUCAO }, 403) };
    const pasta = idValido(pastaId) && (await pastaDeCimaVisivel(banco, unidadeId, pastaId!)) ? await lerPasta(banco, pastaId!) : null;
    return pasta ? { pasta, unidadeId } : { resposta: naoAchado(c, 'Pasta') };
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

  // quem conduz escolhe aqui (sem as perguntas): os baralhos que a unidade vê, por pasta do acervo
  r.get('/quiz/baralhos', async (c) => {
    const unidadeId = await unidadeDaPessoa(banco, c.get('usuarioId'), c.req.query('unidade'), hoje());
    if (!unidadeId || !idValido(unidadeId)) return c.json({ erro: MSG_SEM_UNIDADE }, 400);
    if (!(await podeConduzir(banco, c.get('usuarioId'), unidadeId, hoje()))) return c.json({ erro: MSG_SEM_INSTRUCAO }, 403);
    return c.json<GrupoDeBaralhos[]>(await baralhosParaConduzir(banco, unidadeId, await cuida(c, unidadeId)));
  });

  r.post('/quiz/baralhos', async (c) => {
    const corpo = await lerCorpo(c, NovoBaralho);
    if (!corpo.ok) return corpo.resposta;
    const p = await pastaDaUnidade(c, corpo.dados.pastaId, corpo.dados.unidadeId);
    if (!p.pasta) return p.resposta;
    return gravar(c, (tx) => criarBaralho(tx, p.pasta.id, p.unidadeId, c.get('usuarioId'), corpo.dados.nome), (id) => c.json({ id }, 201));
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
    const p = await pastaDaUnidade(c, c.req.query('pastaId'), c.req.query('unidade'));
    if (!p.pasta) return p.resposta;
    return c.json<BaralhoDeBaixo[]>(await baralhosDeBaixo(banco, p.pasta, p.unidadeId));
  });

  r.post('/quiz/baralhos/:id/copiar', async (c) => {
    const corpo = await lerCorpo(c, CopiaDeBaralho);
    if (!corpo.ok) return corpo.resposta;
    const p = await pastaDaUnidade(c, corpo.dados.pastaId, corpo.dados.unidadeId);
    if (!p.pasta) return p.resposta;
    const origem = idValido(c.req.param('id')) ? await lerBaralho(banco, c.req.param('id')) : null;
    if (!origem) return naoAchado(c, 'Baralho');
    if (!(await estaAbaixo(banco, origem.unidadeId, p.unidadeId))) return c.json({ erro: MSG_SO_DE_BAIXO }, 403);
    return gravar(c, (tx) => copiarBaralho(tx, origem, p.pasta.id, p.unidadeId, c.get('usuarioId')), (id) => c.json({ id }, 201));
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
