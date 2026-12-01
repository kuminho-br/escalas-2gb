import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.93, Tarefa 3: a tabela das competências e a carga que reproduz o acesso de hoje. Dados fictícios (D7). Roda só até a 0062 (a 0063, da 6.93.1, muda a tabela: o teste dela é migracao-0063).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const idDe = async (banco: Banco, sigla: string) => (await banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;
const api = {} as { banco: Banco; ids: { raiz: string; gb: string; secao: string }; fechar: () => Promise<void> };
beforeAll(async () => {
  const banco = await bancoPglite();
  await migrarAte(banco, '0063');
  Object.assign(api, { banco, ids: { raiz: await idDe(banco, 'CBMPE'), gb: await idDe(banco, '2º GB'), secao: await idDe(banco, '1ª SB') }, fechar: () => banco.fechar() });
});
afterAll(async () => {
  await api.fechar();
});

type Linha = { assunto: string; alcance: string; alcance_unidade_id: string | null; desde: string };
const daRaiz = async () => (await api.banco.query<Linha>("select assunto, alcance, alcance_unidade_id, to_char(desde, 'YYYY-MM-DD') as desde from competencia where unidade_id = $1 order by assunto", [api.ids.raiz])).rows;

describe('a migração 0061 (competencia)', () => {
  it('a 0061 roda duas vezes e põe os três assuntos na raiz, com alcance da própria árvore', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0061_competencias.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    expect(sql).not.toMatch(/public\./);
    expect(await daRaiz()).toEqual([
      { assunto: 'escalas', alcance: 'propria_arvore', alcance_unidade_id: null, desde: '2026-01-01' },
      { assunto: 'instrucao', alcance: 'propria_arvore', alcance_unidade_id: null, desde: '2026-01-01' },
      { assunto: 'peculio', alcance: 'propria_arvore', alcance_unidade_id: null, desde: '2026-01-01' },
    ]);
    // a carga não mexe em nenhuma outra unidade
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from competencia')).rows[0]!.n).toBe(3);
  });

  it('o assunto e o alcance são do catálogo, e a unidade fixa vai com o alcance fixo (e só com ele)', async () => {
    const base = { unidade_id: api.ids.secao, assunto: 'peculio', desde: '2026-02-01' };
    await expect(inserir(api.banco, 'competencia', { ...base, assunto: 'cozinha', alcance: 'propria_arvore' })).rejects.toThrow();
    await expect(inserir(api.banco, 'competencia', { ...base, alcance: 'todo_mundo' })).rejects.toThrow();
    await expect(inserir(api.banco, 'competencia', { ...base, alcance: 'unidade_fixa' })).rejects.toThrow();
    await expect(inserir(api.banco, 'competencia', { ...base, alcance: 'propria_arvore', alcance_unidade_id: api.ids.gb })).rejects.toThrow();
    await expect(inserir(api.banco, 'competencia', { ...base, alcance: 'propria_arvore', ate: '2026-01-31' })).rejects.toThrow();
  });

  it('dois períodos que se sobrepõem, do mesmo assunto na mesma unidade, são recusados; unidades e assuntos diferentes podem', async () => {
    const um = { unidade_id: api.ids.secao, assunto: 'instrucao', alcance: 'propria_arvore', desde: '2026-03-01', ate: '2026-03-31' };
    await inserir(api.banco, 'competencia', um);
    await expect(inserir(api.banco, 'competencia', { ...um, desde: '2026-03-31', ate: null })).rejects.toThrow();
    await inserir(api.banco, 'competencia', { ...um, desde: '2026-04-01', ate: null });
    await inserir(api.banco, 'competencia', { ...um, assunto: 'escalas', desde: '2026-03-01' });
    await inserir(api.banco, 'competencia', { ...um, unidade_id: api.ids.gb, desde: '2026-03-01' });
  });

  it('a tabela tem a auditoria, no padrão das outras', async () => {
    const { rows } = await api.banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'competencia'");
    expect(rows).toHaveLength(1);
  });
});
