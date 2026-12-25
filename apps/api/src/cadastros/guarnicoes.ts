// Funções (catálogo da unidade, herdado pelas de baixo) e guarnições com versões por vigência.
import {
  EdicaoFuncao,
  EdicaoGuarnicao,
  Mes,
  mesParaData,
  mesPorExtenso,
  NovaFuncao,
  NovaGuarnicao,
  SituacaoGuarnicao,
  VersaoGuarnicao,
  type ComposicaoSalva,
  type FichaGuarnicao,
  type Escala,
  type Funcao,
  type LinhaGuarnicao,
  type VersaoSalva,
} from 'contratos';
import { candidatos, COLUNAS_DA_ADAPTACAO, encobrir, marcasDaAdaptacao, unidadeQueLe, type LinhaDaAdaptacao } from './heranca.ts';
import { normalizar } from 'dominio';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { desativadaAPartirDe, versaoNoMes } from './guarnicoes-regras.ts';
import { exigirSemTrava, travarSeOTemaEstiver } from '../travas/travas.ts';
import { adaptacaoNaFicha } from './adaptacao.ts';
import { registrarMudanca } from './mudanca.ts';
import { nomeNaLinha, nomeNaLinhaAoRenomear, recusaDoNomeNaLinha } from './nome-na-linha.ts';

type Ctx = Context<AmbienteApi>;
const MSG_NOME = { '23505': 'Já existe uma guarnição com esse nome.' };
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Funções da unidade e das de cima (RN-94), com a chave normalizada do nome. */
export async function funcoesVisiveis(c: Consulta, unidadeId: string): Promise<(Funcao & { chave: string })[]> {
  const { rows } = await c.query<Funcao>(
    `select f.id, f.nome, un.sigla as "unidadeSigla", f.unidade_id <> alvo.id as herdada, f.despacha_ocorrencias as "despachaOcorrencias", f.chefe_da_guarnicao as "chefeDaGuarnicao"
       from funcao f
       join unidade un on un.id = f.unidade_id
       join unidade alvo on alvo.id = $1
      where un.caminho @> alvo.caminho`,
    [unidadeId],
  );
  return rows.sort(porNome).map((f) => ({ ...f, chave: normalizar(f.nome) }));
}

/**
 * O que UM pedido já leu das guarnições (6.213): as versões de cada guarnição e os vínculos de cada escala. Criado no começo do pedido e passado por parâmetro a quem lê; nunca fica guardado entre pedidos
 * (os dados mudam), e não vale num pedido que grava guarnição, vínculo ou composição e depois relê.
 */
export type MemoDoPedido = { versoes: Map<string, VersaoSalva[]>; vinculos: Map<string, Escala['vinculos']> };
export const novoMemoDoPedido = (): MemoDoPedido => ({ versoes: new Map(), vinculos: new Map() });

/** Versões de cada guarnição, a mais recente primeiro, com a composição na ordem gravada. Com o `memo` do pedido, só vai ao banco pelas guarnições que o pedido ainda não leu (todas de uma vez). */
export async function versoesDasGuarnicoes(c: Consulta, ids: string[], memo?: MemoDoPedido): Promise<Map<string, VersaoSalva[]>> {
  if (!memo) return lerVersoes(c, ids);
  const faltam = [...new Set(ids)].filter((id) => !memo.versoes.has(id));
  if (faltam.length) for (const [id, v] of await lerVersoes(c, faltam)) memo.versoes.set(id, v);
  return new Map(ids.map((id) => [id, memo.versoes.get(id)!]));
}

/**
 * Só as versões que valem em algum mês de `de` a `ate` (aaaa-mm): a que está em vigor em `de` e as que começam depois, até `ate`. Quem lê a guarnição num mês só (`versaoNoMes`) recebe a mesma versão
 * que receberia com a história inteira, sem trazer as composições das outras (6.215). Nunca usa o memo do pedido: o memo guarda a história inteira.
 */
