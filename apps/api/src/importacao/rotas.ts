// GET /api/unidades/:u/importacao/:cadastro/modelo — planilha em branco, com a ajuda.
// POST /api/unidades/:u/importacao/:cadastro — prévia (sem gravar) ou, com ?confirmar=1, gravação; com ?erros=1, a planilha das linhas com problema (6.57), sem gravar.
// Sem estado: a confirmação recebe o mesmo arquivo e refaz o plano antes de gravar.
import { normalizar } from 'dominio';
import { Hono, type Context } from 'hono';
import type { ResultadoImportacao } from 'contratos';
import { CADASTRO, exigirPapel, exigirPeculioDaUnidade, exigirSessao, podeNoAssunto, type AmbienteApi, type Papel } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { ASSUNTOS_DA_IMPORTACAO, exigirSemTrava } from '../travas/travas.ts';
import { planilhaDasLinhasComProblema } from './linhas-com-problema.ts';
import { gerarModelo } from './modelo.ts';
import { lerPlanilha, type Aba } from './planilha.ts';
import type { Importador } from './tipos.ts';

/** O importador pelo nome da rota; nome que só existe no objeto comum (`constructor`, `__proto__`) não é importação. */
function importadorDe(importadores: Record<string, Importador<unknown>>, nome: string): Importador<unknown> | undefined {
  return Object.hasOwn(importadores, nome) ? importadores[nome] : undefined;
}

/** O nível na unidade (a linha) ou, na importação do Pecúlio, o assunto Pecúlio sobre ela (a soma, 6.93.1: a dona importa para as unidades da competência dela). */
async function portaDaUnidade(c: Context<AmbienteApi>, unidadeId: string, imp: { papeis?: Papel[]; exigeDonoDoPeculio?: boolean } | undefined): Promise<Response | null> {
  const negado = await exigirPapel(c, unidadeId, imp?.papeis ?? CADASTRO);
  if (negado && imp?.exigeDonoDoPeculio && (await podeNoAssunto(c.get('banco'), c.get('usuarioId'), 'peculio', { unidadeId }, hojeRecife()))) return null;
  return negado;
}

