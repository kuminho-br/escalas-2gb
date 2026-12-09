// Configurações: o catálogo do sistema (tipos de afastamento) e parâmetros por unidade.
import { EdicaoItemCatalogo, Mes, mesParaData, mesPorExtenso, NovoItemCatalogo, NovoParametro, type ItemCatalogo, type Parametro } from 'contratos';
import { defDoSistema, PARAM_CATALOGO, PARAM_SISTEMA_NOVO, paramConverter, type DefParametro, type ValorParametro } from 'dominio';
import { Hono } from 'hono';
import { CADASTRO, GESTAO, exigirAdministradorRaiz, exigirAlgumPapel, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirSemTrava } from '../travas/travas.ts';

/**
 * Chaves editáveis. Saíram: SECAO_PADRAO (o seletor de unidade substitui), LINHAS_POR_MILITAR
 * (espaço da grade na planilha; não se aplica ao sistema novo) e ADM_CUMPRE_CARGA (6.37: o choque de horário vale para todos, sem configuração).
 */
export const CHAVES_SISTEMA = ['CARGA_MENSAL_HORAS', 'SALDOS_ADM_POR_MILITAR', 'FLEXIBILIDADE_VOLUNTARIADO_HORAS', 'PERMITIR_PJES_ANTES_DO_PRONTO', 'PERMUTA_SERVICOS_DIFERENTES', 'PERMUTA_FUNCOES_DIFERENTES', 'CICLO_DO_PRONTO_EQUIPES'];
const DEFINICOES: DefParametro[] = [...PARAM_CATALOGO, ...PARAM_SISTEMA_NOVO].filter((d) => CHAVES_SISTEMA.includes(d.chave));

const ordenarPorNome = <T extends { nome: string }>(l: T[]) => l.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

