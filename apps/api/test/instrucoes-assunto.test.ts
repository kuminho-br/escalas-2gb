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

describe('o painel das instruções pela soma (6.93.1)', () => {
  it('quem tem nível de acesso vê o painel da unidade (a hierarquia vale em todos os assuntos); o militar comum recebe 403', async () => {
    const painel = (quem: 'escalante' | 'gestorGb' | 'admin' | 'semPapel') => api.pedir(quem, 'GET', `/api/unidades/${api.ids.secao}/instrucoes/painel`);
    expect((await painel('escalante')).status).toBe(200);
    expect((await painel('gestorGb')).status).toBe(200);
    expect((await painel('admin')).status).toBe(200);
    expect((await painel('semPapel')).status).toBe(403);
  });
});
