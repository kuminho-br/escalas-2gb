import type { Hono } from 'hono';
import type { TrafegoDoBanco } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { esperarGravacoes } from '../src/banco/trafego.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { montarApi, SEGREDO_DE_TESTE, type ApiDeTeste } from './apoio-api.ts';

// 6.214: a leitura do tráfego, só para o administrador, e a gravação pelo app inteiro (a rota casada, com o medidor ligado). Dados fictícios.
let api: ApiDeTeste;
let hono: Hono;
const hoje = hojeRecife();
const URL = '/api/administracao/trafego';

const gravar = (dia: string, rota: string, n: { chamadas?: number; consultas?: number; linhas?: number; lidos?: number; enviados?: number }, metodo = 'GET') =>
  api.banco.query('insert into trafego_por_rota (dia, rota, metodo, chamadas, consultas, linhas, bytes_lidos, bytes_enviados) values ($1, $2, $3, $4, $5, $6, $7, $8)', [dia, rota, metodo, n.chamadas ?? 1, n.consultas ?? 1, n.linhas ?? 1, n.lidos ?? 1, n.enviados ?? 1]);
const ler = async (busca = '', quem: 'admin' | 'escalante' = 'admin') => api.pedir(quem, 'GET', `${URL}${busca}`);

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => (hono = criarApp({ banco, auth, limiteDeBuscas: Infinity, segredo: SEGREDO_DE_TESTE, medirTrafego: true })));
});
afterAll(async () => {
  await esperarGravacoes();
  await api.fechar();
});
beforeEach(async () => {
  await esperarGravacoes();
  await api.banco.query('delete from trafego_por_rota');
});

describe('a leitura do tráfego', () => {
  it('só o administrador lê; os outros níveis e quem não tem nível recebem 403', async () => {
    for (const quem of ['escalante', 'gestorGb', 'semPapel'] as const) expect((await api.pedir(quem, 'GET', URL)).status, quem).toBe(403);
    expect((await ler()).status).toBe(200);
    expect((await hono.request(`http://localhost:8787${URL}`)).status).toBe(401);
  });

  it('o dia: as rotas das que mais leram para as que menos, com os números como número e o total do período', async () => {
    await gravar(hoje, '/api/pequena', { chamadas: 10, lidos: 100, enviados: 50, consultas: 20, linhas: 30 });
    await gravar(hoje, '/api/grande', { chamadas: 2, lidos: 5_000_000, enviados: 400, consultas: 4, linhas: 8 });
    await gravar(hoje, '/api/grande', { chamadas: 1, lidos: 7, enviados: 7, consultas: 1, linhas: 1 }, 'POST');
    await gravar(somarDias(hoje, -1), '/api/ontem', { lidos: 999 });
    const t = (await (await ler('?dias=1')).json()) as TrafegoDoBanco;
    expect(t).toMatchObject({ dias: 1, desde: hoje, ate: hoje });
    expect(t.rotas.map((r) => `${r.metodo} ${r.rota}`)).toEqual(['GET /api/grande', 'GET /api/pequena', 'POST /api/grande']);
    expect(t.rotas[0]).toEqual({ rota: '/api/grande', metodo: 'GET', chamadas: 2, consultas: 4, linhas: 8, bytesLidos: 5_000_000, bytesEnviados: 400 });
    expect(t.total).toEqual({ chamadas: 13, consultas: 25, linhas: 39, bytesLidos: 5_000_107, bytesEnviados: 457 });
  });

  it('7 dias soma a semana e a lista da semana traz um item por dia, com zeros nos dias sem pedido', async () => {
    await gravar(hoje, '/api/a', { lidos: 10 });
    await gravar(somarDias(hoje, -6), '/api/a', { lidos: 20 });
    await gravar(somarDias(hoje, -7), '/api/a', { lidos: 1000 }); // fora da semana
    const t = (await (await ler('?dias=7')).json()) as TrafegoDoBanco;
    expect(t.desde).toBe(somarDias(hoje, -6));
    expect(t.total.bytesLidos).toBe(30);
    expect(t.rotas).toHaveLength(1);
    expect(t.rotas[0]!.bytesLidos).toBe(30);
    expect(t.semana.map((d) => d.dia)).toEqual([-6, -5, -4, -3, -2, -1, 0].map((n) => somarDias(hoje, n)));
    expect(t.semana.map((d) => d.bytesLidos)).toEqual([20, 0, 0, 0, 0, 0, 10]);
  });

  it('com `ate`, o período termina nesse dia (ontem)', async () => {
    const ontem = somarDias(hoje, -1);
    await gravar(hoje, '/api/a', { lidos: 10 });
    await gravar(ontem, '/api/a', { lidos: 20 });
    const t = (await (await ler(`?dias=1&ate=${ontem}`)).json()) as TrafegoDoBanco;
    expect(t).toMatchObject({ desde: ontem, ate: ontem });
    expect(t.total.bytesLidos).toBe(20);
  });

  it('o período e o dia inválidos são recusados com a frase', async () => {
    for (const busca of ['?dias=3', '?dias=abc', '?dias=1&ate=2027-13-40', '?dias=1&ate=ontem']) {
      const r = await ler(busca);
      expect(r.status, busca).toBe(400);
      expect(((await r.json()) as { erro: string }).erro).toMatch(/período|dia/i);
    }
  });

  it('sem `dias`, vale o dia de hoje', async () => {
    await gravar(hoje, '/api/a', { lidos: 10 });
    expect(((await (await ler()).json()) as TrafegoDoBanco).dias).toBe(1);
  });

  it('a leitura do próprio medidor não se mede', async () => {
    await ler();
    await ler('?dias=7');
    await esperarGravacoes();
    expect((await api.banco.query('select 1 from trafego_por_rota where rota like $1', ['%administracao/trafego%'])).rows).toEqual([]);
  });
});

