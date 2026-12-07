// A planilha da Estrutura (6.124): GET /api/estrutura/planilha (a árvore, para baixar) e GET /api/estrutura/planilha/modelo. A carga (prévia e gravação) vem na entrega seguinte, no mesmo arquivo de rotas.
import { Hono } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { raizDaPessoa } from '../cadastros/estrutura.ts';
import { hojeRecife } from '../datas.ts';
import { modeloDaEstrutura, planilhaDaEstrutura, TIPO_DA_PLANILHA } from './estrutura.ts';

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

  return r;
}
