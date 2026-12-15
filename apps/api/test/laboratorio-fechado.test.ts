import { LABORATORIO_ABERTO, LABORATORIO_FECHADO } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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
