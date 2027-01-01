// A herança dos cadastros (6.98.5): serviços, guarnições e escalas descem pela árvore, por referência (como os feriados, as equipes e as funções). A unidade de baixo vê o item de cima só para leitura.
// Quem grava continua sendo só a dona. A única cópia é a adaptação (6.98.6), que encobre a origem pelo elo (`adapta_id`) enquanto vale; a trava de cima a deixa guardada. Desde a 6.307.2 só o elo
// encobre: o nome não esconde mais nada (o nome único na linha, 6.306, impede o repetido). O encobrimento vale para as listas e para as leituras do mês: nunca troca um id já gravado (`naArvore`).
import type { Context } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import type { Banco, Consulta } from '../banco/banco.ts';
import { mesParaData, type Adaptacao } from 'contratos';
import { hojeRecife } from '../datas.ts';

export const MSG_ITEM_FORA = 'Este cadastro não é desta unidade nem de uma acima dela.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Herdavel = 'servico' | 'modelo_guarnicao' | 'escala';
/** O assunto da configuração (o das travas) de cada cadastro que desce. */
export const ASSUNTO_DO_HERDAVEL: Record<Herdavel, 'servicos' | 'guarnicoes' | 'escalas'> = { servico: 'servicos', modelo_guarnicao: 'guarnicoes', escala: 'escalas' };
/**
 * `nivel`: o nível da dona na árvore (maior = mais próxima da unidade consultada). `herdadoDe`: a sigla da dona quando ela não é a unidade consultada; `null` no item próprio. 6.98.6: `adaptaId`, a
 * origem de quem é adaptação; `apto`, ativo e em vigor no mês consultado; `travadoPor`, a sigla da unidade cuja trava alcança o item de cima para quem consulta (no próprio, sempre `null`).
 */
export type Candidato = { id: string; nome: string; ativo: boolean; nivel: number; herdadoDe: string | null; adaptaId: string | null; apto: boolean; travadoPor: string | null; /** o nível da unidade que travou o tema, quando a trava que alcança o item não é dele (nulo ou ausente: trava do item, ou nenhuma) */ nivelDaTravaDoTema?: number | null; /** 6.322: a escala herdada que a unidade (ou uma de cima dela) desligou no mês consultado; sempre falso nos outros cadastros */ desligada?: boolean };

/** Os grupos que se encobrem: os itens ligados pelo elo (a adaptação e a sua origem, mesmo com outro nome). O item sem ligação é um grupo só dele. */
function agrupar<T extends Candidato>(itens: T[]): T[][] {
  const pai = new Map<string, string>();
  const raiz = (k: string): string => {
    const p = pai.get(k);
    if (p === undefined || p === k) return k;
    const r = raiz(p);
    pai.set(k, r);
    return r;
  };
  const unir = (a: string, b: string) => {
    pai.set(raiz(a), raiz(b));
  };
  for (const i of itens) {
    if (i.adaptaId) unir(`i:${i.id}`, `i:${i.adaptaId}`);
  }
  const grupos = new Map<string, T[]>();
  for (const i of itens) {
    const k = raiz(`i:${i.id}`);
    grupos.set(k, [...(grupos.get(k) ?? []), i]);
  }
  return [...grupos.values()];
}

/** 6.322: o grupo tem uma escala herdada que a unidade (ou uma de cima dela) desligou no mês. */
const temDesligada = <T extends Candidato>(grupo: T[]): boolean => grupo.some((i) => i.desligada === true && i.herdadoDe !== null);

/**
 * O travado que vence no grupo. Com trava do próprio item, o travado mais alto. Só com trava de tema, o que a unidade que travou enxerga: o apto mais próximo dela, ela ou acima (a trava do 2º GB
 * não troca o item do 2º GB pelo de mais acima).
 */
