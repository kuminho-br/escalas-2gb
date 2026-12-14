import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.193: a reserva das funções padrão. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;
const ids: Record<string, string> = {};
const reservas = async () => (await banco.query<{ r: string | null }>('select reserva_militar_id as r from funcao_padrao')).rows.map((x) => x.r);

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0106');
  ids.unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  const posto = (await banco.query<{ id: string }>('select id from posto_grad limit 1')).rows[0]!.id;
  ids.militar = await inserir(banco, 'militar', { matricula: '110100-6', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
  ids.reserva = await inserir(banco, 'militar', { matricula: '110101-6', posto_grad_id: posto, nome_guerra: 'RESERVA', de_teste: true });
  ids.escala = await inserir(banco, 'escala', { unidade_id: ids.unidade, nome: 'E', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos' });
  ids.funcao = await inserir(banco, 'funcao', { unidade_id: ids.unidade, nome: 'F' });
  ids.guarnicao = await inserir(banco, 'guarnicao', { unidade_id: ids.unidade, nome: 'G' });
  await inserir(banco, 'funcao_padrao', { escala_id: ids.escala, unidade_id: ids.unidade, mes: '2027-01-01', militar_id: ids.militar, guarnicao_id: ids.guarnicao, funcao_id: ids.funcao });
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0106: a reserva do funcao_padrao', () => {
  it('cria a coluna vazia, e a segunda execução do arquivo não muda nada', async () => {
    await migrarAte(banco, '9999');
    expect(await reservas()).toEqual([null]);
    await banco.query('update funcao_padrao set reserva_militar_id = $1', [ids.reserva]);
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0106_funcao_padrao_reserva.sql'), 'utf8'));
    expect(await reservas()).toEqual([ids.reserva]);
  });

  it('a reserva não é a própria pessoa e some quando ela é apagada', async () => {
    await expect(banco.query('update funcao_padrao set reserva_militar_id = militar_id')).rejects.toMatchObject({ code: '23514' });
    await banco.query('delete from militar where id = $1', [ids.reserva]);
    expect(await reservas()).toEqual([null]);
  });
});
