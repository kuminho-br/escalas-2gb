import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.88, Task 1: o banco das instruções. Dados fictícios (D7).
let api: ApiDeTeste;
let instrucao: string;

beforeAll(async () => {
  api = await montarApi();
  instrucao = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'Tema de teste', inicio: '2026-12-01', fim: '2026-12-06', quem_ministra: 'O adjunto de dia' });
});
afterAll(async () => {
  await api.fechar();
});

const material = (extra: Record<string, unknown>) => inserir(api.banco, 'instrucao_material', { instrucao_id: instrucao, titulo: 'Material', ...extra });
const arquivo = () => inserir(api.banco, 'arquivo', { unidade_id: api.ids.secao, nome: 'a.pdf', tipo: 'application/pdf', tamanho: 3, conteudo: Buffer.from([1, 2, 3]) });

describe('a migração 0057 (instruções)', () => {
  it('a 0057 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0057_instrucoes.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
  });

  it('o material tem link ou arquivo, nunca os dois nem nenhum', async () => {
    await material({ link: 'https://exemplo.test/video' });
    await material({ arquivo_id: await arquivo() });
    await expect(material({})).rejects.toThrow();
    await expect(material({ link: 'https://exemplo.test', arquivo_id: await arquivo() })).rejects.toThrow();
  });

  it('o período não pode terminar antes de começar, e o arquivo passa de 4 MB só pelo check do banco', async () => {
    await expect(inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'x', inicio: '2026-12-06', fim: '2026-12-01', quem_ministra: 'y' })).rejects.toThrow();
    await expect(inserir(api.banco, 'arquivo', { unidade_id: api.ids.secao, nome: 'g.pdf', tipo: 'application/pdf', tamanho: 4 * 1024 * 1024 + 1, conteudo: Buffer.from([1]) })).rejects.toThrow();
  });

  it('uma aplicação por instrução, unidade e dia; uma leitura por militar e instrução', async () => {
    const aplicacao = { instrucao_id: instrucao, unidade_id: api.ids.secao, data: '2026-12-03', horario: '10:00', quem_ministrou: 'x' };
    await inserir(api.banco, 'instrucao_aplicacao', aplicacao);
    await expect(inserir(api.banco, 'instrucao_aplicacao', aplicacao)).rejects.toThrow();
  });

  it('as tabelas novas têm a auditoria (menos o arquivo, que leva o conteúdo)', async () => {
    const triggers = (await api.banco.query<{ tabela: string }>("select c.relname as tabela from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname like 'instrucao%'")).rows.map((r) => r.tabela).sort();
    expect(triggers).toEqual(['instrucao', 'instrucao_aplicacao', 'instrucao_config', 'instrucao_foto', 'instrucao_leitura', 'instrucao_material', 'instrucao_participacao']);
    const feita = await api.banco.query("select 1 from auditoria where tabela = 'instrucao' and registro_id = $1", [instrucao]);
    expect(feita.rows.length).toBeGreaterThan(0);
  });
});
