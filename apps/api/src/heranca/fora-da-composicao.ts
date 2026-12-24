// 6.304: a conferência das vagas. Uma alocação (ou um acúmulo) está "fora da composição" quando tem guarnição e função, e a versão da guarnição vigente na data dela não tem a função na composição
// (ou a guarnição não tem versão nessa data). `foraDaComposicao` lê o banco como está; o chamador lê antes e depois das fusões, e só a diferença conta.
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';
import type { Fusao } from './fusoes.ts';

export type ForaDaComposicao = {
  /** o id da alocação, mais `:acumulo:<id>` quando a linha vem do acúmulo */
  chave: string;
  guarnicaoId: string;
  guarnicao: string;
  /** o rótulo da unidade dona da guarnição */
  unidade: string;
  funcao: string;
  /** aaaa-mm-dd */
  data: string;
  militar: string;
  /** a guarnição não tem versão vigente na data */
  semVersao: boolean;
  acumulo: boolean;
};

export type GrupoForaDaComposicao = { guarnicao: string; unidade: string; funcao: string; militares: number; alocacoes: number; acumulos: number; de: string; ate: string; semVersao: boolean };

export async function foraDaComposicao(c: Consulta): Promise<ForaDaComposicao[]> {
  const { rows } = await c.query<{ chave: string; guarnicao_id: string; guarnicao: string; unidade_id: string; funcao: string; data: string; militar: string; sem_versao: boolean; acumulo: boolean }>(
    `with ocupacao as (
       select a.id::text as chave, a.guarnicao_id, a.funcao_id, a.data, a.militar_id, false as acumulo
         from alocacao a where a.guarnicao_id is not null and a.funcao_id is not null
       union all
       select a.id::text || ':acumulo:' || x.id::text, x.guarnicao_id, x.funcao_id, a.data, a.militar_id, true
         from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id
     )
     select o.chave, o.guarnicao_id::text, btrim(g.nome) as guarnicao, g.unidade_id::text as unidade_id, btrim(f.nome) as funcao, to_char(o.data, 'YYYY-MM-DD') as data,
            o.militar_id::text as militar, (v.id is null) as sem_versao, o.acumulo
       from ocupacao o
       join guarnicao g on g.id = o.guarnicao_id
       join funcao f on f.id = o.funcao_id
       left join lateral (select gv.id from guarnicao_versao gv where gv.guarnicao_id = o.guarnicao_id and gv.vigencia_desde <= o.data order by gv.vigencia_desde desc limit 1) v on true
      where v.id is null or not exists (select 1 from composicao k where k.guarnicao_versao_id = v.id and k.funcao_id = o.funcao_id)
      order by o.chave`,
  );
  if (!rows.length) return [];
  const rotulo = await rotulosDoBanco(c, hojeRecife(), [...new Set(rows.map((r) => r.unidade_id))]);
  return rows.map((r) => ({
    chave: r.chave, guarnicaoId: r.guarnicao_id, guarnicao: r.guarnicao, unidade: rotulo.get(r.unidade_id) ?? '(unidade sem rótulo)', funcao: r.funcao, data: r.data, militar: r.militar, semVersao: r.sem_versao, acumulo: r.acumulo,
  }));
}

/** O que passou a estar fora por causa das fusões: está no depois e não estava no antes (pela chave). */
export const novasForaDaComposicao = (antes: ForaDaComposicao[], depois: ForaDaComposicao[]): ForaDaComposicao[] => {
  const jaEstavam = new Set(antes.map((x) => x.chave));
  return depois.filter((x) => !jaEstavam.has(x.chave));
};

/** Agrupa por guarnição, função e `semVersao`, com o primeiro e o último dia. */
export function agruparForaDaComposicao(linhas: ForaDaComposicao[]): GrupoForaDaComposicao[] {
  const grupos = new Map<string, ForaDaComposicao[]>();
  for (const l of linhas) grupos.set(`${l.guarnicaoId}|${l.funcao}|${l.semVersao}`, [...(grupos.get(`${l.guarnicaoId}|${l.funcao}|${l.semVersao}`) ?? []), l]);
  return [...grupos.values()]
    .map((g) => {
      const dias = g.map((x) => x.data).sort();
      return {
        guarnicao: g[0]!.guarnicao, unidade: g[0]!.unidade, funcao: g[0]!.funcao, militares: new Set(g.map((x) => x.militar)).size, alocacoes: g.length, acumulos: g.filter((x) => x.acumulo).length,
        de: dias[0]!, ate: dias[dias.length - 1]!, semVersao: g[0]!.semVersao,
      };
    })
    .sort((a, b) => a.unidade.localeCompare(b.unidade) || a.guarnicao.localeCompare(b.guarnicao) || a.funcao.localeCompare(b.funcao) || Number(a.semVersao) - Number(b.semVersao));
}

export type LinhaDaComposicao = { funcao: string; minimo: number; maximo: number | null; cnh: string | null };
/** A composição que deixa de valer: a da versão atual da guarnição fundida, ao lado da que fica (a da guarnição que sobra). */
export type ComposicaoQueSai = { de: { nome: string; unidade: string }; para: { nome: string; unidade: string }; deixaDeValer: LinhaDaComposicao[]; fica: LinhaDaComposicao[] };

/** A composição da versão atual (a vigente hoje; se a guarnição só tem versões futuras, a mais antiga) de cada guarnição fundida e da que sobra, lida antes de `executarFusoes`, que apaga a da fundida. */
export async function composicoesQueSaem(c: Consulta, fusoes: Fusao[]): Promise<ComposicaoQueSai[]> {
  const hoje = hojeRecife();
  const composicao = async (guarnicaoId: string): Promise<LinhaDaComposicao[]> =>
    (
      await c.query<{ funcao: string; minimo: number; maximo: number | null; cnh: string | null }>(
        `select btrim(f.nome) as funcao, k.minimo, k.maximo, k.cnh_exigida as cnh
           from composicao k join funcao f on f.id = k.funcao_id
          where k.guarnicao_versao_id = (select gv.id from guarnicao_versao gv where gv.guarnicao_id = $1 order by (gv.vigencia_desde <= $2::date) desc, case when gv.vigencia_desde <= $2::date then gv.vigencia_desde end desc, gv.vigencia_desde limit 1)
          order by k.ordem, f.nome, f.id`,
        [guarnicaoId, hoje],
      )
    ).rows;
  const saem: ComposicaoQueSai[] = [];
  for (const f of fusoes.filter((x) => x.cadastro === 'guarnicao')) {
    const deixaDeValer = await composicao(f.de.id);
    const fica = await composicao(f.para.id);
    if (deixaDeValer.length || fica.length) saem.push({ de: { nome: f.de.nome, unidade: f.de.unidade }, para: { nome: f.para.nome, unidade: f.para.unidade }, deixaDeValer, fica });
  }
  return saem;
}
