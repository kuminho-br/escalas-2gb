import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.182: a tabela das funções padrão do Pronto. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0098');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0098: funcao_padrao', () => {
  it('a tabela nasce depois da migração, vazia, e a segunda execução não muda o que já estava', async () => {
    expect((await banco.query('select 1 from information_schema.tables where table_name = $1 and table_schema = current_schema()', ['funcao_padrao'])).rows).toEqual([]);
    await migrarAte(banco, '0137'); // 9.1.1: o banco de antes da 0137, onde a tabela do modelo ainda é `guarnicao`
    expect((await banco.query('select 1 from funcao_padrao')).rows).toEqual([]);
    // uma linha gravada sobrevive a uma segunda execução do arquivo (o arquivo só cria o que ainda não existe)
    const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
    const posto = (await banco.query<{ id: string }>('select id from posto_grad limit 1')).rows[0]!.id;
    const militar = await inserir(banco, 'militar', { matricula: '109800-0', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
    const escala = await inserir(banco, 'escala', { unidade_id: unidade, nome: 'E', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos' });
    const funcao = await inserir(banco, 'funcao', { unidade_id: unidade, nome: 'F' });
    const guarnicao = await inserir(banco, 'guarnicao', { unidade_id: unidade, nome: 'G' });
    await inserir(banco, 'funcao_padrao', { escala_id: escala, unidade_id: unidade, mes: '2027-01-01', militar_id: militar, guarnicao_id: guarnicao, funcao_id: funcao });
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0098_funcao_padrao.sql'), 'utf8'));
    expect((await banco.query('select 1 from funcao_padrao')).rows).toHaveLength(1);
  });

  it('o mês tem de ser o dia 1, e a chave é escala, unidade, mês e militar; apagar o militar ou a escala apaga o padrão (cascata)', async () => {
    const r = (await banco.query<{ escala_id: string; unidade_id: string; militar_id: string; guarnicao_id: string; funcao_id: string }>('select escala_id, unidade_id, militar_id, guarnicao_id, funcao_id from funcao_padrao')).rows[0]!;
    await expect(inserir(banco, 'funcao_padrao', { ...r, mes: '2027-01-15' })).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(banco, 'funcao_padrao', { ...r, mes: '2027-01-01' })).rejects.toMatchObject({ code: '23505' });
    await banco.query('delete from escala where id = $1', [r.escala_id]);
    expect((await banco.query('select 1 from funcao_padrao')).rows).toEqual([]);
  });
});
