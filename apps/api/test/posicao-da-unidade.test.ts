import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MSG_POSICAO_PELA_METADE, type EnderecoDaUnidadeNaTela } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.102.7, Tarefa 1: a posição da unidade no mapa (latitude e longitude), ao lado do endereço próprio. Dados fictícios (D7): o 2º GB (gestorGb) e a 1ª SB abaixo dele.
let api: ApiDeTeste;
const ENDERECO = { cep: '55000-000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Caruaru', uf: 'PE' };
const gravar = (corpo: unknown) => api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.secao}/endereco`, corpo);
const tela = async () => (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/endereco`)).json()) as EnderecoDaUnidadeNaTela;
const campos = async (r: Response) => ((await r.json()) as { campos?: Record<string, string> }).campos ?? {};

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('a posição da unidade no mapa (6.102.7)', () => {
  it('a 0092 roda duas vezes no mesmo banco e cria as duas colunas', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0092_posicao_da_unidade.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    const colunas = (await api.banco.query<{ column_name: string }>("select column_name from information_schema.columns where table_schema = current_schema() and table_name = 'unidade' and column_name in ('latitude', 'longitude')")).rows;
    expect(colunas).toHaveLength(2);
  });

  it('o banco recusa só uma das duas, e fora do intervalo', async () => {
    await expect(api.banco.query('update unidade set latitude = -8 where id = $1', [api.ids.secao])).rejects.toThrow();
    await expect(api.banco.query('update unidade set latitude = 91, longitude = -35 where id = $1', [api.ids.secao])).rejects.toThrow();
    await expect(api.banco.query('update unidade set latitude = -8, longitude = 181 where id = $1', [api.ids.secao])).rejects.toThrow();
  });

  it('sem posição, a tela traz null', async () => {
    expect((await gravar(ENDERECO)).status).toBe(200);
    expect((await tela()).posicao).toBeNull();
  });

  it('grava e lê a latitude e a longitude, com até 6 casas', async () => {
    const r = await gravar({ ...ENDERECO, latitude: -8.283271, longitude: -35.975614 });
    expect(r.status).toBe(200);
    expect(((await r.json()) as EnderecoDaUnidadeNaTela).posicao).toEqual({ latitude: -8.283271, longitude: -35.975614 });
    expect((await tela()).posicao).toEqual({ latitude: -8.283271, longitude: -35.975614 });
  });

  it('só uma das duas é recusada, com a frase', async () => {
    const r = await gravar({ ...ENDERECO, latitude: -8.28, longitude: null });
    expect(r.status).toBe(400);
    expect(Object.values(await campos(r))).toContain(MSG_POSICAO_PELA_METADE);
  });

  it('fora do intervalo, ou com mais de 6 casas, é recusado', async () => {
    expect((await gravar({ ...ENDERECO, latitude: -91, longitude: -35 })).status).toBe(400);
    expect((await gravar({ ...ENDERECO, latitude: -8, longitude: 180.5 })).status).toBe(400);
    expect((await gravar({ ...ENDERECO, latitude: -8.1234567, longitude: -35 })).status).toBe(400);
    expect((await tela()).posicao).toEqual({ latitude: -8.283271, longitude: -35.975614 });
  });

  it('gravar o endereço sem os dois campos (a planilha da Estrutura) mantém a posição; com null, tira', async () => {
    expect((await gravar({ ...ENDERECO, numero: '200' })).status).toBe(200);
    expect((await tela()).posicao).toEqual({ latitude: -8.283271, longitude: -35.975614 });
    expect((await gravar({ ...ENDERECO, latitude: null, longitude: null })).status).toBe(200);
    expect((await tela()).posicao).toBeNull();
  });

  it('tirar o endereço próprio tira também a posição', async () => {
    expect((await gravar({ ...ENDERECO, latitude: -8.28, longitude: -35.97 })).status).toBe(200);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.secao}/endereco`)).status).toBe(200);
    expect((await tela()).posicao).toBeNull();
  });
});
