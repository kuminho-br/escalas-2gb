import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.312: a 0133 apaga a tabela `funcao_do_adjunto` (0122): o código já não a lê. O banco vai até a 0132 (o esquema de hoje no real), e o arquivo roda por cima.
let banco: Banco;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0133_funcao_do_adjunto_sai.sql'), 'utf8');
const existe = async () => (await banco.query<{ r: string | null }>("select to_regclass('funcao_do_adjunto') as r")).rows[0]!.r !== null;

beforeAll(async () => {
  banco = await bancoDeTesteAte('0133');
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0133 (a função do adjunto sai)', () => {
  it('antes dela a tabela existe, com a escolha de uma unidade; depois não existe, e rodar de novo não falha', async () => {
    const gb = (await banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
    const funcao = await inserir(banco, 'funcao', { unidade_id: gb, nome: 'Graduado de dia' });
    await inserir(banco, 'funcao_do_adjunto', { unidade_id: gb, funcao_id: funcao });
    expect(await existe()).toBe(true);
    await banco.exec(sql());
    expect(await existe()).toBe(false);
    await banco.exec(sql());
    expect(await existe()).toBe(false);
  });

  it('a função que a unidade escolhera continua no cadastro de funções: só a escolha vai embora', async () => {
    expect((await banco.query("select 1 from funcao where nome = 'Graduado de dia'")).rows).toHaveLength(1);
  });

  it('o banco completo (todas as migrações) não tem a tabela', async () => {
    const completo = await bancoDeTesteAte('9999');
    try {
      expect((await completo.query<{ r: string | null }>("select to_regclass('funcao_do_adjunto') as r")).rows[0]!.r).toBeNull();
    } finally {
      await completo.fechar();
    }
  });
});
