// A Visão do mês do voluntariado (6.319): quantos voluntários estão livres em cada dia e faixa, e quem são os de uma faixa. Só leitura.
// A contagem é feita no banco: a API recebe os números, nunca as marcações, as alocações nem os afastamentos (a lista do CBMPE tem milhares de militares).
import { mesParaData, somarMeses, type FaixaDeDisponibilidade, type LivreNaFaixa, type VisaoDoVoluntariado } from 'contratos';
import { diasDoMes, faixasDaVisao, type Faixa } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { somarDias } from '../datas.ts';
import { blocosDaSecao, horaDe, militaresDaArvoreNoMes } from './leitura.ts';

/**
 * Quem está livre em cada faixa de cada dia do período. Parâmetros: $1 e $2, o início e o fim de cada faixa (minutos do dia, na ordem das colunas); $3 e $4, os militares e se cada um é externo;
 * $5 e $6, o primeiro e o último dia; $7, a unidade lida (o vínculo do externo vale para ela e as de baixo).
 *
 * "Livre" é ter marcado a faixa inteira no dia e não estar escalado nem afastado nela:
 * - as marcações do dia unidas (as que se encostam e as que se sobrepõem) precisam conter a faixa; quem marcou só parte dela não conta;
 * - o externo só conta nos dias do vínculo aberto;
 * - afastado é ter afastamento no dia;
 * - escalado é ter qualquer alocação que pegue alguma parte da faixa, da prévia em diante ou em rascunho (a RN-146 vale só para o calendário do militar). O turno que vira a meia-noite termina no dia seguinte.
 */
const LIVRES = `
  with faixa as (select (n - 1)::int as ordem, inicio, fim from unnest($1::int[], $2::int[]) with ordinality as f(inicio, fim, n)),
  gente as (select id as militar_id, externo from unnest($3::uuid[], $4::boolean[]) as g(id, externo)),
  cobertos as (
    select v.militar_id, v.data, f.ordem, f.inicio, f.fim
      from disponibilidade v join gente g on g.militar_id = v.militar_id join faixa f on v.inicio_min < f.fim and v.fim_min > f.inicio
     where v.data between $5::date and $6::date
     group by v.militar_id, v.data, f.ordem, f.inicio, f.fim
    having range_agg(int4range(v.inicio_min, v.fim_min)) @> int4range(f.inicio, f.fim)),
  livres as (
    select k.* from cobertos k join gente g on g.militar_id = k.militar_id
     where (not g.externo or exists (
              select 1 from vinculo_externo ve join unidade vu on vu.id = ve.unidade_id
               where ve.militar_id = k.militar_id and vu.caminho <@ (select caminho from unidade where id = $7)
                 and ve.desde <= k.data and (ve.ate is null or ve.ate >= k.data)))
       and not exists (select 1 from afastamento a where a.militar_id = k.militar_id and a.inicio <= k.data and a.fim >= k.data)
       and not exists (
             select 1 from alocacao a join turno t on t.id = a.turno_id
              where a.militar_id = k.militar_id and a.data between k.data - 1 and k.data
                and a.data + t.inicio < k.data + make_interval(mins => k.fim)
                and a.data + t.fim + case when t.fim <= t.inicio then interval '1 day' else interval '0' end > k.data + make_interval(mins => k.inicio)))`;

const minutosDe = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/**
 * A contagem do mês: uma consulta só, com no máximo uma linha por dia e faixa. `ordem` é a posição da faixa em `faixas`; `livresPjes` conta só quem tem o atributo "Voluntário PJES".
 * Dia e faixa sem ninguém livre não vêm.
 */
