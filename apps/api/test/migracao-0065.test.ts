import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ASSUNTOS_DA_CONFIGURACAO } from 'contratos';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrarReal as migrar, inserir } from './banco-teste.ts';

// 6.98.2, Tarefa 1: a tabela `trava`. Dados fictícios (D7).
let banco: Banco;
let gb: string;
let secao: string;
let usuario: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0065_trava.sql'), 'utf8');
const nova = (extra: Record<string, unknown> = {}) => inserir(banco, 'trava', { assunto: 'servicos', unidade_id: gb, marcada_por: usuario, ...extra });

beforeAll(async () => {
  banco = await bancoPglite();
  await migrar(banco);
  gb = (await banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
  secao = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  const sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = await inserir(banco, 'militar', { matricula: '100650-1', posto_grad_id: sd, nome_guerra: 'M65' });
  usuario = await inserir(banco, 'usuario', { nome: 'Fulano de Teste M65', email: 'm65@exemplo.test', militar_id: militar });
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0065 (trava)', () => {
  it('roda duas vezes sem falhar e não usa o prefixo do esquema (vale para o real e para o espelho)', async () => {
    expect(sql()).not.toMatch(/public\./);
    await banco.exec(sql());
    await banco.exec(sql());
    const { rows } = await banco.query("select 1 from information_schema.tables where table_schema = current_schema() and table_name = 'trava'");
    expect(rows).toHaveLength(1);
  });

  it('o assunto é um dos doze do catálogo', async () => {
    for (const a of ASSUNTOS_DA_CONFIGURACAO) await nova({ assunto: a, unidade_id: secao });
    await expect(nova({ assunto: 'cozinha' })).rejects.toThrow();
  });

  it('a segunda trava ativa do mesmo assunto na mesma unidade é recusada; outra unidade, outro assunto e a retirada não', async () => {
    await nova();
    await expect(nova()).rejects.toThrow();
    await nova({ assunto: 'equipes' });
    await nova({ unidade_id: (await banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id });
    await banco.query("update trava set retirada_por = $1, retirada_em = now() where assunto = 'servicos' and unidade_id = $2", [usuario, gb]);
    await nova();
  });

  it('retirada_por e retirada_em vêm juntos', async () => {
    await expect(nova({ assunto: 'ajuda', retirada_por: usuario })).rejects.toThrow();
  });

  it('a tabela tem a auditoria', async () => {
    const { rows } = await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'trava'");
    expect(rows).toHaveLength(1);
  });
});
