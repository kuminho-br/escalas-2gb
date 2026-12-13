import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.161.1: as colunas de quem assina a escala. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const colunas = async (banco: Banco) => (await banco.query<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'escala' and table_schema = current_schema() and column_name like 'assinante%' order by 1")).rows.map((r) => r.column_name);
let banco: Banco;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0099');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0099: escala.assinante_id e assinante_funcao', () => {
  it('as colunas nascem depois da migração, e a segunda execução não apaga o que já estava (a guarda "só se não existe")', async () => {
    expect(await colunas(banco)).toEqual([]);
    await migrarAte(banco, '9999');
    expect(await colunas(banco)).toEqual(['assinante_funcao', 'assinante_id']);
    const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
    const posto = (await banco.query<{ id: string }>('select id from posto_grad limit 1')).rows[0]!.id;
    const militar = await inserir(banco, 'militar', { matricula: '109900-0', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
    const escala = await inserir(banco, 'escala', { unidade_id: unidade, nome: 'E', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos', assinante_id: militar, assinante_funcao: 'Comandante' });
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0099_escala_assinante.sql'), 'utf8'));
    expect((await banco.query('select assinante_id, assinante_funcao from escala where id = $1', [escala])).rows).toEqual([{ assinante_id: militar, assinante_funcao: 'Comandante' }]);
  });

  it('a função tem até 80 caracteres, sem espaços nas pontas e sem ficar vazia; apagar o militar deixa a escala sem assinante, e a função fica', async () => {
    const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
    const nova = (funcao: string | null) => inserir(banco, 'escala', { unidade_id: unidade, nome: `E${Math.random()}`, titulo: 'E', militares_doc: 'todos', dias_doc: 'todos', assinante_funcao: funcao });
    await expect(nova('x'.repeat(81))).rejects.toMatchObject({ code: '23514' });
    await expect(nova(' Comandante')).rejects.toMatchObject({ code: '23514' });
    await expect(nova('')).rejects.toMatchObject({ code: '23514' });
    await expect(nova('x'.repeat(80))).resolves.toBeDefined();
    const r = (await banco.query<{ id: string; assinante_id: string }>('select id, assinante_id from escala where assinante_id is not null')).rows[0]!;
    await banco.query('delete from militar where id = $1', [r.assinante_id]);
    expect((await banco.query('select assinante_id, assinante_funcao from escala where id = $1', [r.id])).rows).toEqual([{ assinante_id: null, assinante_funcao: 'Comandante' }]);
  });
});
