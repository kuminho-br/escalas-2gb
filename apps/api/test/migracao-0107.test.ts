import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.204: as fotos da aplicação da instrução. Um banco só (a memória da máquina de teste é curta).
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;
let arquivo: string;
let foto: string;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0107');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0107: a foto da aplicação', () => {
  it('cria a tabela com a auditoria, e a segunda execução do arquivo não muda nada', async () => {
    await migrarAte(banco, '9999');
    const unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
    arquivo = await inserir(banco, 'arquivo', { unidade_id: unidade, nome: 'f.jpg', tipo: 'image/jpeg', tamanho: 3, conteudo: new Uint8Array([1, 2, 3]) });
    foto = await inserir(banco, 'instrucao_foto', { arquivo_id: arquivo });
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0107_foto_da_aplicacao.sql'), 'utf8'));
    expect((await banco.query('select 1 from instrucao_foto')).rows).toHaveLength(1);
    expect((await banco.query<{ t: string }>("select tgrelid::regclass::text as t from pg_trigger where tgname = 'auditoria_registro' and tgrelid = 'instrucao_foto'::regclass")).rows).toHaveLength(1);
  });

  it('a foto tem o arquivo ou a data em que foi apagada, nunca os dois nem nenhum', async () => {
    await expect(banco.query('update instrucao_foto set apagada_em = now() where id = $1', [foto])).rejects.toMatchObject({ code: '23514' });
    await expect(banco.query('update instrucao_foto set arquivo_id = null where id = $1', [foto])).rejects.toMatchObject({ code: '23514' });
    await banco.query('update instrucao_foto set arquivo_id = null, apagada_em = now() where id = $1', [foto]);
    await banco.query('delete from arquivo where id = $1', [arquivo]);
    expect((await banco.query('select 1 from instrucao_foto')).rows).toHaveLength(1);
  });
});
