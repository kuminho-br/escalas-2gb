import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { apagarMilitar } from '../src/cadastros/apagar-militar.ts';
import { inserir, migrarReal } from './banco-teste.ts';

// 6.102.5, Tarefa 1: as tabelas das publicações (0072). Dados fictícios (D7).
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0072_publicacao.sql'), 'utf8');
let banco: Banco;
let sb: string;
let sd: string;
let seq = 0;
async function pessoa(nome: string) {
  seq++;
  const militar = await inserir(banco, 'militar', { matricula: `1008${String(seq).padStart(2, '0')}-1`, posto_grad_id: sd, nome_guerra: nome });
  const usuario = await inserir(banco, 'usuario', { nome, email: `${nome.toLowerCase()}@exemplo.test`, militar_id: militar });
  return { militar, usuario };
}
let enderecos = 0;
const publicacao = (autor: string, extra: Record<string, unknown> = {}) =>
  inserir(banco, 'publicacao', { unidade_id: sb, autor_id: autor, titulo: 'Operação', resumo: 'Resumo', texto: 'Texto', endereco: `p-${++enderecos}`, ...extra });
const arquivo = (autor: string) => inserir(banco, 'arquivo', { unidade_id: sb, nome: 'ordem.pdf', tipo: 'application/pdf', tamanho: 3, conteudo: new Uint8Array([1, 2, 3]), enviado_por: autor });
const linha = async (id: string) => (await banco.query('select capa_id, anexo_nome, anexo_link, anexo_arquivo_id, anexo_arquivo_apagado, retirada_em is not null as retirada, retirada_por from publicacao where id = $1', [id])).rows[0];
const apagar = (militarId: string) => banco.transacao((tx) => apagarMilitar(tx, militarId));

beforeAll(async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0072')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  banco = await bancoPglite();
  await migrarReal(banco, pasta);
  await banco.exec(sql());
  await banco.exec(sql());
  sb = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
}, 120000);
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0072', () => {
  it('a migração 0072 roda duas vezes', async () => {
    expect(sql()).not.toMatch(/public\./);
    const autor = await pessoa('AUTORPUB');
    const arq = await arquivo(autor.usuario);
    await publicacao(autor.usuario);
    await publicacao(autor.usuario, { anexo_nome: 'Portal', anexo_link: 'https://exemplo.test' });
    await publicacao(autor.usuario, { anexo_nome: 'Ordem', anexo_arquivo_id: arq, capa_id: arq });
    for (const extra of [
      { titulo: '' }, { titulo: 'x'.repeat(121) }, { resumo: '' }, { resumo: 'x'.repeat(201) }, { texto: '' }, { texto: 'x'.repeat(20001) },
      { anexo_nome: 'Sem nada' }, { anexo_link: 'https://exemplo.test' }, { anexo_nome: 'Dois', anexo_link: 'https://exemplo.test', anexo_arquivo_apagado: true }, { endereco: 'p-1' },
    ]) await expect(publicacao(autor.usuario, extra), JSON.stringify(extra).slice(0, 80)).rejects.toThrow();
    const gatilhos = (await banco.query<{ relname: string }>("select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname in ('publicacao', 'publicacao_leitura')")).rows;
    expect(gatilhos).toEqual([{ relname: 'publicacao' }]);
  });

  it('apagar o arquivo deixa a publicação', async () => {
    const autor = await pessoa('AUTORARQ');
    const anexo = await arquivo(autor.usuario);
    const capa = await arquivo(autor.usuario);
    const id = await publicacao(autor.usuario, { anexo_nome: 'Ordem', anexo_arquivo_id: anexo, capa_id: capa });
    await banco.query('delete from arquivo where id = any($1::uuid[])', [[anexo, capa]]);
    expect(await linha(id)).toMatchObject({ capa_id: null, anexo_nome: 'Ordem', anexo_arquivo_id: null, anexo_arquivo_apagado: true });
  });

  it('apagar militar leva as publicações dele', async () => {
    const autor = await pessoa('SAIPUB');
    const leitor = await pessoa('LEITORPUB');
    const dele = await publicacao(autor.usuario, { anexo_nome: 'Ordem', anexo_arquivo_id: await arquivo(autor.usuario) });
    const doOutro = await publicacao(leitor.usuario);
    await banco.query('insert into publicacao_leitura (publicacao_id, militar_id) values ($1, $2), ($3, $4)', [dele, leitor.militar, doOutro, autor.militar]);
    await apagar(autor.militar);
    expect(await linha(dele)).toBeUndefined();
    expect(await linha(doOutro)).toBeDefined();
    expect((await banco.query('select 1 from publicacao_leitura where publicacao_id = any($1::uuid[])', [[dele, doOutro]])).rows).toHaveLength(0);
  });

  it('apagar quem retirou não apaga a publicação de outro autor', async () => {
    const autor = await pessoa('DONOPUB');
    const quem = await pessoa('RETIROU');
    const id = await publicacao(autor.usuario, { retirada_em: '2026-12-01T10:00:00Z', retirada_por: quem.usuario, anexo_nome: 'Ordem', anexo_arquivo_id: await arquivo(quem.usuario) });
    await apagar(quem.militar);
    expect(await linha(id)).toMatchObject({ retirada: true, retirada_por: null, anexo_nome: 'Ordem', anexo_arquivo_apagado: false });
  });
});
