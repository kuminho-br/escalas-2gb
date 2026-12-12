import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.177: a migração que troca a chave do código de acesso do militar para o pedido. Dados fictícios (D7).
const ARQUIVO = '0096_codigo_de_acesso_por_pedido.sql';
const sql = () => readFileSync(join(PASTA_MIGRACOES, ARQUIVO), 'utf8');

/** Um banco com todas as migrações até a 0095: a 0096 ainda não rodou, e o código fica gravado como a 0051 deixava (um por militar). */
async function bancoAte0095(): Promise<Banco> {
  const banco = await bancoPglite();
  const ate = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0096')) copyFileSync(join(PASTA_MIGRACOES, f), join(ate, f));
  await migrar(banco, ate);
  return banco;
}
async function cenario(banco: Banco) {
  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = await inserir(banco, 'militar', { matricula: '107901-1', posto_grad_id: posto, nome_guerra: 'MIGRACAO' });
  const pedido = (situacao = 'enviado') => inserir(banco, 'pedido_de_codigo', { email_resumo: 'x', militar_id: militar, situacao });
  return { militar, pedido };
}
const linhas = async (banco: Banco, militar: string) =>
  (await banco.query<{ pedido_id: string; codigo_resumo: string; vale_ate: Date; tentativas: number }>('select pedido_id, codigo_resumo, vale_ate, tentativas from codigo_de_acesso where militar_id = $1 order by vale_ate', [militar])).rows;

describe('a migração 0096 (codigo_de_acesso por pedido)', () => {
  it('antes dela, um militar tem um só código (a chave da 0051)', async () => {
    const banco = await bancoAte0095();
    const { militar, pedido } = await cenario(banco);
    await banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate) values ($1, $2, 'a', now())", [militar, await pedido()]);
    await expect(banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate) values ($1, $2, 'b', now())", [militar, await pedido()])).rejects.toThrow();
    await banco.fechar();
  });

  // Review Focus 4
  it('o código de 24 h gravado antes dela continua valendo até o vale_ate dele, com o contador, e um pedido novo convive com ele', async () => {
    const banco = await bancoAte0095();
    const { militar, pedido } = await cenario(banco);
    const antigo = await pedido();
    await banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate, tentativas) values ($1, $2, 'antigo', now() + interval '23 hours', 2)", [militar, antigo]);
    const antes = await linhas(banco, militar);
    await migrar(banco);
    const depois = await linhas(banco, militar);
    // a linha não muda, só a chave: o mesmo resumo, o mesmo prazo e o mesmo contador
    expect(depois).toEqual(antes);
    expect((await banco.query<{ vale: boolean }>('select vale_ate >= now() as vale from codigo_de_acesso where militar_id = $1', [militar])).rows[0]!.vale).toBe(true);
    // e o código novo (de 7 dias) entra ao lado dele
    await banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate, tentativas) values ($1, $2, 'novo', now() + interval '7 days', 2)", [militar, await pedido()]);
    expect((await linhas(banco, militar)).map((l) => l.codigo_resumo)).toEqual(['antigo', 'novo']);
    await banco.fechar();
  });

  it('a 0096 roda duas vezes no mesmo banco, sem "public." no texto', async () => {
    const banco = await bancoAte0095();
    const { militar, pedido } = await cenario(banco);
    await banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate) values ($1, $2, 'a', now() + interval '1 hour')", [militar, await pedido()]);
    await banco.exec(sql());
    await banco.exec(sql());
    expect(sql()).not.toMatch(/public\./i);
    expect(await linhas(banco, militar)).toHaveLength(1);
    await banco.fechar();
  });

  it('depois dela a chave é o pedido: o mesmo pedido não tem dois códigos; o militar fica indexado; a chave por militar saiu', async () => {
    const banco = await bancoAte0095();
    await migrar(banco);
    const { militar, pedido } = await cenario(banco);
    const p = await pedido();
    await banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate) values ($1, $2, 'a', now())", [militar, p]);
    await expect(banco.query("insert into codigo_de_acesso (militar_id, pedido_id, codigo_resumo, vale_ate) values ($1, $2, 'b', now())", [militar, p])).rejects.toThrow();
    const chave = (await banco.query<{ coluna: string }>(
      `select a.attname as coluna from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
        where c.conrelid = 'codigo_de_acesso'::regclass and c.contype = 'p'`,
    )).rows.map((r) => r.coluna);
    expect(chave).toEqual(['pedido_id']);
    const indices = (await banco.query<{ indexname: string }>("select indexname from pg_indexes where tablename = 'codigo_de_acesso'")).rows.map((i) => i.indexname);
    expect(indices).toContain('codigo_de_acesso_do_militar');
    // a chave estrangeira do militar continua: apagá-lo apaga os códigos dele
    await banco.query('delete from militar where id = $1', [militar]);
    expect(await linhas(banco, militar)).toHaveLength(0);
    await banco.fechar();
  });
});
