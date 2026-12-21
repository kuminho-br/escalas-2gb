// A contagem do mês no Escolher militar das vagas de PJES e de Diária (6.282, item 240): quantos serviços do tipo da vaga cada candidato já tirou no mês, em qualquer escala e unidade, a mesma conta das colunas
// "PJES" e "Diárias" da Grade (que soma tudo o que o militar tem no mês: `extrasDoMes` de `grade/grade.ts`). Uma consulta só para todos os candidatos do pedido.
import type { ExtrasDoMes, TipoExtra } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export type { TipoExtra };

/** Os tipos extras da faixa (6.286), sem repetir: PJES e/ou Diária, os que algum turno dela tem; o ordinário não conta. */
export function tiposExtrasDaFaixa(turnos: { tipo: string }[]): TipoExtra[] {
  return (['pjes', 'diaria'] as const).filter((t) => turnos.some((x) => x.tipo === t));
}

/** O tipo extra da faixa quando ela é toda de um tipo só: PJES se todos os turnos são PJES, Diária se todos são Diária; nas outras (o ordinário e a mista), nulo. É a condição de "quem tirou menos vem primeiro". */
export function tipoExtraDaFaixa(turnos: { tipo: string }[]): TipoExtra | null {
  if (!turnos.length) return null;
  if (turnos.every((t) => t.tipo === 'pjes')) return 'pjes';
  if (turnos.every((t) => t.tipo === 'diaria')) return 'diaria';
  return null;
}

/**
 * Quantos serviços de cada tipo extra cada militar tem no mês (`aaaa-mm`): todas as alocações do mês dele, de qualquer escala, unidade ou estado, como a Grade, numa consulta só agrupada por militar e tipo.
 * Cada militar vem com os `tipos` pedidos (0 quando não tirou nenhum); sem tipo, não consulta.
 */
export async function extrasDoMesDe(c: Consulta, militarIds: string[], mes: string, tipos: TipoExtra[]): Promise<Map<string, ExtrasDoMes>> {
  const mapa = new Map<string, ExtrasDoMes>(militarIds.map((id) => [id, Object.fromEntries(tipos.map((t) => [t, 0]))]));
  if (!militarIds.length || !tipos.length) return mapa;
  const { rows } = await c.query<{ militar_id: string; tipo: TipoExtra; n: number }>(
    `select a.militar_id, s.tipo, count(*)::int as n
       from alocacao a join servico s on s.id = a.servico_id
      where a.militar_id = any($1::uuid[]) and a.data >= $2::date and a.data < ($2::date + interval '1 month') and s.tipo = any($3::text[])
      group by a.militar_id, s.tipo`,
    [militarIds, `${mes}-01`, tipos],
  );
  for (const r of rows) {
    const extras = mapa.get(r.militar_id);
    if (extras) extras[r.tipo] = r.n;
  }
  return mapa;
}
