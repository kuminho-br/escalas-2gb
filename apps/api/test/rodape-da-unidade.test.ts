import type { RodapeDaUnidade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, URL_BASE, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.102.1, Tarefa 1: o rodapé da tela inicial. Dados fictícios (D7): CBMPE > 2º GB > 1ª SB.
let api: ApiDeTeste;
const ENDERECO = { cep: '55000-000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Caruaru', uf: 'PE' };
const rodape = (id: string, quem: Quem = 'semPapel') => api.pedir(quem, 'GET', `/api/unidades/${id}/rodape`);
const gravar = async (id: string, corpo: unknown) => expect((await api.pedir('admin', 'PUT', `/api/unidades/${id}/endereco`, corpo)).status).toBe(200);

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('o rodapé da unidade (6.102.1)', () => {
  it('sem endereço na cadeia, endereco e daUnidade nulos', async () => {
    const r = await rodape(api.ids.secao);
    expect(r.status).toBe(200);
    expect((await r.json()) as RodapeDaUnidade).toMatchObject({ sigla: '1ª SB', endereco: null, daUnidade: null });
  });

  it('sem endereço próprio vem o da unidade de cima, com a sigla dela', async () => {
    await gravar(api.ids.gb, ENDERECO);
    const r = (await (await rodape(api.ids.secao)).json()) as RodapeDaUnidade;
    expect(r.endereco).toMatchObject({ cidade: 'Caruaru', uf: 'PE', logradouro: 'Avenida Exemplo' });
    expect(r.daUnidade).toBe('2º GB');
  });

  it('o militar sem nível de acesso lê o rodapé da lotação', async () => {
    await gravar(api.ids.secao, { ...ENDERECO, cidade: 'Gravatá' });
    const r = await rodape(api.ids.secao);
    expect(r.status).toBe(200);
    const nome = (await api.banco.query<{ nome: string }>('select nome from unidade where id = $1', [api.ids.secao])).rows[0]!.nome;
    expect((await r.json()) as RodapeDaUnidade).toEqual({ sigla: '1ª SB', nome, endereco: { cep: '55000000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Gravatá', uf: 'PE' }, daUnidade: null });
  });

  it('sem sessão é 401', async () => {
    const r = await api.app.request(`${URL_BASE}/api/unidades/${api.ids.secao}/rodape`);
    expect(r.status).toBe(401);
  });

  it('unidade que não existe é 404', async () => {
    for (const id of ['00000000-0000-0000-0000-000000000000', 'x']) {
      const r = await rodape(id);
      expect([r.status, ((await r.json()) as { erro: string }).erro]).toEqual([404, 'Unidade não encontrada.']);
    }
  });
});
