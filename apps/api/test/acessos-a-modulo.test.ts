import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CARTAS_CONTADAS, type AcessosDaPessoa } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { criarApp } from '../src/app.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { URL_BASE, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir, migrarReal } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.102.2, Tarefa 1: os acessos da pessoa a cada carta da tela inicial, um registro por pessoa, carta e dia. Contas fictícias (D7).
fixarHoje('2026-12-15');

describe('a migração 0069', () => {
  it('a migração roda duas vezes', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
    for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0069')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
    const banco = await bancoPglite();
    try {
      await migrarReal(banco, pasta);
      const sql = readFileSync(join(PASTA_MIGRACOES, '0069_acesso_a_modulo.sql'), 'utf8');
      await banco.exec(sql);
      await banco.exec(sql);
      expect(sql).not.toMatch(/public\./);
      // uso não é cadastro: sem auditoria
      expect((await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'acesso_a_modulo'")).rows).toHaveLength(0);
    } finally {
      await banco.fechar();
    }
  }, 120000);
});

describe('a migração 0079 (6.113: um só Pecúlio e Meu voluntariado)', () => {
  it('soma o Pecúlio Digital antigo no Pecúlio, por pessoa e dia, sem somar de novo, e a lista do banco fica a do contrato', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
    for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0079')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
    const banco = await bancoPglite();
    try {
      await migrarReal(banco, pasta);
      const sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
      const conta = async (matricula: string, nome: string) => inserir(banco, 'usuario', { nome, email: `${nome.toLowerCase()}@exemplo.test`, militar_id: await inserir(banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome }) });
      const ana = await conta('100693-4', 'M79A');
      const bia = await conta('100694-5', 'M79B');
      const gravar = (u: string, carta: string, dia: string, vezes: number) => banco.query('insert into acesso_a_modulo (usuario_id, carta, dia, vezes) values ($1, $2, $3::date, $4)', [u, carta, dia, vezes]);
      await gravar(ana, 'peculio', '2026-12-01', 7);
      await gravar(ana, 'peculio-digital', '2026-12-01', 5);
      await gravar(ana, 'peculio-digital', '2026-12-02', 3);
      await gravar(bia, 'peculio', '2026-12-01', 2);
      await gravar(bia, 'escalas', '2026-12-01', 9);
      const sql = readFileSync(join(PASTA_MIGRACOES, '0079_cartas_da_inicial.sql'), 'utf8');
      await banco.exec(sql);
      await banco.exec(sql);
      expect(sql).not.toMatch(/public\./);
      const { rows } = await banco.query<{ usuario_id: string; carta: string; dia: string; vezes: number }>('select usuario_id, carta, dia::text as dia, vezes from acesso_a_modulo order by usuario_id = $1 desc, dia, carta', [ana]);
      expect(rows.map((r) => [r.usuario_id === ana ? 'ana' : 'bia', r.carta, r.dia, r.vezes])).toEqual([
        ['ana', 'peculio', '2026-12-01', 12], ['ana', 'peculio', '2026-12-02', 3], ['bia', 'escalas', '2026-12-01', 9], ['bia', 'peculio', '2026-12-01', 2],
      ]);
      // a lista de cartas do banco é a mesma do contrato
      expect([...CARTAS_CONTADAS]).toContain('meu-voluntariado');
      expect([...CARTAS_CONTADAS]).not.toContain('peculio-digital');
      for (const carta of CARTAS_CONTADAS) await gravar(bia, carta, '2026-12-03', 1);
      for (const fora of ['peculio-digital', 'laboratorio']) await expect(gravar(bia, fora, '2026-12-04', 1), fora).rejects.toThrow();
    } finally {
      await banco.fechar();
    }
  }, 120000);
});

