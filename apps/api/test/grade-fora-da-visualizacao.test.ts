import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.213: a Grade geral saiu da Visualização (decisão de 15/12/2026; a de 09/12 do item 159 mudou). Só a da Confecção continua. As três rotas antigas respondem 404, para toda conta.
let api: ApiDeTeste;
const mes = hojeRecife().slice(0, 7);

beforeAll(async () => {
  api = await montarApi();
});
afterAll(() => api.fechar());

describe('a Grade não é mais da Visualização', () => {
  it('as três rotas da Grade respondem 404, para o militar sem nível de acesso e para o administrador', async () => {
    for (const quem of ['semPapel', 'admin'] as const) {
      const base = `/api/visualizacao/unidades/${api.ids.secao}/grade/${mes}`;
      expect((await api.pedir(quem, 'GET', base)).status).toBe(404);
      expect((await api.pedir(quem, 'GET', `${base}/busca?texto=A`)).status).toBe(404);
      expect((await api.pedir(quem, 'GET', `${base}/militares/${api.ids.secao}/dias/${mes}-03`)).status).toBe(404);
    }
  });

  it('a Grade da Confecção continua igual (o administrador abre a da unidade)', async () => {
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${mes}`);
    expect(r.status).toBe(200);
  });
});
