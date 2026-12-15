// A marca do dia das Ocorrências (6.216): a tela relê o serviço, a Tabela, o Espelho e os Incêndios a cada 10 s e devolve a marca que recebeu. Se a marca de agora é a mesma, nada mudou e a API
// responde só isso, sem ler as ocorrências, o painel nem a pessoa. A marca sai de UMA consulta de UMA linha, com o que muda a tela:
//  - as ocorrências candidatas do dia (as mesmas de `servicoDoDia`), com a linha inteira, os andamentos, os empenhos e a lista de cada empenho;
//  - os empenhos abertos de qualquer dia (o painel das guarnições os mostra) com o estado da ocorrência deles;
//  - as baixas abertas (e as dos dois últimos dias);
//  - o despacho: quem assumiu no dia de serviço e os habilitados (incluído e tirado);
//  - a escala que o painel e o acesso leem (`NA_ESCALA_AGORA`): as alocações de hoje e de ontem (o turno que passa da meia-noite), as funções acumuladas delas e os afastamentos que cobrem hoje, só as colunas
//    que eles usam (marcar a presença, por exemplo, não muda a marca). As funções e os turnos (cadastros) e a hora do turno entram pelo bloco de 5 minutos;
//  - o dia, o bloco de 5 minutos do relógio de Recife (o que muda com a hora, como quem está escalado agora, aparece em até 5 minutos) e a pessoa.
// Os resumos são md5 do texto das linhas, e não só `atualizado_em`: instâncias da hospedagem têm relógios um pouco diferentes, e duas gravações na mesma hora não podem passar despercebidas.
import { createHash } from 'node:crypto';
import { diaDeServico } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { agoraRecife } from '../datas.ts';

const COM_GUARNICAO_FORA = 'exists (select 1 from ocorrencia_empenho e where e.ocorrencia_id = o.id and e.chegou_no_zero is null and e.desviada_para is null)';
const BLOCO_EM_MINUTOS = 5;
const DOIS_DIAS = 2 * 86_400_000;

/**
 * As ocorrências que o dia mostra (sobre `o`; `$1` é o dia). No dia que está correndo continuam na tela as abertas de antes e toda ocorrência com guarnição ainda fora (sem "chegou no zero" nem
 * desvio), para alguém poder marcar. O serviço e a marca usam este mesmo critério.
 */
export function candidatasDoDia(dia: string, agora: Date): string {
  return dia === diaDeServico(agora) ? `o.dia_de_servico = $1::date or o.estado <> 'finalizada' or ${COM_GUARNICAO_FORA}` : 'o.dia_de_servico = $1::date';
}

/** O bloco de 5 minutos de Recife (o dia e o número do bloco no dia). */
export function blocoDeRecife(agora: Date): string {
  const { dia, minutos } = agoraRecife(agora);
  return `${dia}#${Math.floor(minutos / BLOCO_EM_MINUTOS)}`;
}

/** A marca de agora para o dia e a pessoa. Uma consulta, uma linha. */
export async function marcaDoDia(c: Consulta, dia: string, agora: Date, usuarioId: string): Promise<string> {
  const { rows } = await c.query<Record<'ocorrencias' | 'empenhos_abertos' | 'baixas' | 'assumidos' | 'habilitados' | 'escala', string>>(
    `select
       (select md5(coalesce(string_agg(x.h, ',' order by x.id), '')) from (
          select o.id,
                 md5(o::text) || '/' || (select count(*) from ocorrencia_andamento a where a.ocorrencia_id = o.id)::text
                 || '/' || coalesce((select md5(string_agg(e::text, ',' order by e.id)) from ocorrencia_empenho e where e.ocorrencia_id = o.id), '')
                 || '/' || coalesce((select md5(string_agg(m::text, ',' order by m.id)) from ocorrencia_empenho_militar m join ocorrencia_empenho e on e.id = m.empenho_id where e.ocorrencia_id = o.id), '') as h
            from ocorrencia o where ${candidatasDoDia(dia, agora)}
       ) x) as ocorrencias,
       (select md5(coalesce(string_agg(e::text || '/' || o.estado || '/' || coalesce(o.motivo_id::text, ''), ',' order by e.id), ''))
          from ocorrencia_empenho e join ocorrencia o on o.id = e.ocorrencia_id where e.chegou_no_zero is null and e.desviada_para is null) as empenhos_abertos,
       (select md5(coalesce(string_agg(b::text, ',' order by b.id), '')) from guarnicao_baixa b where b.voltou_em is null or b.desde >= $2::timestamptz) as baixas,
       (select md5(coalesce(string_agg(d::text, ',' order by d.id), '')) from despacho_assumido d where d.dia_de_servico = $3::date) as assumidos,
       (select md5(coalesce(string_agg(h::text, ',' order by h.id), '')) from despachante_habilitado h) as habilitados,
       (select md5(coalesce(string_agg(l.t, ',' order by l.t), '')) from (
          select 'a' || (a.id, a.militar_id, a.unidade_id, a.turno_id, a.data, a.guarnicao_id, a.funcao_id)::text as t from alocacao a where a.data between $4::date - 1 and $4::date
          union all
          select 'x' || (x.id, x.alocacao_id, x.guarnicao_id, x.funcao_id)::text from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.data between $4::date - 1 and $4::date
          union all
          select 'f' || (f.id, f.militar_id, f.inicio, f.fim)::text from afastamento f where f.inicio <= $4::date and f.fim >= $4::date
       ) l) as escala`,
    [dia, new Date(agora.getTime() - DOIS_DIAS).toISOString(), diaDeServico(agora), agoraRecife(agora).dia],
  );
  const r = rows[0]!;
  return createHash('sha1').update(JSON.stringify([usuarioId, dia, diaDeServico(agora), blocoDeRecife(agora), r.ocorrencias, r.empenhos_abertos, r.baixas, r.assumidos, r.habilitados, r.escala])).digest('base64url');
}
