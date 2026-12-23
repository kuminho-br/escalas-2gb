import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.292, Task 2: `ese_exportacao.dia` (nula = a exportação cobriu o mês inteiro), com a restrição de que o dia é do mês da exportação. Dados fictícios.
let api: ApiDeTeste;
let escala: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0125_exportacao_do_ese_por_dia.sql'), 'utf8');
const exportacao = (mes: string, dia: string | null) =>
  inserir(api.banco, 'ese_exportacao', { escala_id: escala, unidade_id: api.ids.secao, mes, tipo: 'completa', estado_da_escala: 'previa', feita_por: api.usuarios.escalante, incluir: 1, tirar: 0, dia, ate: dia });  // 6.302: a 0129 exige `ate` junto com `dia`

beforeAll(async () => {
  api = await montarApi();
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Migração 0125' })).json() as { id: string }).id;
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0125 (a exportação para o ESE guarda o dia)', () => {
  it('a coluna existe e a linha sem dia é a do mês inteiro', async () => {
    expect((await api.banco.query("select 1 from information_schema.columns where table_name = 'ese_exportacao' and column_name = 'dia'")).rows).toHaveLength(1);
    const id = await exportacao('2027-01-01', null);
    expect((await api.banco.query<{ dia: string | null }>('select dia::text as dia from ese_exportacao where id = $1', [id])).rows[0]!.dia).toBeNull();
  });

  it('aceita um dia do mês da exportação e recusa o de outro mês', async () => {
    const id = await exportacao('2027-01-01', '2027-01-05');
    expect((await api.banco.query<{ dia: string }>("select to_char(dia, 'YYYY-MM-DD') as dia from ese_exportacao where id = $1", [id])).rows[0]!.dia).toBe('2027-01-05');
    await expect(exportacao('2027-01-01', '2027-02-01')).rejects.toThrow(/ese_exportacao_dia_no_mes/);
    await expect(exportacao('2027-01-01', '2026-12-31')).rejects.toThrow(/ese_exportacao_dia_no_mes/);
  });

  it('rodar de novo o arquivo não falha nem muda nada (a restrição não duplica)', async () => {
    await api.banco.exec(sql());
    await api.banco.exec(sql());
    expect((await api.banco.query("select 1 from pg_constraint where conname = 'ese_exportacao_dia_no_mes'")).rows).toHaveLength(1);
    expect((await api.banco.query('select 1 from ese_exportacao where dia is not null')).rows.length).toBeGreaterThan(0);
  });

  it('as exportações de antes (sem a coluna) ficam com dia nulo: o mês inteiro', async () => {
    // o banco de antes da 0125: tira a restrição e a coluna, grava uma linha antiga e reaplica o arquivo
    await api.banco.query('alter table ese_exportacao drop constraint ese_exportacao_dia_no_mes');
    await api.banco.query('alter table ese_exportacao drop column dia');
    const { rows } = await api.banco.query<{ id: string }>(
      "insert into ese_exportacao (escala_id, unidade_id, mes, tipo, estado_da_escala, feita_por, incluir, tirar) values ($1, $2, '2027-03-01', 'completa', 'previa', $3, 1, 0) returning id",
      [escala, api.ids.secao, api.usuarios.escalante],
    );
    await api.banco.exec(sql());
    expect((await api.banco.query<{ dia: string | null }>('select dia::text as dia from ese_exportacao where id = $1', [rows[0]!.id])).rows[0]!.dia).toBeNull();
  });
});
