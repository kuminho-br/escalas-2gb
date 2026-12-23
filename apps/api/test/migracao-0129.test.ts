import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.302: `ese_exportacao.ate` (o último dia do recorte; `dia` é o primeiro). Nula = o mês inteiro. Dados fictícios.
let api: ApiDeTeste;
let escala: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0129_exportacao_do_ese_por_intervalo.sql'), 'utf8');
const exportacao = (mes: string, dia: string | null, ate: string | null) =>
  inserir(api.banco, 'ese_exportacao', { escala_id: escala, unidade_id: api.ids.secao, mes, tipo: 'completa', estado_da_escala: 'previa', feita_por: api.usuarios.escalante, incluir: 1, tirar: 0, dia, ate });
const ateDe = async (id: string) => (await api.banco.query<{ ate: string | null }>("select to_char(ate, 'YYYY-MM-DD') as ate from ese_exportacao where id = $1", [id])).rows[0]!.ate;

beforeAll(async () => {
  api = await montarApi();
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Migração 0129' })).json() as { id: string }).id;
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0129 (a exportação para o ESE guarda o último dia)', () => {
  it('o mês inteiro fica sem dia e sem ate; um intervalo guarda os dois', async () => {
    expect(await ateDe(await exportacao('2027-01-01', null, null))).toBeNull();
    expect(await ateDe(await exportacao('2027-01-01', '2027-01-05', '2027-01-12'))).toBe('2027-01-12');
    expect(await ateDe(await exportacao('2027-01-01', '2027-01-05', '2027-01-05'))).toBe('2027-01-05');
  });

  it('recusa ate sem dia, dia sem ate, ate antes de dia e ate fora do mês', async () => {
    await expect(exportacao('2027-01-01', null, '2027-01-05')).rejects.toThrow(/ese_exportacao_intervalo/);
    await expect(exportacao('2027-01-01', '2027-01-05', null)).rejects.toThrow(/ese_exportacao_intervalo/);
    await expect(exportacao('2027-01-01', '2027-01-10', '2027-01-09')).rejects.toThrow(/ese_exportacao_intervalo/);
    await expect(exportacao('2027-01-01', '2027-01-30', '2027-02-02')).rejects.toThrow(/ese_exportacao_intervalo/);
  });

  it('rodar o arquivo de novo não falha nem duplica a restrição', async () => {
    await api.banco.exec(sql());
    await api.banco.exec(sql());
    expect((await api.banco.query("select 1 from pg_constraint where conname = 'ese_exportacao_intervalo'")).rows).toHaveLength(1);
  });

  it('a exportação de um dia só de antes (sem a coluna) fica com ate = dia', async () => {
    // o banco de antes da 0129: tira a restrição e a coluna, grava uma linha antiga (só com dia) e reaplica o arquivo
    await api.banco.query('alter table ese_exportacao drop constraint ese_exportacao_intervalo');
    await api.banco.query('alter table ese_exportacao drop column ate');
    const { rows } = await api.banco.query<{ id: string }>(
      "insert into ese_exportacao (escala_id, unidade_id, mes, tipo, dia, estado_da_escala, feita_por, incluir, tirar) values ($1, $2, '2027-03-01', 'completa', '2027-03-07', 'previa', $3, 1, 0) returning id",
      [escala, api.ids.secao, api.usuarios.escalante],
    );
    const mesInteiro = await api.banco.query<{ id: string }>(
      "insert into ese_exportacao (escala_id, unidade_id, mes, tipo, estado_da_escala, feita_por, incluir, tirar) values ($1, $2, '2027-03-01', 'completa', 'previa', $3, 1, 0) returning id",
      [escala, api.ids.secao, api.usuarios.escalante],
    );
    await api.banco.exec(sql());
    expect(await ateDe(rows[0]!.id)).toBe('2027-03-07');
    expect(await ateDe(mesInteiro.rows[0]!.id)).toBeNull();
  });
});
