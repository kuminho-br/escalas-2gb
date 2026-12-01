import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.93.1, Tarefa 1: a competência perde "a própria árvore" (a hierarquia já faz isso) e ganha "inclui as unidades de baixo". Migra até a 0062, cria competências dos dois tipos e aplica a 0063. Dados fictícios (D7).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}

let banco: Banco;
let raiz: string;
let gb: string;
let sp: string;
let sict: string;
const colunas = async () => (await banco.query<{ c: string; nulo: string }>("select column_name as c, is_nullable as nulo from information_schema.columns where table_schema = current_schema() and table_name = 'competencia' order by 1")).rows;
const linhas = async () => (await banco.query<{ unidade_id: string; assunto: string; alcance_unidade_id: string; inclui_abaixo: boolean }>('select unidade_id, assunto, alcance_unidade_id, inclui_abaixo from competencia order by assunto, unidade_id')).rows;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0063');
  raiz = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  gb = await inserir(banco, 'unidade', { tipo: 'grupamento', sigla: 'GB-M63', nome: 'Grupamento M63', mae_id: raiz, desde: '2026-01-01' });
  sp = await inserir(banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SP-M63', nome: 'Seção de Pessoal M63', mae_id: gb, desde: '2026-01-01' });
  sict = await inserir(banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SICT-M63', nome: 'SICT M63', mae_id: gb, desde: '2026-01-01' });
  // as duas de unidade fixa (a SP e a SICT sobre o grupamento) e mais uma "própria árvore" fora da raiz, além das três da carga da raiz
  await inserir(banco, 'competencia', { unidade_id: sp, assunto: 'peculio', alcance: 'unidade_fixa', alcance_unidade_id: gb, desde: '2026-12-01' });
  await inserir(banco, 'competencia', { unidade_id: sict, assunto: 'instrucao', alcance: 'unidade_fixa', alcance_unidade_id: gb, desde: '2026-12-01' });
  await inserir(banco, 'competencia', { unidade_id: gb, assunto: 'escalas', alcance: 'propria_arvore', desde: '2026-12-01' });
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0063 (acesso somado)', () => {
  it('a 0063 apaga as competências da própria árvore (as da raiz e a outra), mantém as de unidade fixa com "inclui as de baixo", e roda duas vezes', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0063_acesso_somado.sql'), 'utf8');
    await banco.exec(sql);
    await banco.exec(sql);
    expect(sql).not.toMatch(/public\./);
    expect(await linhas()).toEqual([
      { unidade_id: sict, assunto: 'instrucao', alcance_unidade_id: gb, inclui_abaixo: true },
      { unidade_id: sp, assunto: 'peculio', alcance_unidade_id: gb, inclui_abaixo: true },
    ]);
  });

  it('a coluna alcance sai, e a unidade do alcance passa a ser obrigatória', async () => {
    const cols = await colunas();
    expect(cols.map((c) => c.c)).not.toContain('alcance');
    expect(cols.find((c) => c.c === 'alcance_unidade_id')!.nulo).toBe('NO');
    expect(cols.find((c) => c.c === 'inclui_abaixo')!.nulo).toBe('NO');
  });

  it('duas competências do mesmo assunto na mesma unidade, com alcances diferentes, convivem; o mesmo alcance com período sobreposto é recusado', async () => {
    const base = { unidade_id: sp, assunto: 'escalas', desde: '2026-12-01' };
    await inserir(banco, 'competencia', { ...base, alcance_unidade_id: gb });
    await inserir(banco, 'competencia', { ...base, alcance_unidade_id: sict });
    await expect(inserir(banco, 'competencia', { ...base, alcance_unidade_id: gb, desde: '2027-01-01' })).rejects.toThrow();
    // o mesmo alcance, fora do período, pode (o anterior termina antes)
    await banco.query("update competencia set ate = '2026-12-31' where unidade_id = $1 and assunto = 'escalas' and alcance_unidade_id = $2", [sp, gb]);
    await inserir(banco, 'competencia', { ...base, alcance_unidade_id: gb, desde: '2027-01-01' });
  });

  it('a tabela continua com a auditoria', async () => {
    const { rows } = await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'competencia'");
    expect(rows).toHaveLength(1);
  });
});
