// O voluntariado do mês de cada candidato do Escolher militar (6.320, item 272): as horas marcadas, as que caem em dia vermelho e as escaladas em PJES e Diárias, em minutos, numa consulta só para todos.
// A API conta; o índice (marcado ÷ escalado) é do motor (`indiceDoVoluntariado`) e a tela só o mostra.
import type { VoluntariadoDoCandidato } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

/**
 * Os minutos do mês (`aaaa-mm`) de cada militar:
 * - `marcado`: as marcações do mês que ficaram (`disponibilidade`) e as que um serviço apagou (o registro da RN-146, `antes`, em "HH:MM" com "24:00" no fim do dia). As faixas de cada dia são unidas,
 *   e a hora que está nas duas (marcada de novo depois que o serviço saiu) conta uma vez;
 * - `emDiasVermelhos`: o que dele cai em sábado, domingo ou feriado da unidade da vaga e das de cima (o feriado de uma unidade irmã não vale). A marcação é guardada por dia: a que passa da meia-noite já vem em duas;
 * - `escalado`: a duração inteira do turno de cada alocação do mês em PJES e Diária (a mesma conta da barra: pela data da alocação, em qualquer escala e unidade).
 * Cada id pedido vem no mapa, com zeros quando não há nada (o banco devolve só quem tem alguma coisa, e o mapa já nasce com zeros); lista vazia não consulta.
 */
export async function voluntariadoDoMesDe(c: Consulta, militarIds: string[], mes: string, unidadeId: string): Promise<Map<string, VoluntariadoDoCandidato>> {
  const mapa = new Map<string, VoluntariadoDoCandidato>(militarIds.map((id) => [id, { marcado: 0, emDiasVermelhos: 0, escalado: 0 }]));
  if (!militarIds.length) return mapa;
  const { rows } = await c.query<{ militar_id: string; marcado: number; vermelho: number; escalado: number }>(
    `with marcas as (
       select militar_id, data, inicio_min as ini, fim_min as fim from disponibilidade
        where militar_id = any($1::uuid[]) and data >= $2::date and data < ($2::date + interval '1 month')
       union all
       -- o que um serviço apagou (RN-146): o registro guarda os pedaços em \`antes\`, [{ data, inicio: 'HH:MM', fim: 'HH:MM' }], com "24:00" no fim do dia
       select r.militar_id, (x->>'data')::date,
              split_part(x->>'inicio', ':', 1)::int * 60 + split_part(x->>'inicio', ':', 2)::int,
              split_part(x->>'fim', ':', 1)::int * 60 + split_part(x->>'fim', ':', 2)::int
         from registro_de_alteracao r
        cross join lateral jsonb_array_elements(case when jsonb_typeof(r.antes) = 'array' then r.antes else '[]'::jsonb end) x
        where r.tipo = 'voluntariado_apagado' and r.militar_id = any($1::uuid[]) and r.data >= $2::date and r.data < ($2::date + interval '1 month')
     ),
     -- as faixas de cada dia unidas: a hora que ficou e que também foi apagada (ou marcada de novo) conta uma vez
     por_dia as (select militar_id, data, range_agg(int4range(ini, fim)) as faixas from marcas where fim > ini group by militar_id, data),
     minutos as (select p.militar_id, p.data, sum(upper(f) - lower(f))::int as min from por_dia p cross join lateral unnest(p.faixas) f group by p.militar_id, p.data),
     feriados as (
       select f.data from feriado f join unidade un on un.id = f.unidade_id join unidade alvo on alvo.id = $3
        where un.caminho @> alvo.caminho and f.data >= $2::date and f.data < ($2::date + interval '1 month')
     ),
     marcado as (
       select militar_id, sum(min)::int as marcado,
              coalesce(sum(min) filter (where extract(isodow from data) in (6, 7) or data in (select data from feriados)), 0)::int as vermelho
         from minutos group by militar_id
     ),
     escalado as (
       select a.militar_id, sum(extract(epoch from (t.fim - t.inicio + case when t.fim <= t.inicio then interval '24 hours' else interval '0' end)) / 60)::int as escalado
         from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
        where a.militar_id = any($1::uuid[]) and a.data >= $2::date and a.data < ($2::date + interval '1 month') and s.tipo in ('pjes', 'diaria')
        group by a.militar_id
     )
     -- só quem tem alguma coisa (marcação ou serviço): quem não tem nada não vem, e o mapa já nasce com zeros
     select coalesce(m.militar_id, e.militar_id) as militar_id, coalesce(m.marcado, 0) as marcado, coalesce(m.vermelho, 0) as vermelho, coalesce(e.escalado, 0) as escalado
       from marcado m full join escalado e on e.militar_id = m.militar_id`,
    [militarIds, `${mes}-01`, unidadeId],
  );
  for (const r of rows) mapa.set(r.militar_id, { marcado: r.marcado, emDiasVermelhos: r.vermelho, escalado: r.escalado });
  return mapa;
}
