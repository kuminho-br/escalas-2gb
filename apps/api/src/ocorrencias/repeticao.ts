// A gravação que não se repete (6.210.5): a fila sem sinal manda cada gravação com a chave do pedido (`X-Chave-Do-Pedido`, um uuid). A chave é reservada na mesma transação da gravação; um envio repetido
// (a API gravou e a resposta se perdeu) responde 200 `{ repetido: true }`, sem gravar de novo. A recusa desfaz a transação e a reserva junto, então o reenvio roda de novo.
import { CABECALHO_DA_CHAVE } from 'contratos';
import type { MiddlewareHandler } from 'hono';
import type { AmbienteApi } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';

export const MSG_CHAVE_INVALIDA = 'Chave do pedido inválida.';
export const MSG_CHAVE_USADA = 'Chave do pedido já usada.';
export const CHAVE_VALIDA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIAS_GUARDADOS = 7;

/** Outra transação com a mesma chave já gravou: este envio é uma repetição. */
export class JaFeito extends Error {
  constructor() {
    super('Pedido já feito.');
    this.name = 'JaFeito';
  }
}

/** A chave que o pedido traz, se traz. */
export const chaveDoPedido = (cabecalho: string | undefined): string | null => cabecalho?.trim().toLowerCase() || null;

/** A chave já está gravada para esta pessoa? (false: nunca vista; lança `ChaveDeOutro` se é de outra pessoa.) */
export async function feitoAntes(banco: Consulta, chave: string, usuarioId: string): Promise<boolean | 'de-outro'> {
  const l = (await banco.query<{ usuario_id: string }>('select usuario_id from pedido_da_fila where chave = $1', [chave])).rows[0];
  if (!l) return false;
  return l.usuario_id === usuarioId ? true : 'de-outro';
}

/** Reserva a chave dentro da transação da gravação; se outra transação já a gravou, lança `JaFeito`. Apaga as de mais de 7 dias. */
export async function reservarChave(tx: Consulta, chave: string, usuarioId: string, rota: string, agora: Date): Promise<void> {
  await tx.query("delete from pedido_da_fila where feito_em < $1::timestamptz - interval '7 days'", [agora.toISOString()]);
  const r = await tx.query('insert into pedido_da_fila (chave, usuario_id, rota, feito_em) values ($1, $2, $3, $4) on conflict (chave) do nothing returning chave', [chave, usuarioId, rota, agora.toISOString()]);
  if (!r.rows.length) throw new JaFeito();
}

/** O middleware das rotas de escrita: confere a chave (400 se não é uuid), responde a repetição (200) e a chave de outra pessoa (409). Sem o cabeçalho, não faz nada. */
export function repetirSeJaFeito(): MiddlewareHandler<AmbienteApi> {
  return async (c, next) => {
    const chave = chaveDoPedido(c.req.header(CABECALHO_DA_CHAVE));
    if (!chave) return next();
    if (!CHAVE_VALIDA.test(chave)) return c.json({ erro: MSG_CHAVE_INVALIDA }, 400);
    const antes = await feitoAntes(c.get('banco'), chave, c.get('usuarioId'));
    if (antes === 'de-outro') return c.json({ erro: MSG_CHAVE_USADA }, 409);
    if (antes) return c.json({ repetido: true }, 200);
    return next();
  };
}
