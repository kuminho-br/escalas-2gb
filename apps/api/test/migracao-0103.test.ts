import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTeste } from './banco-teste.ts';

// 6.186.1, Tarefa 4: não há mais coleta do voluntariado, e a tabela dela sai.
let banco: Banco;
beforeAll(async () => {
  banco = await bancoDeTeste();
});
afterAll(async () => {
  await banco.fechar();
});

const existe = async () => (await banco.query<{ t: string | null }>("select to_regclass('voluntariado_coleta')::text as t")).rows[0]!.t !== null;

describe('migração 0103: o fim da coleta do voluntariado', () => {
  it('a tabela da coleta não existe mais, e o voluntariado e o lançamento continuam', async () => {
    expect(await existe()).toBe(false);
    for (const tabela of ['disponibilidade', 'voluntariado_lancamento']) {
      expect((await banco.query(`select 1 from ${tabela} limit 1`)).rows).toEqual([]);
    }
  });

  it('rodar de novo não dá erro', async () => {
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0103_fim_da_coleta.sql'), 'utf8'));
    expect(await existe()).toBe(false);
  });
});
