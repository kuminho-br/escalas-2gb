import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { migrarReal as migrar } from './banco-teste.ts';

// 6.214: a tabela do medidor de tráfego. Um banco só (a memória da máquina de teste é curta). Nenhum dado pessoal.
let banco: Banco;
beforeAll(async () => {
  banco = await bancoPglite();
  await migrar(banco);
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0110: o tráfego por rota e por dia', () => {
  it('cria a tabela com a chave (dia, rota, método), sem auditoria, e a segunda execução não mexe nos números', async () => {
    const colunas = (await banco.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'trafego_por_rota' order by ordinal_position")).rows.map((r) => r.column_name);
    expect(colunas).toEqual(['dia', 'rota', 'metodo', 'chamadas', 'consultas', 'linhas', 'bytes_lidos', 'bytes_enviados']);
    expect((await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'trafego_por_rota'")).rows).toHaveLength(0);
    await banco.query("insert into trafego_por_rota (dia, rota, metodo, chamadas) values ('2027-03-10', '/api/x/:id', 'GET', 5)");
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0110_trafego_por_rota.sql'), 'utf8'));
    expect((await banco.query<{ chamadas: string }>('select chamadas from trafego_por_rota')).rows.map((r) => Number(r.chamadas))).toEqual([5]);
    await expect(banco.query("insert into trafego_por_rota (dia, rota, metodo) values ('2027-03-10', '/api/x/:id', 'GET')")).rejects.toThrow();
  });
});
