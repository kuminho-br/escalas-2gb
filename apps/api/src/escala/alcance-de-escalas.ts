// O alcance da competência Escalas (6.95): de que efetivo as escalas de uma unidade tiram gente além do dela. Vale a competência do assunto `escalas` da própria unidade ou de uma de baixo (o poder
// sobe na hierarquia e não desce, 6.104, e só até o teto, 6.121); o alcance é a unidade fixa da competência e, se ela inclui as de baixo, as que estão abaixo dela (a mesma leitura de `podeNoAssunto`). Só o cadastro decide:
// nada de sigla, nome ou tipo de unidade aqui, a não ser no artigo do nome do grupo.
import { artigoDaSigla } from 'contratos';
import { poderDaCompetenciaChega } from '../acesso.ts';
import { porSigla } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';

/** `desde` e `ate`: o período das competências deste alcance. */
export type AlcanceDeEscalas = { unidadeId: string; sigla: string; incluiAbaixo: boolean; desde: string; ate: string | null };

/** As competências Escalas que valem para a unidade e se sobrepõem a `[de, ate]`, uma a uma (duas podem ter o mesmo alcance), pela sigla do alcance. Quem conta dia a dia usa esta lista. */
export async function competenciasDeEscalas(c: Consulta, unidadeId: string, de: string, ate: string): Promise<AlcanceDeEscalas[]> {
  const { rows } = await c.query<{ unidade_id: string; sigla: string; inclui_abaixo: boolean; desde: string; ate: string | null }>(
    `select a.id as unidade_id, a.sigla, k.inclui_abaixo, to_char(k.desde, 'YYYY-MM-DD') as desde, to_char(k.ate, 'YYYY-MM-DD') as ate
       from competencia k join unidade uk on uk.id = k.unidade_id join unidade u on u.id = $1 join unidade a on a.id = k.alcance_unidade_id
      where k.assunto = 'escalas' and ${poderDaCompetenciaChega('u', 'uk', 'a')} and k.desde <= $3::date and (k.ate is null or k.ate >= $2::date)`,
    [unidadeId, de, ate],
  );
  return rows
    .map((r) => ({ unidadeId: r.unidade_id, sigla: r.sigla, incluiAbaixo: r.inclui_abaixo, desde: r.desde, ate: r.ate }))
    .sort((x, y) => porSigla(x.sigla, y.sigla) || x.unidadeId.localeCompare(y.unidadeId) || x.desde.localeCompare(y.desde));
}

/** Os alcances da unidade no período, sem repetir a unidade alcançada (as de baixo somam e o período cobre os dois), pela sigla. */
export async function alcancesDeEscalas(c: Consulta, unidadeId: string, de: string, ate: string): Promise<AlcanceDeEscalas[]> {
  const porUnidade = new Map<string, AlcanceDeEscalas>();
  for (const k of await competenciasDeEscalas(c, unidadeId, de, ate)) {
    const ja = porUnidade.get(k.unidadeId);
    porUnidade.set(k.unidadeId, !ja ? k : { ...ja, incluiAbaixo: ja.incluiAbaixo || k.incluiAbaixo, desde: ja.desde < k.desde ? ja.desde : k.desde, ate: ja.ate === null || k.ate === null ? null : ja.ate > k.ate ? ja.ate : k.ate });
  }
  return [...porUnidade.values()];
}

const alcances = (pIds: number, pAbaixo: number) => `unnest($${pIds}::uuid[], $${pAbaixo}::boolean[]) with ordinality as na_a(unidade, abaixo, n) join unidade na_n on na_n.id = na_a.unidade`;
const dentro = (abaixo: string) => `case when ${abaixo} then na_n.caminho @> na_t.caminho else na_n.id = na_t.id end`;

/**
 * O trecho SQL que diz se a unidade de `colunaUnidade` está em algum alcance. Os parâmetros: `$pIds` são as unidades alcançadas (uuid[]) e `$pAbaixo` as marcas "inclui as de baixo" (boolean[]).
 * O conjunto de unidades é calculado uma vez para a consulta, e não a cada linha (o rastreio da corporação tem milhares).
 */
export const noAlcance = (colunaUnidade: string, pIds: number, pAbaixo: number) => `${colunaUnidade} in (select na_t.id from ${alcances(pIds, pAbaixo)} join unidade na_t on ${dentro('na_a.abaixo')})`;

/** O trecho SQL com os índices (a partir de 0, na ordem dos parâmetros) dos alcances que cobrem a unidade de `colunaUnidade`. */
export const alcancesQueCobrem = (colunaUnidade: string, pIds: number, pAbaixo: number) =>
  `array(select na_a.n::int - 1 from ${alcances(pIds, pAbaixo)} join unidade na_t on na_t.id = ${colunaUnidade} where ${dentro('na_a.abaixo')} order by na_a.n)`;

/**
 * O trecho SQL que diz se a unidade de `colunaUnidade` está no alcance de uma competência Escalas que vale para a unidade `$pUnidade` no dia `$pDia`. Sem consulta à parte: o painel do dia conta as
 * consultas da elegibilidade.
 */
export const noAlcanceNoDia = (colunaUnidade: string, pUnidade: number, pDia: number) => noAlcanceNoPeriodo(colunaUnidade, pUnidade, pDia, pDia);

/**
 * O mesmo, para uma competência que se sobrepõe a `[$pDe, $pAte]`. Como lista (`= any(array(...))`), e não `in (select ...)`: o conjunto é calculado antes e filtra a lotação já na leitura dela, e não
 * depois de juntar o rastreio inteiro com o militar (6.103: é o que sobra, por dia, no mapa do lote).
 */
export const noAlcanceNoPeriodo = (colunaUnidade: string, pUnidade: number, pDe: number, pAte: number) =>
  `${colunaUnidade} = any(array(select na_t.id from competencia na_k join unidade na_uk on na_uk.id = na_k.unidade_id join unidade na_u on na_u.id = $${pUnidade}::uuid
             join unidade na_n on na_n.id = na_k.alcance_unidade_id join unidade na_t on ${dentro('na_k.inclui_abaixo')}
            where na_k.assunto = 'escalas' and ${poderDaCompetenciaChega('na_u', 'na_uk', 'na_n')} and na_k.desde <= $${pAte}::date and (na_k.ate is null or na_k.ate >= $${pDe}::date)))`;

/** O nome do grupo da Grade: "Efetivo do 2º GB", "Efetivo da DA". */
export const nomeDoGrupoDoAlcance = (sigla: string) => `Efetivo ${artigoDaSigla(sigla)} ${sigla}`;
