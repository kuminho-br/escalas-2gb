// O período aberto do rastreio de um militar: o quadro e a situação valem por período, como a lotação. Mudar um deles fecha o período e abre outro.
import type { Consulta } from '../banco/banco.ts';

export type PeriodoAberto = { id: string; desde: string; unidade_id: string; equipe_id: string | null; jornada: 'pronto' | 'adm'; quadro_id: string | null; situacao_id: string };

/** O período aberto (sem fim) do militar, com a linha travada para a transação; undefined se ele não tem. */
export async function periodoAberto(tx: Consulta, militarId: string): Promise<PeriodoAberto | undefined> {
  return (
    await tx.query<PeriodoAberto>(
      `select id, to_char(desde, 'YYYY-MM-DD') as desde, unidade_id, equipe_id, jornada, quadro_id, situacao_id
         from rastreio where militar_id = $1 and ate is null for update`,
      [militarId],
    )
  ).rows[0];
}

/** Os períodos abertos de vários militares de uma vez (militar -> período), com as linhas travadas para a transação: a gravação em lote não lê um por um. */
export async function periodosAbertos(tx: Consulta, militarIds: string[]): Promise<Map<string, PeriodoAberto>> {
  if (militarIds.length === 0) return new Map();
  const { rows } = await tx.query<PeriodoAberto & { militar_id: string }>(
    `select militar_id, id, to_char(desde, 'YYYY-MM-DD') as desde, unidade_id, equipe_id, jornada, quadro_id, situacao_id
       from rastreio where militar_id = any($1::uuid[]) and ate is null for update`,
    [militarIds],
  );
  return new Map(rows.map((r) => [r.militar_id, r]));
}

/**
 * Muda o quadro, a situação, a equipe e/ou a jornada do período aberto a partir de `hoje`: se o período começou hoje (ou depois), ele é ajustado no
 * lugar; senão, termina na véspera e outro, igual a ele, abre hoje com as mudanças (várias de uma vez viram um período só). Devolve se mudou alguma coisa.
 * `jaLido`: o período aberto que quem chama já leu (em lote, por `periodosAbertos`); sem ele, a função lê.
 */
export async function mudarPeriodoAberto(
  tx: Consulta,
  militarId: string,
  hoje: string,
  mudanca: { quadroId?: string | null; situacaoId?: string; equipeId?: string | null; jornada?: 'pronto' | 'adm' },
  jaLido?: PeriodoAberto,
): Promise<boolean> {
  const aberto = jaLido ?? (await periodoAberto(tx, militarId));
  if (!aberto) return false;
  const quadroId = mudanca.quadroId === undefined ? aberto.quadro_id : mudanca.quadroId;
  const situacaoId = mudanca.situacaoId ?? aberto.situacao_id;
  const equipeId = mudanca.equipeId === undefined ? aberto.equipe_id : mudanca.equipeId;
  const jornada = mudanca.jornada ?? aberto.jornada;
  if (quadroId === aberto.quadro_id && situacaoId === aberto.situacao_id && equipeId === aberto.equipe_id && jornada === aberto.jornada) return false;
  if (aberto.desde >= hoje) {
    await tx.query('update rastreio set quadro_id = $2, situacao_id = $3, equipe_id = $4, jornada = $5 where id = $1', [aberto.id, quadroId, situacaoId, equipeId, jornada]);
    return true;
  }
  await tx.query("update rastreio set ate = $2::date - interval '1 day' where id = $1", [aberto.id, hoje]);
  await tx.query('insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde, quadro_id, situacao_id) values ($1, $2, $3, $4, $5, $6, $7)', [
    militarId, aberto.unidade_id, equipeId, jornada, hoje, quadroId, situacaoId,
  ]);
  return true;
}
