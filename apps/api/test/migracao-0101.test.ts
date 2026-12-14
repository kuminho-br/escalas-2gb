import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.182.1: a marca do mês salvo das funções padrão. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const existe = async (banco: Banco) => (await banco.query('select 1 from information_schema.tables where table_name = $1 and table_schema = current_schema()', ['funcao_padrao_mes'])).rows.length > 0;
let banco: Banco;
const ids: Record<string, string> = {};

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0101');
  // um banco "de antes": uma escala com padrões gravados em dois meses, e outra escala sem nenhum
  const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  const posto = (await banco.query<{ id: string }>('select id from posto_grad limit 1')).rows[0]!.id;
  ids.unidade = unidade;
  ids.militar = await inserir(banco, 'militar', { matricula: '110100-0', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
  ids.escala = await inserir(banco, 'escala', { unidade_id: unidade, nome: 'E', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos' });
  ids.vazia = await inserir(banco, 'escala', { unidade_id: unidade, nome: 'V', titulo: 'V', militares_doc: 'todos', dias_doc: 'todos' });
  ids.funcao = await inserir(banco, 'funcao', { unidade_id: unidade, nome: 'F' });
  ids.guarnicao = await inserir(banco, 'guarnicao', { unidade_id: unidade, nome: 'G' });
  for (const mes of ['2027-01-01', '2027-03-01']) await inserir(banco, 'funcao_padrao', { escala_id: ids.escala, unidade_id: unidade, mes, militar_id: ids.militar, guarnicao_id: ids.guarnicao, funcao_id: ids.funcao });
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0101: funcao_padrao_mes', () => {
  it('a migração marca os meses que já têm padrões, e só eles; a segunda execução não muda nada', async () => {
    expect(await existe(banco)).toBe(false);
    await migrarAte(banco, '9999');
    const marcas = () => banco.query<{ escala_id: string; mes: string; salvo_por: string | null }>("select escala_id, to_char(mes, 'YYYY-MM-DD') as mes, salvo_por from funcao_padrao_mes order by mes");
    expect((await marcas()).rows).toEqual([
      { escala_id: ids.escala, mes: '2027-01-01', salvo_por: null },
      { escala_id: ids.escala, mes: '2027-03-01', salvo_por: null },
    ]);
    // o arquivo roda de novo sem erro e sem duplicar; um mês esvaziado e salvo (marca sem linhas) não é desmarcado
    await banco.query('delete from funcao_padrao where mes = $1::date', ['2027-03-01']);
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0101_funcao_padrao_mes.sql'), 'utf8'));
    expect((await marcas()).rows).toHaveLength(2);
  });

  it('o mês tem de ser o dia 1, a chave é escala, unidade e mês, e apagar a escala apaga a marca (cascata)', async () => {
    await expect(inserir(banco, 'funcao_padrao_mes', { escala_id: ids.vazia, unidade_id: ids.unidade, mes: '2027-02-15' })).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(banco, 'funcao_padrao_mes', { escala_id: ids.escala, unidade_id: ids.unidade, mes: '2027-01-01' })).rejects.toMatchObject({ code: '23505' });
    await inserir(banco, 'funcao_padrao_mes', { escala_id: ids.vazia, unidade_id: ids.unidade, mes: '2027-02-01' });
    await banco.query('delete from escala where id = $1', [ids.vazia]);
    expect((await banco.query('select 1 from funcao_padrao_mes where escala_id = $1', [ids.vazia])).rows).toEqual([]);
  });

  it('a marca é auditada', async () => {
    const n = (await banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'funcao_padrao_mes'")).rows[0]!.n;
    expect(n).toBeGreaterThan(0);
  });
});
