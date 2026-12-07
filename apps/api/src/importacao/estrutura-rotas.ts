// A planilha da Estrutura (6.124): GET /api/estrutura/planilha (a árvore, para baixar), GET /api/estrutura/planilha/modelo, POST /api/estrutura/planilha/previa (o que a carga faria, linha a linha, sem gravar) e
// POST /api/estrutura/planilha (grava, e só se nenhuma linha tem erro: tudo ou nada). A carga aplica pelas mesmas operações da tela (cadastros/estrutura-nucleo.ts).
import type { ResultadoDaCargaDaEstrutura } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { raizDaPessoa } from '../cadastros/estrutura.ts';
import { hojeRecife } from '../datas.ts';
import { aplicar, CargaDesfeita, lerLinhas, planejar, PlanilhaInvalida, resumir, type Lida } from './estrutura-carga.ts';
import { modeloDaEstrutura, planilhaDaEstrutura, TIPO_DA_PLANILHA } from './estrutura.ts';
import { lerPlanilha } from './planilha.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MSG_SO_DA_GESTAO = 'Esta tela é dos auxiliares administrativos e gestores.';

export function rotasPlanilhaDaEstrutura(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/estrutura/planilha', exigirSessao(dep.banco, dep.auth));
  r.use('/estrutura/planilha/*', exigirSessao(dep.banco, dep.auth));

  r.get('/estrutura/planilha', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    let raiz = c.req.query('raiz');
    if (raiz) {
      if (!UUID.test(raiz)) return c.json({ erro: 'Unidade inválida.' }, 400);
      const negado = await exigirPapel(c, raiz, CADASTRO);
      if (negado) return negado;
    } else {
      raiz = (await raizDaPessoa(banco, c.get('usuarioId'), hoje)) ?? undefined;
      if (!raiz) return c.json({ erro: MSG_SO_DA_GESTAO }, 403);
    }
    const arquivo = await planilhaDaEstrutura(banco, raiz, hoje);
    return c.body(arquivo, 200, { 'Content-Type': TIPO_DA_PLANILHA, 'Content-Disposition': `attachment; filename="estrutura-${hoje}.xlsx"`, 'Cache-Control': 'no-store' });
  });

  r.get('/estrutura/planilha/modelo', async (c) => {
    if (!(await raizDaPessoa(c.get('banco'), c.get('usuarioId'), hojeRecife()))) return c.json({ erro: MSG_SO_DA_GESTAO }, 403);
    return c.body(await modeloDaEstrutura(), 200, { 'Content-Type': TIPO_DA_PLANILHA, 'Content-Disposition': 'attachment; filename="modelo-estrutura.xlsx"' });
  });

  /** O arquivo do formulário lido em linhas, ou a resposta de erro (arquivo que não é planilha, aba ou coluna que falta). */
  async function linhasDoArquivo(c: Context<AmbienteApi>): Promise<Lida[] | Response> {
    const corpo = await c.req.parseBody().catch(() => null);
    const arquivo = corpo?.arquivo;
    if (!(arquivo instanceof File)) return c.json({ erro: 'Escolha o arquivo .xlsx da planilha.' }, 400);
    let abas;
    try {
      abas = await lerPlanilha(await arquivo.arrayBuffer());
    } catch {
      return c.json({ erro: 'Não foi possível ler o arquivo. Baixe a planilha ou o modelo na tela da Estrutura e use a aba dele.' }, 400);
    }
    try {
      return lerLinhas(abas);
    } catch (e) {
      if (e instanceof PlanilhaInvalida) return c.json({ erro: e.message }, 400);
      throw e;
    }
  }

  // a prévia é a própria carga, aplicada numa transação que volta atrás: os erros que ela mostra são os da gravação
  r.post('/estrutura/planilha/previa', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    if (!(await raizDaPessoa(banco, c.get('usuarioId'), hoje))) return c.json({ erro: MSG_SO_DA_GESTAO }, 403);
    const linhas = await linhasDoArquivo(c);
    if (linhas instanceof Response) return linhas;
    const previa = await banco
      .transacao(async (tx) => {
        const feito = await aplicar(tx, c.get('usuarioId'), hoje, await planejar(tx, linhas, hoje, c.get('usuarioId')));
        throw new CargaDesfeita(resumir(feito.linhas));
      })
      .catch((e: unknown) => {
        if (e instanceof CargaDesfeita) return e.valor;
        throw e;
      });
    return c.json(previa);
  });

  r.post('/estrutura/planilha', async (c) => {
    const banco = c.get('banco');
    const usuarioId = c.get('usuarioId');
    const hoje = hojeRecife();
    if (!(await raizDaPessoa(banco, usuarioId, hoje))) return c.json({ erro: MSG_SO_DA_GESTAO }, 403);
    const linhas = await linhasDoArquivo(c);
    if (linhas instanceof Response) return linhas;
    try {
      const resultado: ResultadoDaCargaDaEstrutura = await comUsuario(banco, usuarioId, async (tx) => {
        const feito = await aplicar(tx, usuarioId, hoje, await planejar(tx, linhas, hoje, c.get('usuarioId')));
        const previa = resumir(feito.linhas);
        // uma linha com erro e nada é gravado: a transação volta inteira
        if (!previa.podeGravar) throw new CargaDesfeita(previa);
        return { ...previa, gravadas: feito.gravadas };
      });
      return c.json(resultado);
    } catch (e) {
      if (e instanceof CargaDesfeita) return c.json({ erro: 'A planilha tem linhas com erro. Nada foi gravado: corrija e carregue de novo.', previa: e.valor }, 409);
      // a prévia pode ter dito "tudo certo" e o banco recusar na gravação (duas cargas ao mesmo tempo): a transação voltou inteira
      if ((e as { code?: string } | null)?.code === '23505') return c.json({ erro: 'Outra gravação aconteceu ao mesmo tempo. Carregue o arquivo de novo para ver a prévia atualizada.' }, 409);
      throw e;
    }
  });

  return r;
}
