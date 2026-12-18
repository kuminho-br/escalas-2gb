// Rotas da Grade geral: o mês de todo o efetivo da seção.
import { Data, Id, Mes, type LinhasDaGrade } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, temPapel, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { marcarTravasDoRemover } from '../escala/lote.ts';
import { buscarNaGrade } from './busca.ts';
import { montarPainelDoDia } from './dia.ts';
import { montarGradeDoMes } from './grade.ts';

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

  /** 6.251: depois de lançar, a Grade relê só as linhas de quem mudou (`?militares=id,id`, no máximo 10), no mesmo agrupamento da Grade aberta (`abaixo`, `agrupar`). */
  r.get('/unidades/:u/grade/:mes/linhas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const militares = [...new Set((c.req.query('militares') ?? '').split(',').filter(Boolean))];
    if (!militares.length || militares.length > MAXIMO_DE_MILITARES || !militares.every((id) => Id.safeParse(id).success)) return c.json({ erro: `Informe de 1 a ${MAXIMO_DE_MILITARES} militares.` }, 400);
    const grade = await montarGradeDoMes(dep.banco, u, mes, { abaixo: c.req.query('abaixo') === '1', agrupar: c.req.query('agrupar') === 'equipe' ? 'equipe' : 'unidade', soOsMilitares: militares });
    const comTravas = await marcarTravasDoRemover(dep.banco, c.get('usuarioId'), grade);
    const linhas: LinhasDaGrade = { grupos: comTravas.grupos.map((g) => ({ chave: g.chave, linhas: g.linhas })) };
    return c.json(linhas);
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

  return r;
}
