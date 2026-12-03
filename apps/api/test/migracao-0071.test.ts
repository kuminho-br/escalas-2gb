import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { apagarMilitar } from '../src/cadastros/apagar-militar.ts';
import { inserir, migrarReal } from './banco-teste.ts';

// 6.102.4, Tarefa 1: as tabelas das missões cadastradas (0071). Dados fictícios (D7).
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0071_missao.sql'), 'utf8');
let banco: Banco;
let sb: string;
let sd: string;
let equipe: string;
let seq = 0;
/** Um militar com conta. */
async function pessoa(nome: string) {
  seq++;
  const militar = await inserir(banco, 'militar', { matricula: `1007${String(seq).padStart(2, '0')}-1`, posto_grad_id: sd, nome_guerra: nome });
  const usuario = await inserir(banco, 'usuario', { nome, email: `${nome.toLowerCase()}@exemplo.test`, militar_id: militar });
  return { militar, usuario };
}
const missao = (autor: string, extra: Record<string, unknown> = {}) => inserir(banco, 'missao', { unidade_id: sb, autor_id: autor, texto: 'Conferir o material', modo: 'cada_um', destino: 'lista', ...extra });
const destinatario = (missaoId: string, militarId: string, extra: Record<string, unknown> = {}) => inserir(banco, 'missao_destinatario', { missao_id: missaoId, militar_id: militarId, ...extra });
const existe = async (id: string) => (await banco.query('select 1 from missao where id = $1', [id])).rows.length === 1;
const apagar = (militarId: string) => banco.transacao((tx) => apagarMilitar(tx, militarId));

