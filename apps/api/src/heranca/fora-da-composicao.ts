// 6.304: a conferência das vagas. Uma alocação (ou um acúmulo) está "fora da composição" quando tem guarnição e função, e a versão da guarnição vigente na data dela não tem a função na composição
// (ou a guarnição não tem versão nessa data). `foraDaComposicao` lê o banco como está; o chamador lê antes e depois das fusões, e só a diferença conta.
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';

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
  /** a versão vigente na data está desativada (`ativa = false`): a tela não mostra as vagas dela */
  desativada: boolean;
  acumulo: boolean;
};

export type GrupoForaDaComposicao = { guarnicao: string; unidade: string; funcao: string; militares: number; alocacoes: number; acumulos: number; de: string; ate: string; semVersao: boolean; desativada: boolean };

export async function foraDaComposicao(c: Consulta): Promise<ForaDaComposicao[]> {
  const { rows } = await c.query<{ chave: string; guarnicao_id: string; guarnicao: string; unidade_id: string; funcao: string; data: string; militar: string; sem_versao: boolean; desativada: boolean; acumulo: boolean }>(
    `with ocupacao as (
       select a.id::text as chave, a.guarnicao_id, a.funcao_id, a.data, a.militar_id, false as acumulo
         from alocacao a where a.guarnicao_id is not null and a.funcao_id is not null
       union all
       select a.id::text || ':acumulo:' || x.id::text, x.guarnicao_id, x.funcao_id, a.data, a.militar_id, true
         from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id
     )
     select o.chave, o.guarnicao_id::text, btrim(g.nome) as guarnicao, g.unidade_id::text as unidade_id, btrim(f.nome) as funcao, to_char(o.data, 'YYYY-MM-DD') as data,
            o.militar_id::text as militar, (v.id is null) as sem_versao, coalesce(not v.ativa, false) as desativada, o.acumulo
       from ocupacao o
       join guarnicao g on g.id = o.guarnicao_id
       join funcao f on f.id = o.funcao_id
       left join lateral (select gv.id, gv.ativa from guarnicao_versao gv where gv.guarnicao_id = o.guarnicao_id and gv.vigencia_desde <= o.data order by gv.vigencia_desde desc limit 1) v on true
      where v.id is null or not v.ativa or not exists (select 1 from composicao k where k.guarnicao_versao_id = v.id and k.funcao_id = o.funcao_id)
      order by o.chave`,
  );
  if (!rows.length) return [];
  const rotulo = await rotulosDoBanco(c, hojeRecife(), [...new Set(rows.map((r) => r.unidade_id))]);
  return rows.map((r) => ({
    chave: r.chave, guarnicaoId: r.guarnicao_id, guarnicao: r.guarnicao, unidade: rotulo.get(r.unidade_id) ?? '(unidade sem rótulo)', funcao: r.funcao, data: r.data, militar: r.militar, semVersao: r.sem_versao, desativada: r.desativada, acumulo: r.acumulo,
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
  for (const l of linhas) grupos.set(`${l.guarnicaoId}|${l.funcao}|${l.semVersao}|${l.desativada}`, [...(grupos.get(`${l.guarnicaoId}|${l.funcao}|${l.semVersao}|${l.desativada}`) ?? []), l]);
  return [...grupos.values()]
    .map((g) => {
      const dias = g.map((x) => x.data).sort();
      return {
        guarnicao: g[0]!.guarnicao, unidade: g[0]!.unidade, funcao: g[0]!.funcao, militares: new Set(g.map((x) => x.militar)).size, alocacoes: g.length, acumulos: g.filter((x) => x.acumulo).length,
        de: dias[0]!, ate: dias[dias.length - 1]!, semVersao: g[0]!.semVersao, desativada: g[0]!.desativada,
      };
    })
    .sort((a, b) => a.unidade.localeCompare(b.unidade) || a.guarnicao.localeCompare(b.guarnicao) || a.funcao.localeCompare(b.funcao) || Number(a.semVersao) - Number(b.semVersao) || Number(a.desativada) - Number(b.desativada));
}

/** O que a conferência mostra além das novas: quantas alocações estavam fora e agora ficam dentro (o conserto aparece na prévia), e quantas já estavam fora e continuam (não bloqueiam). */
export function vagasQueMudam(antes: ForaDaComposicao[], depois: ForaDaComposicao[]): { passamParaDentro: number; continuamFora: number } {
  const seguem = new Set(depois.map((x) => x.chave));
  const continuamFora = antes.filter((x) => seguem.has(x.chave)).length;
  return { passamParaDentro: antes.length - continuamFora, continuamFora };
}
