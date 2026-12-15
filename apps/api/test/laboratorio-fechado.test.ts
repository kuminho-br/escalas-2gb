import { LABORATORIO_ABERTO, LABORATORIO_FECHADO } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { definirLaboratorioAberto, laboratorioAberto } from '../src/laboratorio/aberto.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.213: o Laboratório fechou (decisão de 15/12/2026), de forma reversível pela constante `LABORATORIO_ABERTO` (contratos). Os outros testes do Laboratório rodam com ele aberto (`hoje-de-teste.ts`); aqui os dois estados.
const FRASE = 'O Laboratório está fechado.';
const LAB = { 'x-laboratorio': '1' };
let api: ApiDeTeste;

beforeAll(async () => {
  api = await montarApi();
});
afterAll(() => api.fechar());
afterEach(() => definirLaboratorioAberto(true));

describe('o Laboratório fechado', () => {
  it('a constante que reabre vem fechada, com a frase da resposta', () => {
    expect(LABORATORIO_ABERTO).toBe(false);
    expect(LABORATORIO_FECHADO).toBe(FRASE);
  });

  it('fechado, /api/lab/* responde 404 com a frase, mesmo para o administrador e com o cabeçalho do Laboratório', async () => {
    definirLaboratorioAberto(false);
    expect(laboratorioAberto()).toBe(false);
    const r = await api.pedir('admin', 'GET', '/api/lab/postos', undefined, LAB);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ erro: FRASE });
    expect((await api.pedir('admin', 'POST', '/api/lab/qualquer/coisa', {}, LAB)).status).toBe(404);
    expect(await (await api.pedir('semPapel', 'GET', '/api/lab/postos', undefined, LAB)).json()).toEqual({ erro: FRASE });
  });

  it('aberto, a rota volta a existir: a frase de fechado não aparece (reabrir é só a constante)', async () => {
    definirLaboratorioAberto(true);
    const r = await api.pedir('admin', 'GET', '/api/lab/postos', undefined, LAB);
    expect(await r.text()).not.toContain(FRASE);
  });
});

// 6.217: o Laboratório fechado por inteiro: antes da checagem de migração e do espelho, nada responde 503, e as rotas do real que mexem no Laboratório também fecham.
describe('o Laboratório fechado, antes de qualquer manutenção', () => {
  it('/api/lab/* responde 404 mesmo com migração pendente (e, aberto, a pendência volta a valer: 503)', async () => {
    const atrasado = criarApp({ banco: api.banco, auth: api.auth, migracoesEsperadas: ['9999_futura.sql'], intervaloMs: 0 });
    definirLaboratorioAberto(false);
    const fechado = await atrasado.request('http://localhost:8787/api/lab/postos', { headers: LAB });
    expect(fechado.status).toBe(404);
    expect(await fechado.json()).toEqual({ erro: FRASE });
    definirLaboratorioAberto(true);
    expect((await atrasado.request('http://localhost:8787/api/lab/postos', { headers: LAB })).status).toBe(503);
  });

  it('/api/laboratorio/eu fechado devolve null (e não 503 do espelho que não existe)', async () => {
    definirLaboratorioAberto(false);
    const r = await api.pedir('admin', 'GET', '/api/laboratorio/eu');
    expect(r.status).toBe(200);
    expect(await r.json()).toBeNull();
    definirLaboratorioAberto(true);
    // aberto, sem espelho neste banco, é a manutenção de sempre
    expect((await api.pedir('admin', 'GET', '/api/laboratorio/eu')).status).toBe(503);
  });

  it('escolher o perfil e recomeçar o Laboratório fechado: 404 com a frase, para o administrador também', async () => {
    definirLaboratorioAberto(false);
    for (const [metodo, caminho, corpo] of [['PUT', '/api/laboratorio/perfil', { perfilId: '0f8b1c1e-6c1a-4a7e-9d2b-1a2b3c4d5e6f' }], ['POST', '/api/laboratorio/recomecar', {}]] as const) {
      const r = await api.pedir('admin', metodo, caminho, corpo);
      expect(r.status, caminho).toBe(404);
      expect(await r.json(), caminho).toEqual({ erro: FRASE });
    }
    // sem sessão continua 401: fechar não abre nada
    expect((await api.app.request('http://localhost:8787/api/laboratorio/eu')).status).toBe(401);
  });
});
