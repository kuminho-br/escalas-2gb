import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.93, Tarefa 5: o painel das instruções é de quem cuida do assunto Instrução na unidade (a competência); gerir as instruções da unidade continua sendo da linha. Dados fictícios (D7).
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('o painel das instruções pela competência', () => {
  it('quem tem nível de acesso e o assunto Instrução vê o painel; sem o assunto em vigor, 403 (o administrador segue passando)', async () => {
    const painel = (quem: 'escalante' | 'gestorGb' | 'admin') => api.pedir(quem, 'GET', `/api/unidades/${api.ids.secao}/instrucoes/painel`);
    expect((await painel('escalante')).status).toBe(200);
    expect((await painel('gestorGb')).status).toBe(200);
    await api.banco.query("update competencia set ate = '2026-01-02' where unidade_id = $1 and assunto = 'instrucao'", [api.ids.raiz]);
    try {
      const r = await painel('escalante');
      expect(r.status).toBe(403);
      expect((await r.json()).erro).toBe('Você não cuida da Instrução desta unidade.');
      expect((await painel('gestorGb')).status).toBe(403);
      expect((await painel('admin')).status).toBe(200);
      // gerir as instruções da unidade é da linha: o cronograma do gestor não muda
      expect((await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/instrucoes`)).status).toBe(200);
    } finally {
      await api.banco.query("update competencia set ate = null where unidade_id = $1 and assunto = 'instrucao'", [api.ids.raiz]);
    }
    expect((await painel('escalante')).status).toBe(200);
  });
});
