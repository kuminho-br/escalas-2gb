import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrarReal as migrar, inserir } from './banco-teste.ts';

// 6.98.1, Tarefa 2: a posição do Pronto vai de 1 a 8 e a tabela `equipe_desligada` guarda o desligamento de uma equipe herdada, por unidade. Dados fictícios (D7).
let banco: Banco;
let raiz: string;
let secao: string;
let alfa: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0064_ciclo_do_pronto.sql'), 'utf8');

beforeAll(async () => {
  banco = await bancoPglite();
  await migrar(banco);
  raiz = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  secao = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  alfa = (await banco.query<{ id: string }>("select e.id from equipe e where e.unidade_id = $1 and lower(e.nome) = 'alfa'", [raiz])).rows[0]!.id;
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0064 (ciclo do Pronto)', () => {
  it('roda duas vezes sem falhar e não usa o prefixo do esquema (vale para o real e para o espelho)', async () => {
    expect(sql()).not.toMatch(/public\./);
    await banco.exec(sql());
    await banco.exec(sql());
    const { rows } = await banco.query("select 1 from information_schema.tables where table_schema = current_schema() and table_name = 'equipe_desligada'");
    expect(rows).toHaveLength(1);
  });

  it('a posição do Pronto vai de 1 a 8: a 5ª cabe, a 9ª e a posição numa equipe que não é do Pronto não', async () => {
    await inserir(banco, 'equipe', { unidade_id: secao, nome: 'Echo M64', tipo: 'pronto', posicao_ciclo: 5 });
    await inserir(banco, 'equipe', { unidade_id: secao, nome: 'Hotel M64', tipo: 'pronto', posicao_ciclo: 8 });
    await expect(inserir(banco, 'equipe', { unidade_id: secao, nome: 'Nona M64', tipo: 'pronto', posicao_ciclo: 9 })).rejects.toThrow();
    await expect(inserir(banco, 'equipe', { unidade_id: secao, nome: 'Zero M64', tipo: 'pronto', posicao_ciclo: 0 })).rejects.toThrow();
    await expect(inserir(banco, 'equipe', { unidade_id: secao, nome: 'Adm M64', tipo: 'adm', posicao_ciclo: 5 })).rejects.toThrow();
  });

  it('o desligamento começa no dia 1, termina depois do começo e é um só aberto por equipe e unidade', async () => {
    const base = { equipe_id: alfa, unidade_id: secao, desde: '2026-12-01' };
    await expect(inserir(banco, 'equipe_desligada', { ...base, desde: '2026-12-15' })).rejects.toThrow();
    await expect(inserir(banco, 'equipe_desligada', { ...base, ate: '2026-12-01' })).rejects.toThrow();
    await inserir(banco, 'equipe_desligada', base);
    await expect(inserir(banco, 'equipe_desligada', { ...base, desde: '2027-01-01' })).rejects.toThrow();
    // fechado o período, abre outro; e outra unidade desliga a mesma equipe à parte
    await banco.query("update equipe_desligada set ate = '2027-02-01' where equipe_id = $1 and unidade_id = $2", [alfa, secao]);
    await inserir(banco, 'equipe_desligada', { ...base, desde: '2027-03-01' });
    await inserir(banco, 'equipe_desligada', { equipe_id: alfa, unidade_id: raiz, desde: '2026-12-01' });
  });

  it('apagar a equipe apaga os desligamentos dela', async () => {
    const outra = await inserir(banco, 'equipe', { unidade_id: raiz, nome: 'Echo M64 raiz', tipo: 'pronto', posicao_ciclo: 6 });
    await inserir(banco, 'equipe_desligada', { equipe_id: outra, unidade_id: secao, desde: '2026-12-01' });
    await banco.query('delete from equipe where id = $1', [outra]);
    expect((await banco.query('select 1 from equipe_desligada where equipe_id = $1', [outra])).rows).toHaveLength(0);
  });

  it('a tabela tem a auditoria', async () => {
    const { rows } = await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'equipe_desligada'");
    expect(rows).toHaveLength(1);
  });
});