export async function versoesEmVigor(c: Consulta, ids: string[], de: string, ate: string): Promise<Map<string, VersaoSalva[]>> {
  return lerVersoes(c, ids, { de, ate });
}

async function lerVersoes(c: Consulta, ids: string[], meses?: { de: string; ate: string }): Promise<Map<string, VersaoSalva[]>> {
  const mapa = new Map<string, VersaoSalva[]>(ids.map((id) => [id, []]));
  if (!ids.length) return mapa;
  const vs = await c.query<{ id: string; guarnicao_id: string; vigencia: string; viatura: string | null; tipo_viatura: string | null; telefone_funcional: string | null; prioridade: number | null; ativa: boolean }>(
    meses
      ? `select v.id, v.guarnicao_id, to_char(v.vigencia_desde, 'YYYY-MM') as vigencia, v.viatura, v.tipo_viatura, v.telefone_funcional, v.prioridade, v.ativa
           from guarnicao_versao v
          where v.guarnicao_id = any($1) and v.vigencia_desde <= $3::date
            and v.vigencia_desde >= coalesce((select max(x.vigencia_desde) from guarnicao_versao x where x.guarnicao_id = v.guarnicao_id and x.vigencia_desde <= $2::date), date '0001-01-01')
          order by v.vigencia_desde desc`
      : `select id, guarnicao_id, to_char(vigencia_desde, 'YYYY-MM') as vigencia, viatura, tipo_viatura, telefone_funcional, prioridade, ativa
           from guarnicao_versao where guarnicao_id = any($1) order by vigencia_desde desc`,
    meses ? [ids, mesParaData(meses.de), mesParaData(meses.ate)] : [ids],
  );
  const cs = vs.rows.length
    ? (
        await c.query<{ guarnicao_versao_id: string; funcao_id: string; funcao: string; minimo: number; maximo: number | null; cnh_exigida: string | null }>(
          `select co.guarnicao_versao_id, co.funcao_id, f.nome as funcao, co.minimo, co.maximo, co.cnh_exigida
             from composicao co join funcao f on f.id = co.funcao_id
            where co.guarnicao_versao_id = any($1) order by co.ordem`,
          [vs.rows.map((v) => v.id)],
        )
      ).rows
    : [];
  for (const v of vs.rows) {
    const composicao: ComposicaoSalva[] = cs
      .filter((x) => x.guarnicao_versao_id === v.id)
      .map((x) => ({ funcaoId: x.funcao_id, funcao: x.funcao, minimo: x.minimo, maximo: x.maximo, cnhExigida: x.cnh_exigida }));
    mapa.get(v.guarnicao_id)!.push({ vigencia: v.vigencia, viatura: v.viatura, tipoViatura: v.tipo_viatura, telefoneFuncional: v.telefone_funcional, prioridade: v.prioridade, ativa: v.ativa, composicao });
  }
  return mapa;
}

/** Cria ou substitui a versão da vigência (aaaa-mm) e regrava a composição na ordem recebida. */
export async function gravarVersao(tx: Consulta, guarnicaoId: string, vigencia: string, v: VersaoGuarnicao): Promise<void> {
  const id = (
    await tx.query<{ id: string }>(
      // o telefone que não veio (a planilha, uma tela que não o tem) continua: o da própria versão ou, numa versão nova, o da anterior
      `insert into guarnicao_versao (guarnicao_id, vigencia_desde, viatura, tipo_viatura, prioridade, ativa, telefone_funcional)
       values ($1, $2, $3, $4, $5, $6, case when $7 then $8 else (select telefone_funcional from guarnicao_versao where guarnicao_id = $1 and vigencia_desde < $2::date order by vigencia_desde desc limit 1) end)
       on conflict (guarnicao_id, vigencia_desde)
       do update set viatura = excluded.viatura, tipo_viatura = excluded.tipo_viatura, prioridade = excluded.prioridade, ativa = excluded.ativa,
                     telefone_funcional = case when $7 then excluded.telefone_funcional else guarnicao_versao.telefone_funcional end
       returning id`,
      [guarnicaoId, mesParaData(vigencia), v.viatura, v.tipoViatura, v.prioridade, v.ativa, v.telefoneFuncional !== undefined, v.telefoneFuncional ?? null],
    )
  ).rows[0]!.id;
  await tx.query('delete from composicao where guarnicao_versao_id = $1', [id]);
  for (const [i, l] of v.composicao.entries()) {
    await tx.query(
      'insert into composicao (guarnicao_versao_id, funcao_id, minimo, maximo, cnh_exigida, ordem) values ($1, $2, $3, $4, $5, $6)',
      [id, l.funcaoId, l.minimo, l.maximo, l.cnhExigida, i],
    );
  }
}