function travadoQueVence<T extends Candidato>(grupo: T[]): T | undefined {
  const travados = grupo.filter((i) => i.herdadoDe !== null && i.travadoPor !== null).sort((a, b) => a.nivel - b.nivel);
  const doItem = travados.find((i) => (i.nivelDaTravaDoTema ?? null) === null);
  if (doItem || !travados.length) return doItem;
  const quemTravou = Math.min(...travados.map((i) => i.nivelDaTravaDoTema!));
  return [...travados].reverse().find((i) => i.nivel <= quemTravou && i.apto) ?? travados[0];
}

/**
 * A regra do encobrimento, em cada grupo: com algum item de cima travado, vence o travado (`travadoQueVence`), e os próprios saem guardados (`guardadoPor`); sem trava, vence o primeiro `apto`, do mais
 * próximo ao mais distante. O resultado traz todos os itens da própria unidade (como sempre) e mais o vencedor, se ele vier de cima. A ordem de entrada é mantida.
 */
export function encobrir<T extends Candidato>(itens: T[]): (T & { guardadoPor: string | null })[] {
  const ficam = new Map<T, string | null>();
  for (const grupo of agrupar(itens)) {
    const travado = travadoQueVence(grupo);
    // 6.322: a escala herdada desligada na unidade desliga o grupo todo: nenhuma outra de cima (a origem de uma adaptação, ou a adaptação de uma origem) toma o lugar dela; a trava de cima segue guardando as próprias
    const vencedor = temDesligada(grupo) ? undefined : (travado ?? [...grupo].sort((a, b) => b.nivel - a.nivel).find((i) => i.apto));
    for (const i of grupo) if (i.herdadoDe === null) ficam.set(i, travado?.travadoPor ?? null);
    if (vencedor && vencedor.herdadoDe !== null) ficam.set(vencedor, null);
  }
  return itens.filter((i) => ficam.has(i)).map((i) => ({ ...i, guardadoPor: ficam.get(i)! }));
}

/** A coluna que diz se o item está ativo, em cada cadastro ($2 é o mês consultado). */
const ATIVO: Record<Herdavel, string> = {
  servico: 'x.ativo',
  escala: 'x.ativa',
  // "ativo" na guarnição é a versão em vigor no mês consultado: sem versão em vigor, a guarnição de cima não aparece
  modelo_guarnicao: 'coalesce((select v.ativa from modelo_guarnicao_versao v where v.modelo_id = x.id and v.vigencia_desde <= $2::date order by v.vigencia_desde desc limit 1), false)',
};

/**
 * 6.322: a escala desligada na unidade consultada (`alvo`) ou numa acima dela, em vigor no mês ($2): `escala_desligada` vale para quem desligou e para as de baixo. Só a escala se desliga; os outros
 * cadastros nunca estão desligados.
 */
const DESLIGADA: Record<Herdavel, string> = {
  servico: 'false',
  modelo_guarnicao: 'false',
  escala: `exists (select 1 from escala_desligada d join unidade du on du.id = d.unidade_id where d.escala_id = x.id and du.caminho @> alvo.caminho and d.desde <= $2::date and (d.ate is null or d.ate > $2::date))`,
};

/**
 * Os itens da unidade e das unidades acima dela, no mês ('aaaa-mm'; o padrão é o de hoje), que diz o que está em vigor e o que a trava alcança. `junto` traz outras colunas na mesma consulta (o item
 * é `x`); com uma junção que repete o item (uma linha por turno), use `left join`, para o item sem linhas continuar entrando no encobrimento.
 */
