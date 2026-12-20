// A contagem do mês no Escolher militar das vagas de PJES e de Diária (6.282, item 240): quantos serviços do tipo da vaga cada candidato já tirou no mês, em qualquer escala e unidade, a mesma conta das colunas
// "PJES" e "Diárias" da Grade (que soma tudo o que o militar tem no mês: `extrasDoMes` de `grade/grade.ts`). Uma consulta só para todos os candidatos do pedido.
import type { Consulta } from '../banco/banco.ts';

export type TipoExtra = 'pjes' | 'diaria';

/** O tipo extra da vaga: PJES se todos os turnos da faixa são PJES, Diária se todos são Diária; nas outras faixas (o ordinário e a mista), nulo e nada muda. */
export function tipoExtraDaFaixa(turnos: { tipo: string }[]): TipoExtra | null {
  if (!turnos.length) return null;
  if (turnos.every((t) => t.tipo === 'pjes')) return 'pjes';
  if (turnos.every((t) => t.tipo === 'diaria')) return 'diaria';
  return null;
}

/** Quantos serviços do `tipo` cada militar tem no mês (`aaaa-mm`): todas as alocações do mês dele, de qualquer escala, unidade ou estado, como a Grade; quem não tem nenhum fica fora do mapa. */
export async function extrasDoMesDe(c: Consulta, militarIds: string[], mes: string, tipo: TipoExtra): Promise<Map<string, number>> {
  if (!militarIds.length) return new Map();
  const { rows } = await c.query<{ militar_id: string; n: number }>(
    `select a.militar_id, count(*)::int as n
       from alocacao a join servico s on s.id = a.servico_id
      where a.militar_id = any($1::uuid[]) and a.data >= $2::date and a.data < ($2::date + interval '1 month') and s.tipo = $3
      group by a.militar_id`,
    [militarIds, `${mes}-01`, tipo],
  );
  return new Map(rows.map((r) => [r.militar_id, r.n]));
}
