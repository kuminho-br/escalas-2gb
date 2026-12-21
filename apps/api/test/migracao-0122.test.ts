import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { funcaoDoAdjunto } from '../src/escala/funcao-do-adjunto.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.284, Task 1: a função do adjunto de dia sai de `instrucao_config` (Instruções) e vai para `funcao_do_adjunto` (escala). Cenário fictício: o GB com a função F1, a seção com a F2 e a SB sem escolha própria.
let api: ApiDeTeste;
let gb: string;
let sb: string;
let secao: string;
let f1: string;
let f2: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0122_funcao_do_adjunto_na_escala.sql'), 'utf8');
const linhas = async () => (await api.banco.query<{ unidade_id: string; funcao_id: string }>('select unidade_id, funcao_id from funcao_do_adjunto order by unidade_id')).rows;
const existe = async (tabela: string) => (await api.banco.query<{ r: string | null }>('select to_regclass($1) as r', [tabela])).rows[0]!.r !== null;

beforeAll(async () => {
  api = await montarApi();
  gb = api.ids.gb;
  secao = api.ids.secao;
  sb = (await divisoesDoGb(api)).divOp;
  f1 = await inserir(api.banco, 'funcao', { unidade_id: gb, nome: 'Adjunto de dia' });
  f2 = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Adjunto da seção' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0122 (a função do adjunto vai para a escala)', () => {
  it('a tabela nova existe e a antiga já não existe depois das migrações', async () => {
    expect(await existe('funcao_do_adjunto')).toBe(true);
    expect(await existe('instrucao_config')).toBe(false);
  });

  it('copia o valor de instrucao_config (o GB e a seção; a unidade sem escolha ou com a função vazia não ganha linha), apaga a tabela antiga e a segunda execução não muda nada', async () => {
    // o banco de antes da 0122: a tabela das Instruções, com a escolha do GB, a da seção e uma linha sem função
    await api.banco.query('create table instrucao_config (id uuid not null unique default gen_random_uuid(), unidade_id uuid primary key references unidade (id), funcao_adjunto_id uuid references funcao (id))');
    await inserir(api.banco, 'instrucao_config', { unidade_id: gb, funcao_adjunto_id: f1 });
    await inserir(api.banco, 'instrucao_config', { unidade_id: secao, funcao_adjunto_id: f2 });
    await inserir(api.banco, 'instrucao_config', { unidade_id: sb, funcao_adjunto_id: null });
    await api.banco.query('delete from funcao_do_adjunto');
    await api.banco.exec(sql());
    expect(await linhas()).toEqual([{ unidade_id: gb, funcao_id: f1 }, { unidade_id: secao, funcao_id: f2 }].sort((a, b) => a.unidade_id.localeCompare(b.unidade_id)));
    expect(await existe('instrucao_config')).toBe(false);
    // a unidade que nunca escolheu segue com a da unidade de cima: a herança não se perde na cópia (a pré-escala põe o mesmo adjunto de antes)
    expect(await funcaoDoAdjunto(api.banco, sb)).toEqual({ funcaoAdjuntoId: f1, propria: null, daUnidade: { id: gb, sigla: '2º GB' } });
    expect(await funcaoDoAdjunto(api.banco, secao)).toMatchObject({ funcaoAdjuntoId: f2, propria: f2 });
    // rodar de novo (o banco já sem a tabela antiga): não falha e não duplica nem muda
    await api.banco.exec(sql());
    expect(await linhas()).toHaveLength(2);
  });

  it('uma escolha que já está na tabela nova não é sobrescrita pela cópia', async () => {
    await api.banco.query('create table instrucao_config (id uuid not null unique default gen_random_uuid(), unidade_id uuid primary key references unidade (id), funcao_adjunto_id uuid references funcao (id))');
    await inserir(api.banco, 'instrucao_config', { unidade_id: gb, funcao_adjunto_id: f2 });
    await api.banco.exec(sql());
    expect((await linhas()).find((l) => l.unidade_id === gb)!.funcao_id).toBe(f1);
  });

  it('uma linha por unidade, e a função é de verdade (chave estrangeira)', async () => {
    await expect(inserir(api.banco, 'funcao_do_adjunto', { unidade_id: gb, funcao_id: f2 })).rejects.toThrow();
    await expect(inserir(api.banco, 'funcao_do_adjunto', { unidade_id: sb, funcao_id: '00000000-0000-4000-8000-00000000dead' })).rejects.toThrow();
  });

  it('a tabela nova tem a auditoria', async () => {
    expect((await api.banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'funcao_do_adjunto'")).rows).toHaveLength(1);
  });
});
