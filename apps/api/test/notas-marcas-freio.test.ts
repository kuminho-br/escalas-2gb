import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.263.2: o freio das marcas de nota no servidor. O mesmo pedido (mesmos ids) da mesma conta em menos de 5 s recebe 429: é o que corta o laço das abas abertas antes da 6.263, que ainda têm o cliente antigo.
// Relógio falso: o servidor mede o tempo pelo `agora` que recebe. Cenário fictício (D7), sem dado pessoal.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
const avancar = (ms: number) => { relogio = new Date(relogio.getTime() + ms); };
const A = '00000000-0000-4000-8000-00000000a001';
const B = '00000000-0000-4000-8000-00000000a002';
const C = '00000000-0000-4000-8000-00000000a003';
const pedir = (quem: 'admin' | 'escalante' | 'semPapel', ids: unknown[]) => api.pedir(quem, 'POST', '/api/notas/marcas', { militarIds: ids });

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o freio das marcas de nota (6.263.2)', () => {
  it('o mesmo pedido duas vezes em menos de 5 s: o segundo recebe 429', async () => {
    expect((await pedir('escalante', [A, B])).status).toBe(200);
    avancar(1000);
    const segundo = await pedir('escalante', [A, B]);
    expect(segundo.status).toBe(429);
    expect(((await segundo.json()) as { erro: string }).erro).toMatch(/marcas/i);
  });

  it('a ordem e a repetição dos ids não escapam do freio', async () => {
    avancar(10_000);
    expect((await pedir('escalante', [A, B])).status).toBe(200);
    avancar(100);
    expect((await pedir('escalante', [B, A, B])).status).toBe(429);
  });

  it('outros ids passam; os mesmos ids depois de 5 s também', async () => {
    avancar(10_000);
    expect((await pedir('escalante', [A])).status).toBe(200);
    expect((await pedir('escalante', [A, C])).status).toBe(200);
    avancar(4999);
    expect((await pedir('escalante', [A])).status).toBe(429);
    avancar(1);
    expect((await pedir('escalante', [A])).status).toBe(200);
  });

  it('o 429 não renova a janela: contam os 5 s do último pedido aceito', async () => {
    avancar(10_000);
    expect((await pedir('escalante', [B, C])).status).toBe(200);
    avancar(3000);
    expect((await pedir('escalante', [B, C])).status).toBe(429);
    avancar(2000); // 5 s depois do aceito (e só 2 s depois do 429)
    expect((await pedir('escalante', [B, C])).status).toBe(200);
  });

  it('outra conta com os mesmos ids passa', async () => {
    avancar(10_000);
    expect((await pedir('escalante', [C])).status).toBe(200);
    expect((await pedir('admin', [C])).status).toBe(200);
    expect((await pedir('escalante', [C])).status).toBe(429);
    expect((await pedir('admin', [C])).status).toBe(429);
  });

  it('um pedido recusado por formato (400) não gasta o freio', async () => {
    avancar(10_000);
    expect((await pedir('escalante', ['não-é-id'])).status).toBe(400);
    expect((await pedir('escalante', ['não-é-id'])).status).toBe(400);
    expect((await pedir('escalante', [A, B, C])).status).toBe(200);
  });
});