/** `leitorId` (6.98.5): quem lê vê em "Onde é usada" só as escalas da própria unidade, das de cima e das de baixo (não as de uma seção irmã). Sem ele, todas. */
export async function carregarFicha(c: Consulta, id: string, leitorId?: string): Promise<FichaGuarnicao | null> {
  const g = (
    await c.query<{ id: string; nome: string; ese_lancamento_id: string | null }>(
      'select id, nome, ese_lancamento_id from guarnicao where id = $1',
      [id],
    )
  ).rows[0];
  if (!g) return null;
  // 6.264.1: as funções do ESE ficam guardadas mesmo quando o lançamento da guarnição troca; a tela mostra a que deixou de valer
  const funcoesEse = (await c.query<{ funcaoId: string; eseFuncaoId: string }>('select funcao_id as "funcaoId", ese_funcao_id as "eseFuncaoId" from guarnicao_funcao_ese where guarnicao_id = $1 order by funcao_id', [id])).rows;
  const versoes = (await versoesDasGuarnicoes(c, [id])).get(id)!;
  const { rows } = await c.query<{ escalaId: string; escala: string; inicio: string; fim: string }>(
    `select e.id as "escalaId", e.nome as escala, to_char(eg.inicio, 'HH24:MI') as inicio, to_char(eg.fim, 'HH24:MI') as fim
       from escala_guarnicao eg
       join escala_vinculo_versao v on v.id = eg.versao_id
       join escala e on e.id = v.escala_id
       join unidade dona on dona.id = e.unidade_id
      where eg.guarnicao_id = $1
        and ($3::uuid is null or exists (select 1 from unidade l where l.id = $3 and (dona.caminho @> l.caminho or l.caminho @> dona.caminho)))
        and v.vigencia_desde = (select max(v2.vigencia_desde) from escala_vinculo_versao v2 where v2.escala_id = v.escala_id and v2.vigencia_desde <= $2)
      order by e.nome, eg.inicio, eg.fim`,
    [id, mesParaData(hojeRecife().slice(0, 7)), leitorId ?? null],
  );
  const usadaEm: FichaGuarnicao['usadaEm'] = [];
  for (const r of rows) {
    let item = usadaEm.find((u) => u.escalaId === r.escalaId);
    if (!item) usadaEm.push((item = { escalaId: r.escalaId, escala: r.escala, faixas: [] }));
    item.faixas.push({ inicio: r.inicio, fim: r.fim });
  }
  return { id: g.id, nome: g.nome, versoes, desativadaAPartirDe: desativadaAPartirDe(versoes), usadaEm, eseLancamentoId: g.ese_lancamento_id, funcoesEse };
}

/** 400 por campo para as funções que a unidade não enxerga. */
async function funcoesForaDoCatalogo(c: Consulta, unidadeId: string, v: VersaoGuarnicao, prefixo = ''): Promise<Record<string, string>> {
  const ids = new Set((await funcoesVisiveis(c, unidadeId)).map((f) => f.id));
  const campos: Record<string, string> = {};
  v.composicao.forEach((l, i) => {
    if (!ids.has(l.funcaoId)) campos[`${prefixo}composicao.${i}.funcaoId`] = 'Esta função não está no catálogo da seção.';
  });
  return campos;
}


