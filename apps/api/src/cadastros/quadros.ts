import type { Quadro } from 'contratos';
import type { Consulta } from '../banco/banco.ts';

export const MSG_POSTO_FORA_DO_QUADRO = 'Esta patente não existe nesse quadro.';

/**
 * O quadro que vale para o militar com este posto-graduação.
 * - `pedido` com id: precisa conter o posto, senão `{ erro }`;
 * - `pedido` null: o quadro é limpo (a ficha mostra a pendência "Sem quadro");
 * - `pedido` ausente: o quadro atual fica se contém o posto; senão, o do posto, se ele só existe em um quadro; senão, nenhum.
 */
export async function quadroParaOPosto(
  c: Consulta,
  postoGradId: string,
  pedido: string | null | undefined,
  atual: string | null,
): Promise<{ quadroId: string | null } | { erro: string }> {
  if (pedido === null) return { quadroId: null };
  const { rows } = await c.query<{ quadro_id: string }>('select quadro_id from quadro_posto_grad where posto_grad_id = $1', [postoGradId]);
  return escolherQuadro(rows.map((r) => r.quadro_id), pedido, atual);
}

/** Os quadros de cada posto-graduação (posto -> ids dos quadros), lidos de uma vez: quem grava muitos militares escolhe o quadro de cada um sem uma leitura por linha. */
export async function quadrosDosPostos(c: Consulta): Promise<Map<string, string[]>> {
  const { rows } = await c.query<{ posto_grad_id: string; quadro_id: string }>('select posto_grad_id, quadro_id from quadro_posto_grad');
  const mapa = new Map<string, string[]>();
  for (const r of rows) mapa.set(r.posto_grad_id, [...(mapa.get(r.posto_grad_id) ?? []), r.quadro_id]);
  return mapa;
}

/** A regra de `quadroParaOPosto`, sobre os quadros do posto já lidos (`pedido` null é tratado por quem chama). */
export function escolherQuadro(doPosto: string[], pedido: string | undefined | null, atual: string | null): { quadroId: string | null } | { erro: string } {
  if (pedido === null) return { quadroId: null };
  if (pedido !== undefined) return doPosto.includes(pedido) ? { quadroId: pedido } : { erro: MSG_POSTO_FORA_DO_QUADRO };
  if (atual && doPosto.includes(atual)) return { quadroId: atual };
  return { quadroId: doPosto.length === 1 ? doPosto[0]! : null };
}

/** Os quadros, na ordem do cadastro, cada um com os postos-graduações que pertencem a ele; com `id`, só esse (vazio se não existe). */
export async function lerQuadros(c: Consulta, id?: string): Promise<Quadro[]> {
  const { rows } = await c.query<Quadro>(
    `select q.id, q.sigla, q.nome, q.oficial, coalesce(array_agg(qp.posto_grad_id order by p.ordem) filter (where qp.posto_grad_id is not null), '{}') as "postoGradIds"
       from quadro q left join quadro_posto_grad qp on qp.quadro_id = q.id left join posto_grad p on p.id = qp.posto_grad_id
      where ($1::text is null or q.id::text = $1)
      group by q.id order by q.ordem`,
    [id ?? null],
  );
  return rows;
}