function rotasCatalogo(r: Hono<AmbienteApi>, caminho: string, tabela: 'tipo_afastamento') {
  r.get(caminho, async (c) => {
    const negado = await exigirAlgumPapel(c);
    if (negado) return negado;
    const { rows } = await c.get('banco').query<ItemCatalogo>(`select id, nome, ativo from ${tabela}`);
    return c.json(ordenarPorNome(rows));
  });

  r.post(caminho, async (c) => {
    const negado = await exigirAdministradorRaiz(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoItemCatalogo);
    if (!corpo.ok) return corpo.resposta;
    try {
      const item = await comUsuario(c.get('banco'), c.get('usuarioId'), async (tx) =>
        (await tx.query<ItemCatalogo>(`insert into ${tabela} (nome) values ($1) returning id, nome, ativo`, [corpo.dados.nome])).rows[0]!,
      );
      return c.json(item, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.patch(`${caminho}/:id`, async (c) => {
    const negado = await exigirAdministradorRaiz(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, EdicaoItemCatalogo);
    if (!corpo.ok) return corpo.resposta;
    try {
      const item = await comUsuario(c.get('banco'), c.get('usuarioId'), async (tx) =>
        (
          await tx.query<ItemCatalogo>(
            `update ${tabela} set nome = coalesce($2, nome), ativo = coalesce($3, ativo)
              where id::text = $1 returning id, nome, ativo`,
            [c.req.param('id'), corpo.dados.nome ?? null, corpo.dados.ativo ?? null],
          )
        ).rows[0],
      );
      return item ? c.json(item) : c.json({ erro: 'Item não encontrado.' }, 404);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });
}

type LinhaParam = { chave: string; vigencia: string; valor: unknown; norma_referencia: string | null; sigla: string; nivel: number; propria: boolean };

const SELECT_PARAMETROS = `select p.chave, to_char(p.vigencia_desde, 'YYYY-MM') as vigencia, p.valor, p.norma_referencia,
              a.sigla, nlevel(a.caminho) as nivel, a.id = $1 as propria
         from parametro p
         join unidade a on a.id = p.unidade_id
         join unidade u on u.id = $1
        where a.caminho @> u.caminho`;

/** A linha em vigor no mês: a unidade mais próxima com a chave (vigência <= mês), na maior vigência. */
const linhaEmVigor = (daChave: LinhaParam[], mes: string) =>
  daChave.filter((l) => l.vigencia <= mes).sort((a, b) => b.nivel - a.nivel || (a.vigencia < b.vigencia ? 1 : -1))[0];

/** `parametroEmVigor` de várias unidades numa leitura só (o alcance traz militares de muitas, 6.95). */
export async function parametroEmVigorDasUnidades(c: Consulta, unidadeIds: string[], chave: string, mes: string): Promise<Map<string, ValorParametro>> {
  const def = defDoSistema(chave);
  const { rows } = await c.query<LinhaParam & { unidade: string }>(
    `select u.id as unidade, p.chave, to_char(p.vigencia_desde, 'YYYY-MM') as vigencia, p.valor, p.norma_referencia, a.sigla, nlevel(a.caminho) as nivel, a.id = u.id as propria
       from unidade u join unidade a on a.caminho @> u.caminho join parametro p on p.unidade_id = a.id
      where u.id = any($1::uuid[]) and p.chave = $2`,
    [unidadeIds, chave],
  );
  return new Map(unidadeIds.map((u) => {
    const v = linhaEmVigor(rows.filter((r) => r.unidade === u), mes);
    return [u, (v ? v.valor : def?.padrao) as ValorParametro] as const;
  }));
}

/**
 * O valor em vigor de um parâmetro em cada par de unidade e mês, numa consulta só (a chave do resultado é `${unidadeId}|${mes}`): o de quem confere o choque entre serviços de várias unidades
 * e meses (6.147, item 90) não pode ir ao banco uma vez por par.
 */
export async function parametroEmVigorDosPares(c: Consulta, pares: { unidadeId: string; mes: string }[], chave: string): Promise<Map<string, ValorParametro>> {
  const resultado = new Map<string, ValorParametro>();
  if (!pares.length) return resultado;
  const def = defDoSistema(chave);
  const unidadeIds = [...new Set(pares.map((p) => p.unidadeId))];
  const { rows } = await c.query<LinhaParam & { unidade: string }>(
    `select u.id as unidade, p.chave, to_char(p.vigencia_desde, 'YYYY-MM') as vigencia, p.valor, p.norma_referencia, a.sigla, nlevel(a.caminho) as nivel, a.id = u.id as propria
       from unidade u join unidade a on a.caminho @> u.caminho join parametro p on p.unidade_id = a.id
      where u.id = any($1::uuid[]) and p.chave = $2`,
    [unidadeIds, chave],
  );
  for (const { unidadeId, mes } of pares) {
    const v = linhaEmVigor(rows.filter((r) => r.unidade === unidadeId), mes);
    resultado.set(`${unidadeId}|${mes}`, (v ? v.valor : def?.padrao) as ValorParametro);
  }
  return resultado;
}

/** O valor de um parâmetro numa unidade e mês: o próprio ou o herdado do nível de cima, ou o padrão do sistema. */
export async function parametroEmVigor(c: Consulta, unidadeId: string, chave: string, mes: string): Promise<ValorParametro> {
  const def = defDoSistema(chave);
  const { rows } = await c.query<LinhaParam>(`${SELECT_PARAMETROS} and p.chave = $2`, [unidadeId, chave]);
  const v = linhaEmVigor(rows, mes);
  return (v ? v.valor : def?.padrao) as ValorParametro;
}

/** Valor em vigor no mês de cada parâmetro editável. */
function resolver(linhas: LinhaParam[], mes: string): Parametro[] {
  return DEFINICOES.map((def) => {
    const daChave = linhas.filter((l) => l.chave === def.chave);
    const v = linhaEmVigor(daChave, mes);
    const historico = [...daChave]
      .sort((a, b) => (a.vigencia === b.vigencia ? a.nivel - b.nivel : a.vigencia < b.vigencia ? -1 : 1))
      .map((l) => ({ vigencia: l.vigencia, valor: l.valor, normaReferencia: l.norma_referencia, unidadeSigla: l.sigla }));
    return {
      chave: def.chave,
      rotulo: def.rotulo ?? def.chave,
      descricao: def.descricao ?? '',
      tipo: def.tipo,
      valor: (v ? v.valor : def.padrao) as Parametro['valor'],
      vigencia: v ? v.vigencia : '',
      normaReferencia: v ? v.norma_referencia : null,
      origem: !v ? 'padrao' : v.propria ? 'propria' : 'herdada',
      unidadeSigla: v ? v.sigla : null,
      historico,
    };
  });
}

export function rotasConfiguracoes(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/sistema/*', exigirSessao(dep.banco, dep.auth));
  r.use('/unidades/:u/parametros', exigirSessao(dep.banco, dep.auth));

  rotasCatalogo(r, '/sistema/tipos-afastamento', 'tipo_afastamento');

  r.get('/unidades/:u/parametros', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const mes = c.req.query('mes') ?? hojeRecife().slice(0, 7);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const { rows } = await c.get('banco').query<LinhaParam>(SELECT_PARAMETROS, [u]);
    return c.json(resolver(rows, mes));
  });

  r.post('/unidades/:u/parametros', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoParametro);
    if (!corpo.ok) return corpo.resposta;
    const { chave, valor, vigencia, normaReferencia } = corpo.dados;
    // o ciclo do Pronto é do assunto Equipes; as demais regras são de Regras do processo (6.98.2)
    const travado = await exigirSemTrava(c, u, chave === 'CICLO_DO_PRONTO_EQUIPES' ? 'equipes' : 'regras');
    if (travado) return travado;
    const def = CHAVES_SISTEMA.includes(chave) ? defDoSistema(chave) : null;
    if (!def) return c.json({ erro: 'Esta configuração não existe.', campos: { chave: 'Esta configuração não existe.' } }, 400);
    const conv = paramConverter(def, valor);
    if (!conv.ok) return c.json({ erro: conv.erro, campos: { valor: conv.erro } }, 400);
    const atual = hojeRecife().slice(0, 7);
    if (vigencia < atual) return c.json({ erro: `Só dá para mudar a partir de ${mesPorExtenso(atual)}.` }, 409);

    await comUsuario(dep.banco, c.get('usuarioId'), (tx) =>
      tx.query(
        `insert into parametro (chave, unidade_id, vigencia_desde, valor, norma_referencia)
         values ($1, $2, $3, $4::jsonb, $5)
         on conflict (chave, unidade_id, vigencia_desde)
         do update set valor = excluded.valor, norma_referencia = excluded.norma_referencia`,
        [def.chave, u, mesParaData(vigencia), JSON.stringify(conv.valor), normaReferencia || null],
      ),
    );
    return c.json({ chave: def.chave, vigencia }, 201);
  });

  return r;
}