describe('a gravação pelo app inteiro', () => {
  it('uma rota com ids grava o padrão da rota, nunca o caminho, e a recusa também é medida', async () => {
    const unidade = api.ids.secao;
    expect((await api.pedir('admin', 'GET', `/api/unidades/${unidade}/escalas`)).status).toBe(200);
    expect((await api.pedir('semPapel', 'GET', `/api/unidades/${unidade}/cotas`)).status).toBeGreaterThanOrEqual(400);
    await esperarGravacoes();
    const { rows } = await api.banco.query<{ rota: string; metodo: string; chamadas: number; consultas: number }>('select rota, metodo, chamadas::int as chamadas, consultas::int as consultas from trafego_por_rota order by rota');
    const rotas = rows.map((r) => r.rota);
    expect(rotas).toContain('/api/unidades/:u/escalas');
    expect(rotas).toContain('/api/unidades/:u/cotas');
    expect(JSON.stringify(rows)).not.toContain(unidade);
    expect(rows.find((r) => r.rota === '/api/unidades/:u/escalas')!.consultas).toBeGreaterThan(0);
  });

  // revisão final: `routePath(c, -1)` pegava a ÚLTIMA rota que casa com o endereço (um `use('/militares/*')` registrado depois), e não a que respondeu
  it('a rota gravada é a que respondeu, mesmo com um `use` de curinga registrado depois dela', async () => {
    const id = '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f';
    await api.pedir('admin', 'GET', `/api/militares/${id}`);
    await api.pedir('admin', 'GET', `/api/militares/${id}/notas`);
    await esperarGravacoes();
    const rotas = (await api.banco.query<{ rota: string }>('select rota from trafego_por_rota order by rota')).rows.map((r) => r.rota);
    expect(rotas).toContain('/api/militares/:id');
    expect(rotas).not.toContain('/api/militares/*');
    expect(JSON.stringify(rotas)).not.toContain(id);
  });
});
