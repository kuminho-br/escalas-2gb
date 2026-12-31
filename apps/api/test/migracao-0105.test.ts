import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.192: os acúmulos das funções padrão. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const existe = async (banco: Banco) => (await banco.query('select 1 from information_schema.tables where table_name = $1 and table_schema = current_schema()', ['funcao_padrao_acumulo'])).rows.length > 0;
let banco: Banco;
const ids: Record<string, string> = {};
const MES = '2027-01-01';
const linhas = () => banco.query<{ ordem: number }>('select ordem from funcao_padrao_acumulo order by ordem');
const acumulo = (guarnicao: string, funcao: string, ordem: number) =>
  inserir(banco, 'funcao_padrao_acumulo', { escala_id: ids.escala, unidade_id: ids.unidade, mes: MES, militar_id: ids.militar, guarnicao_id: guarnicao, funcao_id: funcao, ordem });
const principal = () => inserir(banco, 'funcao_padrao', { escala_id: ids.escala, unidade_id: ids.unidade, mes: MES, militar_id: ids.militar, guarnicao_id: ids.guarnicao, funcao_id: ids.funcao });

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0105');
  ids.unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  const posto = (await banco.query<{ id: string }>('select id from posto_grad limit 1')).rows[0]!.id;
  ids.militar = await inserir(banco, 'militar', { matricula: '110100-5', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
  ids.escala = await inserir(banco, 'escala', { unidade_id: ids.unidade, nome: 'E', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos' });
  ids.funcao = await inserir(banco, 'funcao', { unidade_id: ids.unidade, nome: 'F' });
  ids.outraFuncao = await inserir(banco, 'funcao', { unidade_id: ids.unidade, nome: 'F2' });
  ids.guarnicao = await inserir(banco, 'guarnicao', { unidade_id: ids.unidade, nome: 'G' });
  ids.outraGuarnicao = await inserir(banco, 'guarnicao', { unidade_id: ids.unidade, nome: 'G2' });
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0105: funcao_padrao_acumulo', () => {
  it('cria a tabela, e a segunda execução do arquivo não muda nada', async () => {
    expect(await existe(banco)).toBe(false);
    await migrarAte(banco, '0137'); // 9.1.1: o banco de antes da 0137, onde a tabela do modelo ainda é `guarnicao`
    expect(await existe(banco)).toBe(true);
    await principal();
    await acumulo(ids.outraGuarnicao!, ids.funcao!, 1);
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0105_funcao_padrao_acumulo.sql'), 'utf8'));
    expect((await linhas()).rows).toEqual([{ ordem: 1 }]);
  });

  it('só existe com a principal, não se repete, e é auditado', async () => {
    await expect(acumulo(ids.outraGuarnicao!, ids.funcao!, 2)).rejects.toMatchObject({ code: '23505' });
    await expect(inserir(banco, 'funcao_padrao_acumulo', { escala_id: ids.escala, unidade_id: ids.unidade, mes: '2027-02-01', militar_id: ids.militar, guarnicao_id: ids.guarnicao, funcao_id: ids.funcao, ordem: 1 })).rejects.toMatchObject({ code: '23503' });
    const n = (await banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'funcao_padrao_acumulo'")).rows[0]!.n;
    expect(n).toBeGreaterThan(0);
  });

  it('o acúmulo tirado à mão é guardado enquanto a alocação existir', async () => {
    const servico = await inserir(banco, 'servico', { unidade_id: ids.unidade, nome: 'S', tipo: 'ordinario', cor: '#000000' });
    const turno = await inserir(banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
    await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [ids.escala, servico]);
    const alocacao = await inserir(banco, 'alocacao', { militar_id: ids.militar, escala_id: ids.escala, unidade_id: ids.unidade, servico_id: servico, turno_id: turno, data: '2027-01-04', origem: 'pre_escala' });
    const retirado = { alocacao_id: alocacao, guarnicao_id: ids.guarnicao, funcao_id: ids.funcao };
    await inserir(banco, 'alocacao_acumulo_retirado', retirado);
    await expect(inserir(banco, 'alocacao_acumulo_retirado', retirado)).rejects.toMatchObject({ code: '23505' });
    await banco.query('delete from alocacao where id = $1', [alocacao]);
    expect((await banco.query('select 1 from alocacao_acumulo_retirado')).rows).toEqual([]);
  });

  it('some com a principal, com a guarnição e com a função', async () => {
    await banco.query('delete from funcao_padrao where militar_id = $1', [ids.militar]);
    expect((await linhas()).rows).toEqual([]);
    await principal();
    await acumulo(ids.outraGuarnicao!, ids.funcao!, 1);
    await acumulo(ids.guarnicao!, ids.outraFuncao!, 2);
    await banco.query('delete from guarnicao where id = $1', [ids.outraGuarnicao]);
    expect((await linhas()).rows).toEqual([{ ordem: 2 }]);
    await banco.query('delete from funcao where id = $1', [ids.outraFuncao]);
    expect((await linhas()).rows).toEqual([]);
  });
});
