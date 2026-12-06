import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.118, Task 1: as tabelas do quiz e as rotas só no Laboratório (gravando só no espelho). Dados fictícios (D7).
let api: ApiDeTeste;
const NO_LAB = { 'x-laboratorio': '1' };
const quantos = async (esquema: 'public' | 'laboratorio', tabela: string) => (await api.banco.query<{ n: number }>(`select count(*)::int as n from ${esquema}.${tabela}`)).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi(undefined, { espelho: true });
  const perfis = (await (await api.pedir('semPapel', 'GET', '/api/laboratorio/perfis')).json()) as { perfilId: string; nivel: string }[];
  expect((await api.pedir('semPapel', 'PUT', '/api/laboratorio/perfil', { perfilId: perfis.find((p) => p.nivel === 'administrador')!.perfilId })).status).toBe(200);
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0075', () => {
  it('cria as seis tabelas nos dois lados, e rodar de novo não é erro', async () => {
    const tabelas = ['quiz_tema', 'quiz_baralho', 'quiz_cartao', 'quiz_sessao', 'quiz_jogador', 'quiz_resposta'];
    for (const esquema of ['public', 'laboratorio']) {
      const { rows } = await api.banco.query<{ t: string }>("select table_name as t from information_schema.tables where table_schema = $1 and table_name like 'quiz\\_%' order by 1", [esquema]);
      expect(rows.map((r) => r.t)).toEqual([...tabelas].sort());
    }
    await api.banco.exec(readFileSync(join(PASTA_MIGRACOES, '0075_quiz.sql'), 'utf8'));
  });
});

describe('as rotas só no Laboratório (Review Focus 1)', () => {
  it('no real, 404 e nenhuma linha no public', async () => {
    expect((await api.pedir('admin', 'GET', '/api/quiz/temas')).status).toBe(404);
    expect((await api.pedir('admin', 'POST', '/api/quiz/temas', { nome: 'Salvamento' })).status).toBe(404);
    expect(await quantos('public', 'quiz_tema')).toBe(0);
  });

  it('no Laboratório, com um perfil de teste, lê e grava só no espelho', async () => {
    const lista = await api.pedir('semPapel', 'GET', '/api/lab/quiz/temas', undefined, NO_LAB);
    expect(lista.status).toBe(200);
    expect(await lista.json()).toEqual([]);
    const criado = await api.pedir('semPapel', 'POST', '/api/lab/quiz/temas', { nome: 'Salvamento' }, NO_LAB);
    expect(criado.status).toBe(201);
    expect(await quantos('laboratorio', 'quiz_tema')).toBe(1);
    expect(await quantos('public', 'quiz_tema')).toBe(0);
  });

  it('sem o cabeçalho do Laboratório, o pedido ao /api/lab é recusado', async () => {
    expect((await api.pedir('semPapel', 'GET', '/api/lab/quiz/temas')).status).toBe(409);
  });
});
