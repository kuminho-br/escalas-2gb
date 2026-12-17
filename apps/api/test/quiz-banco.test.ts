import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { liberarNoModulo, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.118, Task 1: as tabelas do quiz. 6.205: as rotas saem do Laboratório e valem no real, gravando só no public (e, com elas, as Instruções saem do espelho). Dados fictícios (D7).
let api: ApiDeTeste;
const NO_LAB = { 'x-laboratorio': '1' };
const quantos = async (esquema: 'public' | 'laboratorio', tabela: string) => (await api.banco.query<{ n: number }>(`select count(*)::int as n from ${esquema}.${tabela}`)).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi(undefined, { espelho: true });
  await liberarNoModulo(api, 'laboratorio');
  const perfis = (await (await api.pedir('semPapel', 'GET', '/api/laboratorio/perfis')).json()) as { perfilId: string; nivel: string }[];
  expect((await api.pedir('semPapel', 'PUT', '/api/laboratorio/perfil', { perfilId: perfis.find((p) => p.nivel === 'administrador')!.perfilId })).status).toBe(200);
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0075', () => {
  it('cria as cinco tabelas nos dois lados (o tema saiu na 0115: o baralho fica na pasta do acervo)', async () => {
    const tabelas = ['quiz_baralho', 'quiz_cartao', 'quiz_sessao', 'quiz_jogador', 'quiz_resposta'];
    for (const esquema of ['public', 'laboratorio']) {
      const { rows } = await api.banco.query<{ t: string }>("select table_name as t from information_schema.tables where table_schema = $1 and table_name like 'quiz\\_%' order by 1", [esquema]);
      expect(rows.map((r) => r.t)).toEqual([...tabelas].sort());
    }
  });
});

// 6.205, Review Focus 2: o cronograma e o quiz existem no real e não existem no Laboratório
describe('as rotas no real (6.205)', () => {
  it('no real, lê e grava no public, e o espelho não muda', async () => {
    const lista = await api.pedir('admin', 'GET', `/api/quiz/baralhos?unidade=${api.ids.secao}`);
    expect(lista.status, await lista.clone().text()).toBe(200);
    expect(await lista.json()).toEqual([]);
    expect((await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/acervo/pastas`, { nome: 'Salvamento', pastaPaiId: null })).status).toBe(201);
    expect(await quantos('public', 'acervo_pasta')).toBe(1);
    expect(await quantos('laboratorio', 'acervo_pasta')).toBe(0);
    expect((await api.pedir('admin', 'GET', '/api/minhas-instrucoes')).status).toBe(200);
    expect((await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/instrucoes`)).status).toBe(200);
  });

  it('no espelho (6.244.2), com um perfil de teste, o quiz, o acervo e as Instruções respondem sobre os dados de teste, e o real não muda', async () => {
    const secao = (await api.banco.query<{ id: string }>("select id from laboratorio.unidade where sigla = '1ª SB'")).rows[0]!.id;
    const publicoAntes = await quantos('public', 'acervo_pasta');
    const lista = await api.pedir('semPapel', 'GET', `/api/lab/quiz/baralhos?unidade=${secao}`, undefined, NO_LAB);
    expect(lista.status, await lista.clone().text()).toBe(200);
    expect(await lista.json()).toEqual([]);
    const criou = await api.pedir('semPapel', 'POST', `/api/lab/unidades/${secao}/acervo/pastas`, { nome: 'Salvamento de teste', pastaPaiId: null }, NO_LAB);
    expect(criou.status, await criou.clone().text()).toBe(201);
    expect(await quantos('laboratorio', 'acervo_pasta')).toBe(1);
    expect(await quantos('public', 'acervo_pasta')).toBe(publicoAntes);
    expect((await api.pedir('semPapel', 'GET', '/api/lab/minhas-instrucoes', undefined, NO_LAB)).status).toBe(200);
    expect((await api.pedir('semPapel', 'GET', `/api/lab/unidades/${secao}/instrucoes`, undefined, NO_LAB)).status).toBe(200);
  });

  it('o pedido do Laboratório direto ao real é recusado', async () => {
    expect((await api.pedir('admin', 'GET', '/api/quiz/baralhos', undefined, NO_LAB)).status).toBe(409);
  });
});
