import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EnderecoDaUnidadeNaTela } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { enderecoEmVigor } from '../src/cadastros/endereco-da-unidade.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.87, Task 7: o endereço da unidade, herdado da de cima mais próxima. Dados fictícios (D7): o 2º GB (gestorGb) e a 1ª SB abaixo dele.
let api: ApiDeTeste;
const ENDERECO = { cep: '55000-000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Caruaru', uf: 'PE' };
const ler = async (id: string, quem: Quem = 'gestorGb') => api.pedir(quem, 'GET', `/api/unidades/${id}/endereco`);
const gravar = (id: string, corpo: unknown, quem: Quem = 'gestorGb') => api.pedir(quem, 'PUT', `/api/unidades/${id}/endereco`, corpo);
const tirar = (id: string, quem: Quem = 'gestorGb') => api.pedir(quem, 'DELETE', `/api/unidades/${id}/endereco`);
const tela = async (id: string, quem: Quem = 'gestorGb') => (await (await ler(id, quem)).json()) as EnderecoDaUnidadeNaTela;

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('o endereço da unidade (6.87)', () => {
  it('a 0056 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0056_endereco_da_unidade.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    const colunas = (await api.banco.query<{ column_name: string }>("select column_name from information_schema.columns where table_schema = current_schema() and table_name = 'unidade' and column_name in ('cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf')")).rows;
    expect(colunas).toHaveLength(7);
  });

  it('sem endereço em toda a cadeia, nada em vigor', async () => {
    expect(await tela(api.ids.secao)).toEqual({ proprio: null, emVigor: null, daUnidade: null, posicao: null });
    expect(await enderecoEmVigor(api.banco, api.ids.secao)).toEqual({ endereco: null, daUnidade: null });
  });

  it('sem endereço, vale o da unidade de cima mais próxima; o próprio vence; tirar o próprio volta ao de cima', async () => {
    expect((await gravar(api.ids.gb, ENDERECO)).status).toBe(200);
    const herdado = await tela(api.ids.secao);
    expect(herdado.proprio).toBeNull();
    expect(herdado.emVigor).toMatchObject({ cidade: 'Caruaru', uf: 'PE', cep: '55000000' });
    expect(herdado.daUnidade).toEqual({ id: api.ids.gb, sigla: '2º GB' });
    expect((await enderecoEmVigor(api.banco, api.ids.secao)).daUnidade?.sigla).toBe('2º GB');
    // a 1ª SB cadastra o próprio
    expect((await gravar(api.ids.secao, { ...ENDERECO, cidade: 'Gravatá' })).status).toBe(200);
    const proprio = await tela(api.ids.secao);
    expect(proprio.proprio?.cidade).toBe('Gravatá');
    expect(proprio.daUnidade).toEqual({ id: api.ids.secao, sigla: '1ª SB' });
    // tirar o próprio: volta ao do 2º GB
    expect((await tirar(api.ids.secao)).status).toBe(200);
    expect((await tela(api.ids.secao)).daUnidade?.sigla).toBe('2º GB');
  });

  it('um endereço sem cidade não conta: vale o de cima', async () => {
    await api.banco.query("update unidade set cidade = null, logradouro = 'Rua sem cidade' where id = $1", [api.ids.secao]);
    const t = await tela(api.ids.secao);
    expect(t.daUnidade?.sigla).toBe('2º GB');
    await api.banco.query('update unidade set logradouro = null where id = $1', [api.ids.secao]);
  });

  it('cidade e UF são obrigatórias, a UF vale só se for um estado, e o CEP guarda os dígitos', async () => {
    expect((await gravar(api.ids.secao, { ...ENDERECO, cidade: '' })).status).toBe(400);
    expect((await gravar(api.ids.secao, { ...ENDERECO, uf: 'XX' })).status).toBe(400);
    expect((await gravar(api.ids.secao, { ...ENDERECO, cep: '123' })).status).toBe(400);
    expect((await gravar(api.ids.secao, { cidade: 'Gravatá', uf: 'pe' })).status).toBe(200);
    expect((await tela(api.ids.secao)).proprio).toMatchObject({ cidade: 'Gravatá', uf: 'PE', cep: null, logradouro: null });
  });

  it('quem escala lê, mas só a gestão grava; sem nível, nem lê', async () => {
    expect((await ler(api.ids.secao, 'escalante')).status).toBe(200);
    expect((await gravar(api.ids.secao, ENDERECO, 'escalante')).status).toBe(403);
    expect((await tirar(api.ids.secao, 'escalante')).status).toBe(403);
    expect((await ler(api.ids.secao, 'semPapel')).status).toBe(403);
    // o gestor do 2º GB não grava na raiz (fora do alcance dele)
    expect((await gravar(api.ids.raiz, ENDERECO)).status).toBe(403);
    expect((await ler('00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });
});
