import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.91, Tarefa 1: o banco dos textos de ajuda. Dados fictícios (D7).
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0059 (ajuda_texto)', () => {
  it('a 0059 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0059_ajuda_texto.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    expect(sql).not.toMatch(/public\./);
  });

  it('um texto por unidade e chave, de 1 a 4000 caracteres', async () => {
    await inserir(api.banco, 'ajuda_texto', { unidade_id: api.ids.secao, chave: 'grade', texto: 'Texto.' });
    await expect(inserir(api.banco, 'ajuda_texto', { unidade_id: api.ids.secao, chave: 'grade', texto: 'Outro.' })).rejects.toThrow();
    await expect(inserir(api.banco, 'ajuda_texto', { unidade_id: api.ids.secao, chave: 'cotas', texto: '' })).rejects.toThrow();
    await expect(inserir(api.banco, 'ajuda_texto', { unidade_id: api.ids.secao, chave: 'cotas', texto: 'a'.repeat(4001) })).rejects.toThrow();
    await inserir(api.banco, 'ajuda_texto', { unidade_id: api.ids.secao, chave: 'cotas', texto: 'a'.repeat(4000) });
  });

  it('a tabela tem a auditoria, no padrão das outras', async () => {
    const triggers = (await api.banco.query<{ tabela: string }>("select c.relname as tabela from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'ajuda_texto'")).rows;
    expect(triggers).toHaveLength(1);
  });
});