export function rotasImportacao(dep: { banco: Banco; auth: Auth }, importadores: Record<string, Importador<unknown>>): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/unidades/:u/importacao/*', exigirSessao(dep.banco, dep.auth));
  r.get('/unidades/:u/importacao/:cadastro/modelo', async (c) => {
    const unidadeId = c.req.param('u');
    const cadastro = c.req.param('cadastro');
    const imp = importadorDe(importadores, cadastro);
    const negado = await portaDaUnidade(c, unidadeId, imp);
    if (negado) return negado;
    if (!imp) return c.json({ erro: 'Importação desconhecida.' }, 404);
    const naoEDono = imp.exigeDonoDoPeculio ? await exigirPeculioDaUnidade(c, unidadeId) : null;
    if (naoEDono) return naoEDono;
    const arquivo = await dep.banco.transacao(async (tx) => {
      await tx.query('set transaction read only');
      return gerarModelo(imp, { tx, unidadeId, hoje: hojeRecife(), usuarioId: c.get('usuarioId') });
    });
    return c.body(arquivo, 200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="modelo-${cadastro}.xlsx"`,
    });
  });
  r.post('/unidades/:u/importacao/:cadastro', async (c) => {
    const unidadeId = c.req.param('u');
    const imp = importadorDe(importadores, c.req.param('cadastro'));
    const negado = await portaDaUnidade(c, unidadeId, imp);
    if (negado) return negado;
    if (!imp) return c.json({ erro: 'Importação desconhecida.' }, 404);
    // o assunto travado por uma unidade de cima (6.98.2) não se importa: o 409 vem antes de ler o arquivo
    const cadastro = c.req.param('cadastro');
    for (const assunto of Object.hasOwn(ASSUNTOS_DA_IMPORTACAO, cadastro) ? ASSUNTOS_DA_IMPORTACAO[cadastro]! : []) {
      const travado = await exigirSemTrava(c, unidadeId, assunto);
      if (travado) return travado;
    }
    // o Pecúlio é de quem cuida dele: o 403 vem antes de ler o arquivo, e nada aparece na prévia
    const naoEDono = imp.exigeDonoDoPeculio ? await exigirPeculioDaUnidade(c, unidadeId) : null;
    if (naoEDono) return naoEDono;

    // formulário quebrado (sem fronteira, truncado) é erro de quem enviou, não da API
    const corpo = await c.req.parseBody().catch(() => null);
    const arquivo = corpo?.arquivo;
    if (!(arquivo instanceof File)) return c.json({ erro: 'Escolha o arquivo .xlsx da planilha.' }, 400);
    let abas: Record<string, Aba>;
    try {
      abas = await lerPlanilha(await arquivo.arrayBuffer());
    } catch {
      return c.json({ erro: 'Não foi possível ler o arquivo. Se ele veio da sandbox inteira, o Google Planilhas pode ter exportado com defeito: baixe o modelo e cole só as abas nele.' }, 400);
    }
    // o nome da aba vale sem diferenciar maiúsculas, acentos e espaços nas pontas
    for (const esperado of imp.abas) {
      if (esperado in abas) continue;
      const achada = Object.keys(abas).find((n) => normalizar(n.trim()) === normalizar(esperado));
      if (achada) abas[esperado] = abas[achada]!;
    }
    const falta = imp.abas.find((a) => !(a in abas));
    if (falta) {
      return c.json({ erro: `A planilha não tem a aba "${falta}". Baixe o modelo na tela de importação e cole os dados nele, ou confira o nome da aba.` }, 400);
    }

    const hoje = hojeRecife();
    // 6.57: a planilha das linhas com problema; refaz a prévia só de leitura e nunca grava
    if (c.req.query('erros') === '1') {
      const planilhaDeErros = await dep.banco.transacao(async (tx) => {
        await tx.query('set transaction read only');
        const { previa } = await imp.planejar(abas, { tx, unidadeId, hoje, usuarioId: c.get('usuarioId') });
        // só o Pecúlio ignora célula por célula, e tem uma aba só
        return planilhaDasLinhasComProblema(abas, imp.abas, { problemas: previa.problemas, ignoradas: previa.ignoradas ?? [] }, imp.abas[0] ?? null, imp.arquivoInteiro ?? false);
      });
      if (!planilhaDeErros) return c.json({ erro: 'Nenhuma linha com problema nesta planilha.' }, 400);
      return c.body(planilhaDeErros, 200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${c.req.param('cadastro')}-linhas-com-problema-${hoje}.xlsx"`,
        'Cache-Control': 'no-store',
      });
    }
    if (c.req.query('confirmar') !== '1') {
      const previa = await dep.banco.transacao(async (tx) => {
        await tx.query('set transaction read only');
        const { previa: p } = await imp.planejar(abas, { tx, unidadeId, hoje, usuarioId: c.get('usuarioId') });
        return { ...p, ignoradas: p.ignoradas ?? [] };
      });
      return c.json(previa);
    }
    try {
      const resultado: ResultadoImportacao = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const ctx = { tx, unidadeId, hoje, usuarioId: c.get('usuarioId') };
        const { previa, plano } = await imp.planejar(abas, ctx);
        return { ...previa, ignoradas: previa.ignoradas ?? [], gravados: await imp.aplicar(plano, ctx) };
      });
      return c.json(resultado);
    } catch (e) {
      // a prévia pode ter dito "tudo certo" e o banco recusar na gravação (duas confirmações ao mesmo tempo, por exemplo): a transação voltou inteira
      if ((e as { code?: string } | null)?.code === '23505') {
        return c.json({ erro: 'Outra gravação aconteceu ao mesmo tempo. Envie o arquivo de novo para ver a prévia atualizada.' }, 409);
      }
      // 6.306: o nome repetido na linha da árvore que a prévia não viu (outra gravação ao mesmo tempo) é recusado pelo banco: a transação voltou inteira
      if ((e as { code?: string } | null)?.code === 'P0001') return c.json({ erro: `${(e as Error).message} Nada foi gravado.` }, 409);
      console.error(e);
      return c.json({ erro: 'Não foi possível gravar a importação. Nada foi gravado. Tente de novo em alguns minutos.' }, 500);
    }
  });
  return r;
}