describe('as rotas dos acessos', () => {
  let api: ApiDeTeste;
  let ana: Pessoa;
  let bruno: Pessoa;
  const registrar = (p: Pessoa, carta: string) => p.pedir('POST', '/api/eu/acessos', { carta });
  const ler = async (p: Pessoa) => (await (await p.pedir('GET', '/api/eu/acessos')).json()) as AcessosDaPessoa;

  beforeAll(async () => {
    api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity }));
    ana = await entrarComo(api, { matricula: '100690-1', nome: 'ANAACESSO' });
    bruno = await entrarComo(api, { matricula: '100691-2', nome: 'BRUNOACESSO' });
  }, 120000);
  afterAll(async () => {
    await api.fechar();
  });

  it('registrar duas vezes no mesmo dia soma 2', async () => {
    expect(await ler(ana)).toEqual({ acessos: {} });
    const r = await registrar(ana, 'escalas');
    expect(r.status).toBe(204);
    expect(await r.text()).toBe('');
    expect((await registrar(ana, 'escalas')).status).toBe(204);
    expect(await ler(ana)).toEqual({ acessos: { escalas: 2 } });
    const { rows } = await api.banco.query<{ dia: string; vezes: number }>("select dia::text as dia, vezes from acesso_a_modulo where usuario_id = $1 and carta = 'escalas'", [ana.usuarioId]);
    expect(rows).toEqual([{ dia: '2026-12-15', vezes: 2 }]);
  });

  it('o dia é o de Recife: às 23h de lá ainda é o mesmo dia', async () => {
    vi.setSystemTime(new Date('2026-12-16T02:00:00Z'));
    try {
      expect((await registrar(ana, 'estrutura')).status).toBe(204);
      expect((await api.banco.query<{ dia: string }>("select dia::text as dia from acesso_a_modulo where usuario_id = $1 and carta = 'estrutura'", [ana.usuarioId])).rows).toEqual([{ dia: '2026-12-15' }]);
    } finally {
      vi.setSystemTime(new Date('2026-12-15T15:00:00Z'));
      await api.banco.query("delete from acesso_a_modulo where carta = 'estrutura'");
    }
  });

  it('o total conta só os últimos 30 dias', async () => {
    const inserir = (dia: string, vezes: number) => api.banco.query('insert into acesso_a_modulo (usuario_id, carta, dia, vezes) values ($1, $2, $3::date, $4)', [ana.usuarioId, 'peculio', dia, vezes]);
    await inserir('2026-11-15', 40); // hoje − 30: fora
    await inserir('2026-11-16', 3); // hoje − 29: dentro
    expect((await ler(ana)).acessos.peculio).toBe(3);
    await registrar(ana, 'peculio');
    expect((await ler(ana)).acessos.peculio).toBe(4);
    // uma carta que só tem linhas velhas não aparece
    await api.banco.query("insert into acesso_a_modulo (usuario_id, carta, dia, vezes) values ($1, 'visualizacao', '2026-10-01', 5)", [ana.usuarioId]);
    expect(await ler(ana)).toEqual({ acessos: { escalas: 2, peculio: 4 } });
  });

  it('cada pessoa vê só os seus acessos', async () => {
    expect(await ler(bruno)).toEqual({ acessos: {} });
    await registrar(bruno, 'minha-ficha');
    expect(await ler(bruno)).toEqual({ acessos: { 'minha-ficha': 1 } });
    expect((await ler(ana)).acessos['minha-ficha']).toBeUndefined();
  });

  it('Meu voluntariado conta acessos (6.113)', async () => {
    expect((await registrar(bruno, 'meu-voluntariado')).status).toBe(204);
    expect((await ler(bruno)).acessos['meu-voluntariado']).toBe(1);
  });

  it('carta fora da lista é 400 e sem sessão é 401', async () => {
    for (const corpo of [{ carta: 'laboratorio' }, { carta: 'retornos' }, { carta: 'peculio-digital' }, { carta: '' }, {}]) expect((await ana.pedir('POST', '/api/eu/acessos', corpo)).status).toBe(400);
    expect((await api.app.request(`${URL_BASE}/api/eu/acessos`)).status).toBe(401);
    expect((await api.app.request(`${URL_BASE}/api/eu/acessos`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: URL_BASE }, body: JSON.stringify({ carta: 'escalas' }) })).status).toBe(401);
    expect(await ler(ana)).toEqual({ acessos: { escalas: 2, peculio: 4 } });
  });

  it('a conta desativada não grava nem lê', async () => {
    await api.banco.query('update usuario set ativo = false where id = $1', [bruno.usuarioId]);
    expect((await registrar(bruno, 'escalas')).status).toBe(401);
    expect((await bruno.pedir('GET', '/api/eu/acessos')).status).toBe(401);
  });
});
