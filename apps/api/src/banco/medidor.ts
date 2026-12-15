// O medidor de tráfego (6.214): mede o que cada consulta lê do banco e soma ao pedido em curso. O contexto do pedido (`AsyncLocalStorage`) mantém as contas de pedidos simultâneos separadas.
// Fora de um pedido (testes, scripts, migrações) não há contexto e nada é medido. A medição nunca deve derrubar a consulta.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Consulta } from './banco.ts';

export interface Medida {
  consultas: number;
  linhas: number;
  bytesLidos: number;
}

const contexto = new AsyncLocalStorage<Medida>();

/** O tamanho aproximado de um campo: texto em UTF-8, `bytea` pelos bytes, número, data e booleano por um tamanho fixo, json pelo texto. */
function tamanhoDoCampo(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'string') return Buffer.byteLength(v);
  if (typeof v === 'number' || typeof v === 'bigint') return 8;
  if (typeof v === 'boolean') return 1;
  if (v instanceof Date) return 8;
  if (v instanceof Uint8Array) return v.byteLength;
  try {
    return Buffer.byteLength(JSON.stringify(v) ?? '');
  } catch {
    return 0;
  }
}

/** A soma do tamanho dos campos de todas as linhas do resultado. */
export function tamanhoDoResultado(linhas: Record<string, unknown>[]): number {
  let total = 0;
  for (const linha of linhas) for (const v of Object.values(linha)) total += tamanhoDoCampo(v);
  return total;
}

/** Soma ao pedido em curso; sem pedido em curso, não faz nada. */
export function somarAoPedido(linhas: number, bytes: number): void {
  const m = contexto.getStore();
  if (!m) return;
  m.consultas += 1;
  m.linhas += linhas;
  m.bytesLidos += bytes;
}

/** Roda a tarefa num pedido novo, com as contas zeradas, e devolve o resultado e a medida. */
export async function noPedido<T>(fn: () => Promise<T>): Promise<{ resultado: T; medida: Medida }> {
  const medida: Medida = { consultas: 0, linhas: 0, bytesLidos: 0 };
  const resultado = await contexto.run(medida, fn);
  return { resultado, medida };
}

/** Roda a tarefa fora de qualquer pedido: a gravação do próprio medidor não entra na conta. */
export function foraDoPedido<T>(fn: () => T): T {
  return contexto.exit(fn);
}

/** A consulta com a medição: o que ela devolve é somado ao pedido em curso. O erro da consulta segue para quem chamou; o da medição é engolido. */
export function medirConsulta(c: Consulta): Consulta {
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await c.query<T>(sql, params);
      try {
        somarAoPedido(r.rows.length, tamanhoDoResultado(r.rows as Record<string, unknown>[]));
      } catch {
        // medir nunca derruba a consulta
      }
      return r;
    },
    exec: (sql) => c.exec(sql),
  };
}
