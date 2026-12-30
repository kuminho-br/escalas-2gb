// Rotas da Grade geral: o mês de todo o efetivo da seção.
import { Data, FRASE_NADA_LANCADO, Id, Mes, NovasAlocacoesDoDia, PedidoDaPlanilhaDaGrade, type AlocacoesDoDiaCriadas, type LinhasDaGrade, type RecusaDoDia } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, temPapel, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { Proibida, Recusa } from '../escala/alocacoes.ts';
import { comPassado, respostaDoPassado, type Tocado } from '../escala/passado.ts';
import { MSG_RODADA } from '../escala/rotas.ts';
import { marcarTravasDoRemover } from '../escala/lote.ts';
import { buscarNaGrade } from './busca.ts';
import { montarPainelDoDia } from './dia.ts';
import { planilhaDasAlocacoes } from './exportar-alocacoes.ts';
import { montarGradeDoMes } from './grade.ts';
import { lancarNoDia, NadaLancado } from './lancar-no-dia.ts';

/** Quantos militares uma releitura de linhas aceita: o lançamento mexe em um e a permuta em dois. */
const MAXIMO_DE_MILITARES = 10;

export function rotasGrade(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  /** 6.111: o `?daGrade=` do painel só vale se é uma unidade acima de `u` e a pessoa tem nível de acesso nela; senão é como se não viesse. */
  async function gradeDeCima(c: Context<AmbienteApi>, u: string, pedida: string | undefined): Promise<string | undefined> {
    if (!pedida || pedida === u || !Id.safeParse(pedida).success) return undefined;
    const acima = (await dep.banco.query('select 1 from unidade d join unidade x on x.id = $2 where d.id = $1 and d.caminho @> x.caminho', [pedida, u])).rows.length > 0;
    return acima && (await temPapel(dep.banco, c.get('usuarioId'), pedida, CADASTRO, hojeRecife())) ? pedida : undefined;
  }
  r.use('/unidades/:u/grade/*', exigirSessao(dep.banco, dep.auth));

  /** As linhas da Grade só dos militares pedidos, no agrupamento da Grade aberta (`abaixo`, `agrupar`) e com as travas do Remover (6.251). */
  async function linhasDeQuem(c: Context<AmbienteApi>, u: string, mes: string, militares: string[]): Promise<LinhasDaGrade> {
    const grade = await montarGradeDoMes(dep.banco, u, mes, { abaixo: c.req.query('abaixo') === '1', agrupar: c.req.query('agrupar') === 'equipe' ? 'equipe' : 'unidade', soOsMilitares: militares });
    const comTravas = await marcarTravasDoRemover(dep.banco, c.get('usuarioId'), grade);
    return { grupos: comTravas.grupos.map((g) => ({ chave: g.chave, linhas: g.linhas })) };
  }

  r.get('/unidades/:u/grade/:mes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    // 6.111: "Unidades subordinadas" (o nome, 6.121), agrupadas por unidade (o padrão) ou por equipe
    const grade = await montarGradeDoMes(dep.banco, u, mes, { abaixo: c.req.query('abaixo') === '1', agrupar: c.req.query('agrupar') === 'equipe' ? 'equipe' : 'unidade' });
    // 6.206: o Remover do lote trava antes do clique
    return c.json(await marcarTravasDoRemover(dep.banco, c.get('usuarioId'), grade));
  });

  /**
   * 6.275: a planilha das alocações do mês, para backup. Quem vê a Grade geral baixa (a leitura do mês, inclusive a unidade só de consulta: a escala é informação pública); `abaixo` leva também as
   * unidades de baixo, como o botão "Unidades subordinadas". É um POST só porque o pedido vai no corpo: não grava nada.
   */
  r.post('/unidades/:u/grade/:mes/exportar', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, PedidoDaPlanilhaDaGrade);
    if (!corpo.ok) return corpo.resposta;
    const { arquivo, nome } = await planilhaDasAlocacoes(dep.banco, u, mes, corpo.dados.abaixo);
    return new Response(arquivo, {
      headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' },
    });
  });

  /** 6.251: depois de lançar, a Grade relê só as linhas de quem mudou (`?militares=id,id`, no máximo 10), no mesmo agrupamento da Grade aberta (`abaixo`, `agrupar`). */
  r.get('/unidades/:u/grade/:mes/linhas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const militares = [...new Set((c.req.query('militares') ?? '').split(',').filter(Boolean))];
    if (!militares.length || militares.length > MAXIMO_DE_MILITARES || !militares.every((id) => Id.safeParse(id).success)) return c.json({ erro: `Informe de 1 a ${MAXIMO_DE_MILITARES} militares.` }, 400);
    return c.json(await linhasDeQuem(c, u, mes, militares));
  });

  /** Quem não está no mês da Grade, pelo nome de guerra ou pela matrícula (6.95): só para ler. */
  r.get('/unidades/:u/grade/:mes/busca', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await buscarNaGrade(dep.banco, u, mes, c.req.query('texto') ?? '', hojeRecife()));
  });

  /** O dia de um militar na grade: serviços, choques e onde ele pode entrar ("Adicionar serviço neste dia"). */
  r.get('/unidades/:u/grade/:mes/militares/:militarId/dias/:data', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    const data = c.req.param('data');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    if (!Data.safeParse(data).success) return c.json({ erro: 'Data inválida: use o formato aaaa-mm-dd.' }, 400);
    if (data.slice(0, 7) !== mes) return c.json({ erro: 'A data precisa ser do mês da grade.' }, 400);
    const militarId = c.req.param('militarId');
    const painel = Id.safeParse(militarId).success ? await montarPainelDoDia(dep.banco, u, militarId, data, await gradeDeCima(c, u, c.req.query('daGrade'))) : null;
    if (!painel) return c.json({ erro: 'Militar não encontrado nesta seção.' }, 404);
    return c.json(painel);
  });

  /**
   * 6.261: o "Escalar" de uma aba do "Adicionar serviço neste dia": várias alocações do militar no dia, tudo ou nada. A porta é a do lançamento de hoje, na unidade de cada item (a da linha, ou a da Grade de cima,
   * 6.121); a escala da rodada recusa; a trava do passado vale para cada item, com a justificativa uma vez só. Confere todos os itens (cada um com os anteriores já gravados na transação) e, se algum falha,
   * desfaz tudo: 409 com a lista. Sem falha, 201 com os ids e as linhas da Grade do militar, para a tela trocar só a linha.
   */
  r.post('/unidades/:u/grade/:mes/militares/:militarId/dias/:data/alocacoes', async (c) => {
    const u = c.req.param('u');
    const mes = c.req.param('mes');
    const data = c.req.param('data');
    const militarId = c.req.param('militarId');
    // a porta primeiro: quem não tem nível de acesso na unidade recebe 403 antes de qualquer conferência do pedido
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    if (!Data.safeParse(data).success) return c.json({ erro: 'Data inválida: use o formato aaaa-mm-dd.' }, 400);
    if (data.slice(0, 7) !== mes) return c.json({ erro: 'A data precisa ser do mês da grade.' }, 400);
    const corpo = await lerCorpo(c, NovasAlocacoesDoDia);
    if (!corpo.ok) return corpo.resposta;
    const { itens, mesmoAfastado, justificativa } = corpo.dados;
    if (itens.some((i) => Boolean(i.guarnicaoId) !== Boolean(i.funcaoId))) return c.json({ erro: 'Escolha a guarnição e a função juntas, ou nenhuma das duas.' }, 400);
    if (!Id.safeParse(militarId).success || !(await dep.banco.query('select 1 from militar where id = $1', [militarId])).rows.length) return c.json({ erro: 'Militar não encontrado nesta seção.' }, 404);
    // a porta de cada unidade que o pedido toca: a opção da Grade de cima lança na unidade dela (e a pessoa precisa ter nível de acesso nela)
    const unidades = [...new Set(itens.map((i) => i.unidadeId ?? u))];
    for (const unidade of unidades) {
      if (unidade === u) continue;
      if ((await gradeDeCima(c, u, unidade)) !== unidade) return c.json({ erro: 'Sem nível de acesso nesta unidade.' }, 403);
    }
    for (const escalaId of new Set(itens.flatMap((i) => (i.escalaId ? [i.escalaId] : [])))) {
      if ((await dep.banco.query('select 1 from escala where id = $1 and distribuicao <> $2', [escalaId, 'pre_escala'])).rows.length) return c.json({ erro: MSG_RODADA }, 409);
    }
    const usuarioId = c.get('usuarioId');
    const tocados: Tocado[] = itens.map((i) => ({ escalaId: i.escalaId, unidadeId: i.unidadeId ?? u, data, turnoId: i.turnoId }));
    try {
      const alocacoes = await comUsuario(dep.banco, usuarioId, (tx) =>
        comPassado(tx, usuarioId, tocados, justificativa, async () => {
          const feito = await lancarNoDia(tx, u, militarId, data, itens, mesmoAfastado === undefined ? {} : { mesmoAfastado });
          // uma falha desfaz a transação inteira: nada fica gravado, nem o que passou antes dela
          if ('falhas' in feito) throw new NadaLancado(feito.falhas);
          return feito.alocacoes;
        }),
      );
      const criadas: AlocacoesDoDiaCriadas = { alocacoes, linhas: await linhasDeQuem(c, u, mes, [militarId]) };
      return c.json(criadas, 201);
    } catch (e) {
      if (e instanceof NadaLancado) return c.json({ erro: FRASE_NADA_LANCADO, falhas: e.falhas } satisfies RecusaDoDia, 409);
      const p = respostaDoPassado(c, e);
      if (p) return p;
      if (e instanceof Recusa) return c.json({ erro: e.message }, 409);
      if (e instanceof Proibida) return c.json({ erro: e.message }, 403);
      return respostaDoErroDoBanco(c, e);
    }
  });

  return r;
}
