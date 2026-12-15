import { Hono } from 'hono';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { esperarGravacoes, medidorDeTrafego } from '../src/banco/trafego.ts';
import { hojeRecife } from '../src/datas.ts';
import { bancoDeTeste } from './banco-teste.ts';

// 6.214: o middleware que grava o tráfego por rota e por dia. Dados fictícios.
let banco: Banco;
const UUID = '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f';
const linhas = async () => (await banco.query<{ dia: string; rota: string; metodo: string; chamadas: number; consultas: number; linhas: number; bytes_lidos: number; bytes_enviados: number }>('select dia::text as dia, rota, metodo, chamadas::int as chamadas, consultas::int as consultas, linhas::int as linhas, bytes_lidos::int as bytes_lidos, bytes_enviados::int as bytes_enviados from trafego_por_rota order by rota')).rows;

function montar(b: Banco = banco) {
  const app = new Hono();
  app.use('/api/*', medidorDeTrafego(b));
  app.get('/api/coisas/:id', async (c) => {
    for (let i = 0; i < 3; i++) await b.query("select 'abc' as a union all select 'de'");
    return c.json({ id: c.req.param('id'), ok: true });
  });
  app.get('/api/arquivo', async (c) => {
    const { rows } = await b.query<{ b: Uint8Array }>("select decode(repeat('00', 1000000), 'hex') as b");
    return c.body(rows[0]!.b as unknown as ArrayBuffer);
  });
  app.get('/api/lenta/:n', async (c) => {
    await new Promise((r) => setTimeout(r, c.req.param('n') === '1' ? 15 : 1));
    await b.query(c.req.param('n') === '1' ? "select 'x' as a" : "select 'yyyy' as a union all select 'zzzz'");
    return c.json({ ok: true });
  });
  return app;
}

beforeAll(async () => {
  banco = await bancoDeTeste();
});
afterAll(async () => {
  await banco.fechar();
});
afterEach(async () => {
  await esperarGravacoes();
  await banco.query('delete from trafego_por_rota');
  vi.restoreAllMocks();
});

describe('a gravação do tráfego', () => {
  it('soma chamadas, consultas, linhas e bytes; outro id da mesma rota cai na mesma linha, e o id não aparece na rota', async () => {
    const app = montar();
    expect((await app.request(`/api/coisas/${UUID}`)).status).toBe(200);
    expect((await app.request('/api/coisas/outro-id')).status).toBe(200);
    await esperarGravacoes();
    const l = await linhas();
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ dia: hojeRecife(), rota: '/api/coisas/:id', metodo: 'GET', chamadas: 2, consultas: 6, linhas: 12, bytes_lidos: 30 });
    expect(l[0]!.bytes_enviados).toBeGreaterThan(20);
    expect(JSON.stringify(l)).not.toContain(UUID);
  });

  it('um arquivo de 1 MB conta cerca de 1 MB lido e enviado', async () => {
    const app = montar();
    const r = await app.request('/api/arquivo');
    expect((await r.arrayBuffer()).byteLength).toBe(1_000_000);
    await esperarGravacoes();
    const [l] = await linhas();
    expect(l!.bytes_lidos).toBeGreaterThanOrEqual(1_000_000);
    expect(l!.bytes_lidos).toBeLessThan(1_010_000);
    expect(l!.bytes_enviados).toBe(1_000_000);
  });

  it('um caminho sem rota fica na linha do padrão que o pegou, nunca com o caminho', async () => {
    const app = montar();
    expect((await app.request(`/api/nao-existe/${UUID}`)).status).toBe(404);
    await esperarGravacoes();
    const l = await linhas();
    expect(JSON.stringify(l)).not.toContain(UUID);
    expect(JSON.stringify(l)).not.toContain('nao-existe');
  });

  it('a gravação falhando não muda a resposta do pedido', async () => {
    const recusa: Banco = { ...banco, query: (sql, p) => (/trafego_por_rota/.test(sql) ? Promise.reject(new Error('recusado')) : banco.query(sql, p)) };
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await montar(recusa).request('/api/coisas/1');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: '1', ok: true });
    await esperarGravacoes();
    expect(aviso).toHaveBeenCalled();
    expect(await linhas()).toEqual([]);
  });

  it('a gravação não atrasa a resposta: ela termina antes de a gravação acabar', async () => {
    let solta!: () => void;
    const presa = new Promise<void>((r) => (solta = r));
    const devagar: Banco = { ...banco, query: (sql, p) => (/trafego_por_rota/.test(sql) ? presa.then(() => banco.query(sql, p)) : banco.query(sql, p)) };
    const r = await montar(devagar).request('/api/coisas/1');
    expect(r.status).toBe(200); // a resposta chegou com a gravação ainda presa
    expect(await linhas()).toEqual([]);
    solta();
    await esperarGravacoes();
    expect(await linhas()).toHaveLength(1);
  });

  it('a gravação em si não entra na conta: as consultas da rota são só as dela', async () => {
    const app = montar();
    await app.request('/api/coisas/1');
    await esperarGravacoes();
    await app.request('/api/coisas/2');
    await esperarGravacoes();
    expect((await linhas())[0]).toMatchObject({ chamadas: 2, consultas: 6 });
  });

  it('pedidos ao mesmo tempo em rotas diferentes não misturam as contas', async () => {
    const app = montar();
    await Promise.all([app.request('/api/lenta/1'), app.request('/api/lenta/2'), app.request('/api/coisas/1')]);
    await esperarGravacoes();
    const l = await linhas();
    const lenta = l.find((x) => x.rota === '/api/lenta/:n')!;
    expect(lenta).toMatchObject({ chamadas: 2, consultas: 2, linhas: 3, bytes_lidos: 1 + 8 });
    expect(l.find((x) => x.rota === '/api/coisas/:id')).toMatchObject({ chamadas: 1, consultas: 3, linhas: 6 });
  });

  it('sem a tabela (migração ainda não aplicada), a resposta segue e o aviso não se repete a cada pedido', async () => {
    const sem = await bancoPglite();
    try {
      const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const app = montar(sem);
      // a consulta da rota usa select simples: não precisa da tabela
      for (let i = 0; i < 3; i++) expect((await app.request('/api/coisas/1')).status).toBe(200);
      await esperarGravacoes();
      expect(aviso.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      await sem.fechar();
    }
  });
});
