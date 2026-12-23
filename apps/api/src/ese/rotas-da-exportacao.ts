// As rotas da exportação da escala para o ESE (6.264.2): a conferência, a geração do script (que grava a exportação), o histórico e a exportação gravada. Exporta quem altera a escala (CADASTRO na unidade do mês);
// o histórico é de quem lê a escala.
import { Data, Mes, MSG_DIA_FORA_DO_MES, NovaExportacaoDoEse, recusaDoRecorte, TipoDeExportacaoDoEse, type ExportacaoDoEse, type RecorteDoEse } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { recusaDoEsquema, respostaDoErroDoBanco } from '../erros.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { unidadeDoMes } from '../escala/unidade-do-mes.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import { conferir, exportacaoGravada, gravarExportacao, historicoDaEscala } from './exportacao.ts';
import { gerarScript } from './script.ts';

type Ctx = Context<AmbienteApi>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rotasDaExportacaoDoEse(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/escalas/:id/mes/:mes/ese/*', '/ese/exportacoes/*']) r.use(caminho, sessao);

  /** A escala, a unidade do mês e o mês, com o nível de cadastro na unidade (ou, na leitura do histórico, o de quem lê a escala). */
  async function doMes(c: Ctx, soLeitura = false): Promise<Response | { id: string; unidadeId: string; mes: string }> {
    const id = c.req.param('id')!;
    const d = await unidadeDoMes(c, dep.banco, id);
    if (d instanceof Response) return d;
    const negado = soLeitura ? await exigirLeituraDaEscala(c, d.unidadeId) : await exigirPapel(c, d.unidadeId, CADASTRO);
    if (negado) return negado;
    const mes = c.req.param('mes')!;
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return { id, unidadeId: d.unidadeId, mes };
  }

  r.get('/escalas/:id/mes/:mes/ese/conferencia', async (c) => {
    const d = await doMes(c);
    if (d instanceof Response) return d;
    const tipo = TipoDeExportacaoDoEse.safeParse(c.req.query('tipo') ?? 'diferenca');
    if (!tipo.success) return c.json({ erro: 'Escolha a exportação: completa ou só a diferença.' }, 400);
    // 6.302: `?de=aaaa-mm-dd&ate=aaaa-mm-dd` é o recorte "Alguns dias"; sem os dois, o mês inteiro
    const lido = (nome: string) => {
      const v = c.req.query(nome);
      return v === undefined || v === '' ? null : Data.safeParse(v).success ? v : false;
    };
    const de = lido('de');
    const ate = lido('ate');
    if (de === false || ate === false) return c.json({ erro: MSG_DIA_FORA_DO_MES }, 400);
    const recusa = recusaDoRecorte(de, ate, d.mes);
    if (recusa) return c.json({ erro: recusa }, 400);
    const recorte: RecorteDoEse | null = de && ate ? { de, ate } : null;
    try {
      return c.json(await conferir(dep.banco, d.id, d.unidadeId, d.mes, tipo.data, recorte));
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      throw e;
    }
  });

  r.post('/escalas/:id/mes/:mes/ese/exportacoes', async (c) => {
    const d = await doMes(c);
    if (d instanceof Response) return d;
    let bruto: unknown;
    try {
      bruto = await c.req.json();
    } catch {
      return c.json({ erro: 'Não foi possível ler os dados enviados.' }, 400);
    }
    const lido = NovaExportacaoDoEse.safeParse(bruto);
    // erro num dos dois campos dos dias (só um deles, data que não existe...) é o mesmo aviso da tela: escolha um dia do mês
    if (!lido.success) return lido.error.issues.every((p) => p.path[0] === 'de' || p.path[0] === 'ate') ? c.json({ erro: MSG_DIA_FORA_DO_MES }, 400) : recusaDoEsquema(c, lido.error);
    const { tipo, de, ate } = lido.data;
    const recusa = recusaDoRecorte(de, ate, d.mes);
    if (recusa) return c.json({ erro: recusa }, 400);
    const recorte: RecorteDoEse | null = de && ate ? { de, ate } : null;
    try {
      const feita = await comUsuario(dep.banco, c.get('usuarioId'), (tx) => gravarExportacao(tx, d.id, d.unidadeId, d.mes, tipo, recorte, c.get('usuarioId')));
      const escala = (await dep.banco.query<{ nome: string }>('select nome from escala where id = $1', [d.id])).rows[0]!.nome;
      const exportacao: ExportacaoDoEse = {
        id: feita.id, tipo, recorte, em: feita.em, incluir: feita.incluir, tirar: feita.tirar,
        script: gerarScript(feita.incluir, { recorte, geradoEm: feita.em, escala: `${escala} (${d.mes})`, exportacaoId: feita.id }),
      };
      return c.json(exportacao, 201);
    } catch (e) {
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.get('/escalas/:id/mes/:mes/ese/exportacoes', async (c) => {
    const d = await doMes(c, true);
    if (d instanceof Response) return d;
    return c.json(await historicoDaEscala(dep.banco, d.id, d.unidadeId, d.mes));
  });

  // a exportação gravada, para copiar o script de novo: as mesmas linhas, o mesmo script (o `?ensaio=` de antes da 6.292 é ignorado)
  r.get('/ese/exportacoes/:id', async (c) => {
    const id = c.req.param('id');
    const e = UUID.test(id) ? await exportacaoGravada(dep.banco, id) : null;
    if (!e) return c.json({ erro: 'Exportação não encontrada.' }, 404);
    const negado = await exigirPapel(c, e.unidadeId, CADASTRO);
    if (negado) return negado;
    const exportacao: ExportacaoDoEse = {
      id: e.id, tipo: e.tipo, recorte: e.recorte, em: e.em, incluir: e.incluir, tirar: e.tirar,
      script: gerarScript(e.incluir, { recorte: e.recorte, geradoEm: e.em, escala: e.escala, exportacaoId: e.id }),
    };
    return c.json(exportacao);
  });

  return r;
}