beforeAll(async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0071')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  banco = await bancoPglite();
  await migrarReal(banco, pasta);
  await banco.exec(sql());
  await banco.exec(sql());
  sb = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  equipe = (await banco.query<{ id: string }>("select id from equipe where tipo = 'pronto' limit 1")).rows[0]!.id;
}, 120000);
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0071', () => {
  it('a migração 0071 roda duas vezes', async () => {
    expect(sql()).not.toMatch(/public\./);
    const autor = await pessoa('AUTORMIG');
    for (const extra of [
      { destino: 'pessoa' },
      { destino: 'lista', prazo: '2026-12-10', modo: 'uma_vez' },
      { destino: 'unidade', destino_unidade_id: sb, destino_so_a_unidade: true },
      { destino: 'equipe', destino_unidade_id: sb, destino_equipe_id: equipe },
      { destino: 'nivel', destino_unidade_id: sb, destino_papel: 'escalante' },
    ]) await missao(autor.usuario, extra);
    // cada destino guarda a referência dele, e só ela
    for (const extra of [
      { destino: 'unidade' },
      { destino: 'pessoa', destino_unidade_id: sb },
      { destino: 'equipe', destino_unidade_id: sb },
      { destino: 'unidade', destino_unidade_id: sb, destino_equipe_id: equipe },
      { destino: 'nivel', destino_unidade_id: sb },
      { destino: 'nivel', destino_unidade_id: sb, destino_papel: 'administrador' },
      { destino: 'grupo' },
      { modo: 'talvez' },
      { texto: '' },
      { texto: 'x'.repeat(201) },
    ]) await expect(missao(autor.usuario, extra), JSON.stringify(extra)).rejects.toThrow();
    const gatilhos = (await banco.query<{ relname: string }>("select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname in ('missao', 'missao_destinatario') order by 1")).rows;
    expect(gatilhos.map((x) => x.relname)).toEqual(['missao', 'missao_destinatario']);
    // a auditoria grava as duas
    expect((await banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'missao' and acao = 'insert'")).rows[0]!.n).toBe(5);
  });

  it('uma vez basta não aceita cumprimento no destinatário', async () => {
    const autor = await pessoa('AUTORUV');
    const alvo = await pessoa('ALVOUV');
    const m = await missao(autor.usuario, { modo: 'uma_vez' });
    await expect(destinatario(m, alvo.militar, { cumprida_em: '2026-12-01T10:00:00Z' })).rejects.toThrow(/uma vez basta/i);
    await destinatario(m, alvo.militar);
    await expect(banco.query('update missao_destinatario set cumprida_em = now() where missao_id = $1', [m])).rejects.toThrow(/uma vez basta/i);
    await banco.query('update missao set cumprida_em = now(), cumprida_por = $2 where id = $1', [m, alvo.militar]);
    // a mesma pessoa não entra duas vezes
    await expect(destinatario(m, alvo.militar)).rejects.toThrow();
  });

  it('cada um não aceita cumprimento na missão', async () => {
    const autor = await pessoa('AUTORCU');
    const alvo = await pessoa('ALVOCU');
    const m = await missao(autor.usuario);
    await expect(banco.query('update missao set cumprida_em = now() where id = $1', [m])).rejects.toThrow();
    await destinatario(m, alvo.militar, { cumprida_em: '2026-12-01T10:00:00Z', marcada_por: alvo.usuario });
  });

  it('apagar militar leva as missões dele', async () => {
    const autor = await pessoa('SAIAUTOR');
    const alvo = await pessoa('SAIALVO');
    const colega = await pessoa('FICACOLEGA');
    const doAutor = await missao(autor.usuario);
    await destinatario(doAutor, alvo.militar);
    const doColega = await missao(colega.usuario);
    await destinatario(doColega, alvo.militar);
    await destinatario(doColega, colega.militar);
    await apagar(autor.militar);
    expect(await existe(doAutor)).toBe(false);
    expect((await banco.query('select 1 from missao_destinatario where missao_id = $1', [doAutor])).rows).toHaveLength(0);
    expect(await existe(doColega)).toBe(true);
    await apagar(alvo.militar);
    expect(await existe(doColega)).toBe(true);
    expect((await banco.query<{ militar_id: string }>('select militar_id from missao_destinatario where missao_id = $1', [doColega])).rows).toEqual([{ militar_id: colega.militar }]);
  });

  it('apagar quem marcou não apaga a missão dos outros', async () => {
    const autor = await pessoa('DONO');
    const quem = await pessoa('QUEMMARCOU');
    const outro = await pessoa('OUTRO71');
    // uma vez basta, cumprida pelo colega que será apagado
    const unica = await missao(autor.usuario, { modo: 'uma_vez' });
    await destinatario(unica, quem.militar);
    await destinatario(unica, outro.militar);
    await banco.query("update missao set cumprida_em = '2026-12-01T10:00:00Z', cumprida_por = $2, marcada_por = $3 where id = $1", [unica, quem.militar, quem.usuario]);
    // ele marcou por outro e tirou outro; e cancelou uma
    const cadaUm = await missao(autor.usuario);
    await destinatario(cadaUm, outro.militar, { cumprida_em: '2026-12-01T11:00:00Z', marcada_por: quem.usuario, tirado_em: '2026-12-02T11:00:00Z', tirado_por: quem.usuario });
    const cancelada = await missao(autor.usuario, { cancelada_em: '2026-12-02T12:00:00Z', cancelada_por: quem.usuario });
    await apagar(quem.militar);
    for (const m of [unica, cadaUm, cancelada]) expect(await existe(m)).toBe(true);
    expect((await banco.query('select cumprida_em is not null as cumprida, cumprida_por, marcada_por from missao where id = $1', [unica])).rows).toEqual([{ cumprida: true, cumprida_por: null, marcada_por: null }]);
    expect((await banco.query('select tirado_em is not null as tirado, cumprida_em is not null as cumprida, tirado_por, marcada_por from missao_destinatario where missao_id = $1', [cadaUm])).rows).toEqual([{ tirado: true, cumprida: true, tirado_por: null, marcada_por: null }]);
    expect((await banco.query('select cancelada_em is not null as cancelada, cancelada_por from missao where id = $1', [cancelada])).rows).toEqual([{ cancelada: true, cancelada_por: null }]);
    expect((await banco.query<{ militar_id: string }>('select militar_id from missao_destinatario where missao_id = $1', [unica])).rows).toEqual([{ militar_id: outro.militar }]);
  });
});