export async function candidatos<E = unknown>(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string, junto?: { colunas: string; juncao?: string; ordem?: string }): Promise<(Candidato & E)[]> {
  const { rows } = await c.query<Candidato & E>(
    `select x.id, x.nome, ${ATIVO[tipo]} as ativo, nlevel(un.caminho) as nivel, case when un.id = alvo.id then null else un.sigla end as "herdadoDe", x.adapta_id as "adaptaId",
            (${ATIVO[tipo]} and not ${DESLIGADA[tipo]} and (x.adapta_id is null or (x.adaptacao_desde <= $2::date and (x.adaptacao_ate is null or x.adaptacao_ate >= $2::date) and not adaptacao_cede('${ASSUNTO_DO_HERDAVEL[tipo]}', x.id, x.adapta_id, x.unidade_id, $2::date)))) as apto,
            ${DESLIGADA[tipo]} as desligada,
            case when un.id = alvo.id then null else trava_que_suspende('${ASSUNTO_DO_HERDAVEL[tipo]}', x.id, alvo.id, $2::date) end as "travadoPor",
            case when un.id = alvo.id then null else nivel_da_trava_so_do_tema('${ASSUNTO_DO_HERDAVEL[tipo]}', x.id, alvo.id, $2::date) end as "nivelDaTravaDoTema"${junto ? `, ${junto.colunas}` : ''}
       from ${tipo} x join unidade un on un.id = x.unidade_id join unidade alvo on alvo.id = $1 ${junto?.juncao ?? ''} where un.caminho @> alvo.caminho${junto?.ordem ? ` order by ${junto.ordem}` : ''}`,
    [unidadeId, mesParaData(mes ?? hojeRecife().slice(0, 7))],
  );
  return rows;
}

/**
 * Para as leituras do mês (horários, blocos, escalas oferecidas): em cada grupo, os itens visíveis que estão aptos e não guardados; sem nenhum assim,
 * todos os visíveis do grupo (o único próprio inativo continua sendo lido). As linhas podem repetir o item (uma por turno): ficam todas as dos itens lidos.
 */
export function paraLeitura<T extends Candidato>(linhas: T[]): T[] {
  const unicos = [...new Map(linhas.map((l) => [l.id, l])).values()];
  const visiveis = new Map(encobrir(unicos).map((i) => [i.id, i]));
  const lidos = new Set<string>();
  // os grupos saem de todos os candidatos: o próprio guardado pode se ligar ao travado de cima por um item que não está à vista
  for (const grupo of agrupar(unicos)) {
    const aVista = grupo.flatMap((i) => visiveis.get(i.id) ?? []);
    const bons = aVista.filter((i) => i.apto && i.guardadoPor === null);
    // 6.322: com a escala desligada no grupo, não vale o "todos os visíveis": a adaptação encerrada ou guardada não toma o lugar do que a unidade desligou
    for (const i of bons.length || temDesligada(grupo) ? bons : aVista) lidos.add(i.id);
  }
  return linhas.filter((l) => lidos.has(l.id));
}

export async function idsParaLeitura(c: Consulta, tipo: Herdavel, unidadeId: string, mes?: string): Promise<string[]> {
  return paraLeitura(await candidatos(c, tipo, unidadeId, mes)).map((x) => x.id);
}

/** As escalas de pré-escala ativas que a unidade lê (as dela e as que descem), por nome, numa consulta só (o painel do dia tem um teto de consultas). */
export async function escalasParaLeitura(c: Consulta, unidadeId: string, mes?: string): Promise<{ id: string; nome: string }[]> {
  const todas = await candidatos<{ distribuicao: string }>(c, 'escala', unidadeId, mes, { colunas: 'x.distribuicao', ordem: 'x.nome' });
  return paraLeitura(todas).filter((e) => e.ativo && e.distribuicao === 'pre_escala').map(({ id, nome }) => ({ id, nome }));
}

/** Os ids cuja dona é a unidade ou uma de cima, SEM o encobrimento: um id já gravado numa composição continua valendo. */
export async function naArvore(c: Consulta, tipo: Herdavel, unidadeId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { rows } = await c.query<{ id: string }>(
    `select x.id from ${tipo} x join unidade un on un.id = x.unidade_id join unidade alvo on alvo.id = $1 where un.caminho @> alvo.caminho and x.id = any($2::uuid[])`,
    [unidadeId, ids.filter((i) => UUID.test(i))],
  );
  return new Set(rows.map((r) => r.id));
}

