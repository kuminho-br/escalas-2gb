import { describe, expect, it } from 'vitest';
import { medirConsulta, noPedido, somarAoPedido, tamanhoDoResultado } from '../src/banco/medidor.ts';
import type { Consulta } from '../src/banco/banco.ts';

// 6.214: o medidor de tráfego do banco. Dados fictícios; nenhum banco real.
const falsa = (linhas: Record<string, unknown>[]): Consulta => ({
  query: async () => ({ rows: linhas as never[] }),
  exec: async () => {},
});

describe('tamanhoDoResultado', () => {
  it('conta o texto em UTF-8, o bytea pelos bytes, número e data por um tamanho fixo', () => {
    expect(tamanhoDoResultado([{ a: 'abc' }])).toBe(3);
    expect(tamanhoDoResultado([{ a: 'ção' }])).toBe(5);
    expect(tamanhoDoResultado([{ a: Buffer.alloc(1_000_000) }])).toBe(1_000_000);
    expect(tamanhoDoResultado([{ a: 1, b: 2n, c: new Date(), d: true }])).toBe(8 + 8 + 8 + 1);
    expect(tamanhoDoResultado([{ a: null, b: undefined }])).toBe(0);
  });

  it('conta objetos e listas (json) pelo texto que viajaria', () => {
    expect(tamanhoDoResultado([{ a: { x: 1 } }])).toBe(Buffer.byteLength(JSON.stringify({ x: 1 })));
    expect(tamanhoDoResultado([{ a: ['ab', 'c'] }])).toBe(Buffer.byteLength(JSON.stringify(['ab', 'c'])));
  });

  it('soma todas as linhas', () => {
    expect(tamanhoDoResultado([{ a: 'ab' }, { a: 'cde' }])).toBe(5);
  });
});

describe('o pedido em curso', () => {
  it('soma consultas, linhas e bytes das consultas feitas dentro dele', async () => {
    const c = medirConsulta(falsa([{ a: 'abc' }, { a: 'de' }]));
    const { medida } = await noPedido(async () => {
      await c.query('select 1');
      await c.query('select 2');
      await c.query('select 3');
    });
    expect(medida).toEqual({ consultas: 3, linhas: 6, bytesLidos: 15 });
  });

  it('fora de um pedido, a consulta funciona e nada é somado', async () => {
    const c = medirConsulta(falsa([{ a: 'abc' }]));
    expect((await c.query('select 1')).rows).toHaveLength(1);
    somarAoPedido(1, 1); // sem contexto: não faz nada, não quebra
  });

  it('pedidos ao mesmo tempo não misturam as contas', async () => {
    const pequena = medirConsulta(falsa([{ a: 'a' }]));
    const grande = medirConsulta(falsa([{ a: 'a'.repeat(100) }, { a: 'a'.repeat(100) }]));
    const espera = () => new Promise((r) => setTimeout(r, 5));
    const [x, y] = await Promise.all([
      noPedido(async () => {
        await pequena.query('x');
        await espera();
        await pequena.query('x');
      }),
      noPedido(async () => {
        await espera();
        await grande.query('x');
      }),
    ]);
    expect(x.medida).toEqual({ consultas: 2, linhas: 2, bytesLidos: 2 });
    expect(y.medida).toEqual({ consultas: 1, linhas: 2, bytesLidos: 200 });
  });

  it('a consulta que falha não derruba a medição: o erro segue para quem chamou', async () => {
    const quebrada: Consulta = { query: async () => Promise.reject(new Error('falhou')), exec: async () => {} };
    const { medida } = await noPedido(async () => {
      await expect(medirConsulta(quebrada).query('x')).rejects.toThrow('falhou');
    });
    expect(medida.consultas).toBe(0);
  });
});