export async function contagemDoMes(
  c: Consulta,
  unidadeId: string,
  mes: string,
  gente: { lotados: string[]; externos: string[] },
  faixas: Faixa[],
): Promise<{ data: string; ordem: number; livres: number; livresPjes: number }[]> {
  const { rows } = await c.query<{ data: string; ordem: number; livres: number; livres_pjes: number }>(
    `${LIVRES}
     select to_char(k.data, 'YYYY-MM-DD') as data, k.ordem, count(*)::int as livres, count(*) filter (where m.voluntario_pjes)::int as livres_pjes
       from livres k join militar m on m.id = k.militar_id group by k.data, k.ordem`,
    [
      faixas.map((f) => f.inicio), faixas.map((f) => f.fim),
      [...gente.lotados, ...gente.externos], [...gente.lotados.map(() => false), ...gente.externos.map(() => true)],
      mesParaData(mes), somarDias(mesParaData(somarMeses(mes, 1)), -1), unidadeId,
    ],
  );
  return rows.map((r) => ({ data: r.data, ordem: r.ordem, livres: r.livres, livresPjes: r.livres_pjes }));
}

/**
 * A visão do mês para a unidade: as colunas são os blocos do dia de cada seção da lista (as mesmas pessoas do Voluntariado: a unidade e as de baixo, e os trazidos de fora nos dias do vínculo), e
 * cada dia do mês traz quantos estão livres em cada coluna. Sem ninguém na lista, vem vazia e a contagem não é consultada.
 */
export async function visaoDoMes(c: Consulta, unidadeId: string, mes: string): Promise<VisaoDoVoluntariado> {
  const gente = await militaresDaArvoreNoMes(c, unidadeId, mes);
  if (!gente.length) return { mes, faixas: [], dias: [] };
  // os externos não trazem seção; se só há externos, as colunas são as da própria unidade lida
  const secoes = [...new Set(gente.filter((m) => !m.externo).map((m) => m.secao.unidadeId))];
  const blocos: Faixa[][] = [];
  for (const secao of secoes.length ? secoes : [unidadeId]) blocos.push(await blocosDaSecao(c, secao, mes));
  const faixas = faixasDaVisao(blocos);
  const linhas = await contagemDoMes(
    c, unidadeId, mes, { lotados: gente.filter((m) => !m.externo).map((m) => m.militarId), externos: gente.filter((m) => m.externo).map((m) => m.militarId) }, faixas,
  );
  const dias = diasDoMes(mes).map((data) => ({ data, livres: faixas.map(() => 0), livresPjes: faixas.map(() => 0) }));
  const porData = new Map(dias.map((d) => [d.data, d]));
  for (const r of linhas) {
    const d = porData.get(r.data);
    if (!d) continue;
    d.livres[r.ordem] = r.livres;
    d.livresPjes[r.ordem] = r.livresPjes;
  }
  return { mes, faixas: faixas.map((f) => ({ inicio: horaDe(f.inicio), fim: horaDe(f.fim) })), dias };
}

/**
 * Os livres de uma faixa de um dia, na ordem da lista do Voluntariado (por nome de guerra). A faixa não precisa ser uma das colunas da visão. `secao` é a sigla da lotação no mês
 * (a do externo é a de origem, como na lista).
 */
export async function livresNaFaixa(c: Consulta, unidadeId: string, faixa: FaixaDeDisponibilidade): Promise<LivreNaFaixa[]> {
  const gente = await militaresDaArvoreNoMes(c, unidadeId, faixa.data.slice(0, 7));
  if (!gente.length) return [];
  const { rows } = await c.query<{ militar_id: string }>(
    `${LIVRES} select k.militar_id from livres k`,
    [
      [minutosDe(faixa.inicio)], [minutosDe(faixa.fim)],
      gente.map((m) => m.militarId), gente.map((m) => Boolean(m.externo)),
      faixa.data, faixa.data, unidadeId,
    ],
  );
  const livres = new Set(rows.map((r) => r.militar_id));
  return gente
    .filter((m) => livres.has(m.militarId))
    .map((m) => ({ militarId: m.militarId, posto: m.posto, nomeGuerra: m.nomeGuerra, secao: m.secao.sigla, voluntarioPjes: m.voluntarioPjes }));
}