/**
 * Para as fichas: a unidade de quem lê (`?unidade=`; sem ela, a dona) e a marca `herdadoDe` (a sigla da dona, se quem lê está abaixo dela). Lida de uma unidade acima da dona, a ficha é a da própria
 * dona, sem marca (quem tem nível de acesso acima continua podendo cuidar dela). Unidade de outro ramo é recusada.
 */
export async function unidadeQueLe(c: Context<AmbienteApi>, banco: Banco, donaId: string): Promise<{ unidadeId: string; herdadoDe: string | null } | Response> {
  const pedida = c.req.query('unidade');
  if (pedida === undefined || pedida === donaId) return { unidadeId: donaId, herdadoDe: null };
  if (!UUID.test(pedida)) return c.json({ erro: 'Unidade inválida.' }, 400);
  const ramo = (
    await banco.query<{ sigla: string; acima: boolean }>('select d.sigla, u.caminho @> d.caminho as acima from unidade d join unidade u on u.id = $2 where d.id = $1 and (d.caminho @> u.caminho or u.caminho @> d.caminho)', [donaId, pedida])
  ).rows[0];
  if (!ramo) return c.json({ erro: MSG_ITEM_FORA }, 400);
  return ramo.acima ? { unidadeId: donaId, herdadoDe: null } : { unidadeId: pedida, herdadoDe: ramo.sigla };
}

/** As colunas da origem, para as listas e as fichas dizerem de quem é a adaptação, na mesma consulta (`x` é o item). */
export const COLUNAS_DA_ADAPTACAO = (tabela: Herdavel) => ({
  colunas: `x.adapta_id as "origemId", (select o.nome from ${tabela} o where o.id = x.adapta_id) as "origemNome", (select uo.sigla from ${tabela} o join unidade uo on uo.id = o.unidade_id where o.id = x.adapta_id) as "origemDe", to_char(x.adaptacao_desde, 'YYYY-MM') as "adaptacaoDesde", to_char(x.adaptacao_ate, 'YYYY-MM') as "adaptacaoAte", exists (select 1 from aviso_de_mudanca av where av.adaptacao_id = x.id and av.lido_em is null) as "mudouEmCima", (select to_char(g.desde, 'YYYY-MM') from adaptacao_guardada g where g.adaptacao_id = x.id and g.ate is null) as "guardadaDesde"`,
});

export type LinhaDaAdaptacao = { origemId: string | null; origemNome: string | null; origemDe: string | null; adaptacaoDesde: string | null; adaptacaoAte: string | null; mudouEmCima: boolean; guardadaDesde: string | null };

/**
 * Os campos `adaptacao`, `guardadoPor` e `mudouEmCima` das linhas e das fichas: só presentes quando há o que dizer. A adaptação guardada por uma mudança forçada (6.98.7) já em vigor no mês da lista
 * (`mes`; o padrão é o de hoje) sai também com `guardadoPor`, quando a cópia não vale nele (`vale`, o `apto` da lista): o mês já lançado com ela continua com ela.
 */
export function marcasDaAdaptacao(l: LinhaDaAdaptacao, guardadoPor?: string | null, doMes?: { mes?: string; vale?: boolean }): { adaptacao?: Adaptacao; guardadoPor?: string; mudouEmCima?: true } {
  const guardada = guardadoPor ?? (l.guardadaDesde && l.guardadaDesde <= (doMes?.mes ?? hojeRecife().slice(0, 7)) && doMes?.vale === false ? l.origemDe : null);
  return {
    ...(l.origemId ? { adaptacao: { origemId: l.origemId, origemNome: l.origemNome!, de: l.origemDe!, desde: l.adaptacaoDesde!, ate: l.adaptacaoAte } } : {}),
    ...(guardada ? { guardadoPor: guardada } : {}),
    ...(l.mudouEmCima ? { mudouEmCima: true as const } : {}),
  };
}