async function nomeJaUsado(c: Consulta, unidadeId: string, nome: string, exceto?: string): Promise<boolean> {
  const { rows } = await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where unidade_id = $1', [unidadeId]);
  return rows.some((g) => g.id !== exceto && normalizar(g.nome) === normalizar(nome));
}

export function mesPassado(c: Ctx, vigencia: string): Response | null {
  const atual = hojeRecife().slice(0, 7);
  return vigencia < atual ? c.json({ erro: `Só dá para mudar a partir de ${mesPorExtenso(atual)}.` }, 409) : null;
}

export function rotasGuarnicoes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/funcoes', '/unidades/:u/guarnicoes', '/guarnicoes/*', '/funcoes/*']) r.use(caminho, sessao);

  /** Papel de cadastro na unidade da guarnição; 404 se ela não existe. */
  async function daGuarnicao(c: Ctx, id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, 'guarnicao', id);
    if (!unidadeId) return { resposta: c.json({ erro: 'Guarnição não encontrada.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  r.get('/unidades/:u/funcoes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    return c.json((await funcoesVisiveis(dep.banco, u)).map(({ chave: _chave, ...f }) => f));
  });

  r.post('/unidades/:u/funcoes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'funcoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaFuncao);
    if (!corpo.ok) return corpo.resposta;
    const igual = (await funcoesVisiveis(dep.banco, u)).find((f) => f.chave === normalizar(corpo.dados.nome));
    if (igual) return c.json({ erro: `Já existe a função "${igual.nome}" (${igual.unidadeSigla}).` }, 409);
    // 6.306: o catálogo só olha para cima; a mesma linha inclui as unidades de baixo
    const naLinha = await nomeNaLinha(dep.banco, 'funcao', u, corpo.dados.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    try {
      const funcao = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (await tx.query<{ id: string }>('insert into funcao (unidade_id, nome) values ($1, $2) returning id', [u, corpo.dados.nome])).rows[0]!.id;
        const sigla = (await tx.query<{ sigla: string }>('select sigla from unidade where id = $1', [u])).rows[0]!.sigla;
        const f: Funcao = { id, nome: corpo.dados.nome, unidadeSigla: sigla, herdada: false, despachaOcorrencias: false, chefeDaGuarnicao: false };
        return f;
      });
      return c.json(funcao, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.patch('/funcoes/:id', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'funcao', id);
    if (!unidadeId) return c.json({ erro: 'Função não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, unidadeId, 'funcoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoFuncao);
    if (!corpo.ok) return corpo.resposta;
    const visiveis = await funcoesVisiveis(dep.banco, unidadeId);
    // mudar só a caixa ou o acento do próprio nome é permitido
    const igual = visiveis.find((f) => f.id !== id && f.chave === normalizar(corpo.dados.nome));
    if (igual) return c.json({ erro: `Já existe a função "${igual.nome}" (${igual.unidadeSigla}).` }, 409);
    const naLinha = await nomeNaLinhaAoRenomear(dep.banco, 'funcao', id, unidadeId, corpo.dados.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    const atual = visiveis.find((f) => f.id === id)!;
    const { nome, despachaOcorrencias, chefeDaGuarnicao } = corpo.dados;
    // a marca que dá o despacho abre as ocorrências do grupamento (com o estado das vítimas) a quem for escalado na função: é do gestor, como a lista de habilitados (6.210.1)
    if (despachaOcorrencias !== undefined && despachaOcorrencias !== atual.despachaOcorrencias && !(await temPapel(dep.banco, c.get('usuarioId'), unidadeId, GESTAO, hojeRecife()))) {
      return c.json({ erro: 'Só o gestor marca a função que despacha ocorrências.' }, 403);
    }
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
        tx.query('update funcao set nome = $2, despacha_ocorrencias = coalesce($3, despacha_ocorrencias), chefe_da_guarnicao = coalesce($4, chefe_da_guarnicao) where id = $1', [id, nome, despachaOcorrencias ?? null, chefeDaGuarnicao ?? null]),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    const funcao: Funcao = {
      id, nome, unidadeSigla: atual.unidadeSigla, herdada: false,
      despachaOcorrencias: despachaOcorrencias ?? atual.despachaOcorrencias, chefeDaGuarnicao: chefeDaGuarnicao ?? atual.chefeDaGuarnicao,
    };
    return c.json(funcao);
  });

  r.get('/unidades/:u/guarnicoes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const mes = c.req.query('mes') ?? hojeRecife().slice(0, 7);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    // 6.98.5: os modelos da unidade e os que descem (o vigente no mês é o que vale para o encobrimento)
    const vistos = encobrir(await candidatos(dep.banco, 'guarnicao', u, mes));
    const guardados = new Map(vistos.map((v) => [v.id, v.guardadoPor]));
    const valem = new Map(vistos.map((v) => [v.id, v.apto]));
    const { rows } = await dep.banco.query<LinhaDaAdaptacao & { id: string; nome: string; herdado_de: string | null }>(
      `select x.id, x.nome, case when x.unidade_id = $2 then null else un.sigla end as herdado_de, ${COLUNAS_DA_ADAPTACAO('guarnicao').colunas} from guarnicao x join unidade un on un.id = x.unidade_id where x.id = any($1::uuid[])`,
      [vistos.map((v) => v.id), u],
    );
    const versoes = await versoesDasGuarnicoes(dep.banco, rows.map((g) => g.id));
    const linhas: LinhaGuarnicao[] = rows.map((g) => {
      const todas = versoes.get(g.id)!;
      const vigente = versaoNoMes(todas, mes);
      const v = vigente ?? todas[todas.length - 1] ?? null;
      return {
        id: g.id,
        nome: g.nome,
        viatura: v?.viatura ?? null,
        prioridade: v?.prioridade ?? null,
        ativa: v?.ativa ?? true,
        minimo: v ? v.composicao.reduce((s, x) => s + x.minimo, 0) : 0,
        // a guarnição com função sem limite (6.134) não tem soma: o máximo nulo diz "sem limite"
        maximo: v ? (v.composicao.some((x) => x.maximo === null) ? null : v.composicao.reduce((s, x) => s + x.maximo!, 0)) : 0,
        aPartirDe: !vigente && v ? v.vigencia : null,
        herdadoDe: g.herdado_de,
        ...marcasDaAdaptacao(g, guardados.get(g.id), { mes, vale: valem.get(g.id) }),
      };
    });
    linhas.sort((a, b) => (a.prioridade ?? Infinity) - (b.prioridade ?? Infinity) || porNome(a, b));
    return c.json(linhas);
  });

  r.post('/unidades/:u/guarnicoes', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'guarnicoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaGuarnicao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    // o "Vale desde" do modelo aceita mês passado (decisão de 21/11/2026); só desativar a partir de um mês passado continua recusado
    const campos = await funcoesForaDoCatalogo(dep.banco, u, d.versao, 'versao.');
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    if (await nomeJaUsado(dep.banco, u, d.nome)) return c.json({ erro: MSG_NOME['23505'] }, 409);
    const naLinha = await nomeNaLinha(dep.banco, 'guarnicao', u, d.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    try {
      const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (
          await tx.query<{ id: string }>('insert into guarnicao (unidade_id, nome) values ($1, $2) returning id', [u, d.nome])
        ).rows[0]!.id;
        await gravarVersao(tx, id, d.vigencia, d.versao);
        await travarSeOTemaEstiver(tx, 'guarnicoes', u, id);
        return carregarFicha(tx, id);
      });
      return c.json(ficha, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, MSG_NOME);
    }
  });

  r.get('/guarnicoes/:id', async (c) => {
    const id = c.req.param('id');
    const donaId = await unidadeDoRegistro(dep.banco, 'guarnicao', id);
    if (!donaId) return c.json({ erro: 'Guarnição não encontrada.' }, 404);
    // 6.98.5: a ficha herdada abre só para leitura: o acesso é conferido na unidade de quem lê (`?unidade=`, a dona ou uma abaixo dela)
    const leitor = await unidadeQueLe(c, dep.banco, donaId);
    if (leitor instanceof Response) return leitor;
    const negado = await exigirPapel(c, leitor.unidadeId, CADASTRO);
    if (negado) return negado;
    return c.json({ ...(await carregarFicha(dep.banco, id, leitor.unidadeId))!, herdadoDe: leitor.herdadoDe, ...(await adaptacaoNaFicha(c, dep.banco, 'guarnicao', id, donaId, leitor.unidadeId)) });
  });

  r.patch('/guarnicoes/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daGuarnicao(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'guarnicoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoGuarnicao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const atual = (await dep.banco.query<{ nome: string }>('select nome from guarnicao where id = $1', [id])).rows[0]!;
    if (d.nome && (await nomeJaUsado(dep.banco, acesso.unidadeId, d.nome, id))) return c.json({ erro: MSG_NOME['23505'] }, 409);
    const naLinha = d.nome ? await nomeNaLinhaAoRenomear(dep.banco, 'guarnicao', id, acesso.unidadeId, d.nome) : null;
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    try {
      const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('update guarnicao set nome = $2 where id = $1', [id, d.nome ?? atual.nome]);
        await registrarMudanca(tx, 'guarnicao', id, 'os dados', c.get('usuarioId'));
        return carregarFicha(tx, id);
      });
      return c.json(ficha);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, MSG_NOME);
    }
  });

  r.post('/guarnicoes/:id/situacao', async (c) => {
    const id = c.req.param('id');
    const acesso = await daGuarnicao(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'guarnicoes');
    if (travado) return travado;
    const corpo = await lerCorpo(c, SituacaoGuarnicao);
    if (!corpo.ok) return corpo.resposta;
    const { ativa, aPartirDe } = corpo.dados;
    const passado = mesPassado(c, aPartirDe);
    if (passado) return passado;
    const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      const versoes = (await versoesDasGuarnicoes(tx, [id])).get(id)!;
      const base = versaoNoMes(versoes, aPartirDe);
      // a versão em vigor no mês vira uma nova a partir dele; as posteriores seguem a mesma situação
      if (base && base.vigencia !== aPartirDe) {
        await gravarVersao(tx, id, aPartirDe, {
          viatura: base.viatura,
          tipoViatura: base.tipoViatura,
          telefoneFuncional: base.telefoneFuncional ?? null,
          prioridade: base.prioridade,
          ativa,
          composicao: base.composicao.map((x) => ({ funcaoId: x.funcaoId, minimo: x.minimo, maximo: x.maximo, cnhExigida: x.cnhExigida as VersaoGuarnicao['composicao'][number]['cnhExigida'] })),
        });
      }
      await tx.query('update guarnicao_versao set ativa = $2 where guarnicao_id = $1 and vigencia_desde >= $3', [id, ativa, mesParaData(aPartirDe)]);
      await registrarMudanca(tx, 'guarnicao', id, 'a situação', c.get('usuarioId'));
      return carregarFicha(tx, id);
    });
    return c.json(ficha);
  });

  r.put('/guarnicoes/:id/versoes/:mes', async (c) => {
    const id = c.req.param('id');
    const acesso = await daGuarnicao(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'guarnicoes');
    if (travado) return travado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, VersaoGuarnicao);
    if (!corpo.ok) return corpo.resposta;
    // nova versão também aceita mês passado (o primeiro modelo vale "de muito tempo atrás")
    const campos = await funcoesForaDoCatalogo(dep.banco, acesso.unidadeId, corpo.dados);
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await gravarVersao(tx, id, mes, corpo.dados);
      await registrarMudanca(tx, 'guarnicao', id, `a versão de ${mesPorExtenso(mes)}`, c.get('usuarioId'));
      return carregarFicha(tx, id);
    });
    return c.json(ficha);
  });

  return r;
}
