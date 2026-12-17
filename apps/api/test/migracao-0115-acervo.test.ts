import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.245.1: o acervo das Instruções. Um banco só (a memória da máquina de teste é curta). Dados fictícios.
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
const rodarDeNovo = async (banco: Banco) => banco.exec(readFileSync(join(PASTA_MIGRACOES, '0115_acervo.sql'), 'utf8'));
const contar = async (banco: Banco, tabela: string) => Number((await banco.query<{ n: string }>(`select count(*) as n from ${tabela}`)).rows[0]!.n);

let banco: Banco;
let unidade: string;
let pasta: string;
let material: string;

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0115');
  unidade = (await banco.query<{ id: string }>('select id from unidade limit 1')).rows[0]!.id;
  // o Quiz de hoje, com um registro em cada tabela
  const militar = await inserir(banco, 'militar', { matricula: '108001-1', posto_grad_id: (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id, nome_guerra: 'ALFA' });
  const tema = await inserir(banco, 'quiz_tema', { unidade_id: unidade, nome: 'Tema antigo' });
  const baralho = await inserir(banco, 'quiz_baralho', { tema_id: tema, unidade_id: unidade, nome: 'Baralho antigo' });
  const cartao = await inserir(banco, 'quiz_cartao', { baralho_id: baralho, pergunta: 'Pergunta?', tipo: 'multipla', a: 'A', b: 'B', certa: 'A', tempo_segundos: 20, ordem: 1 });
  const sessao = await inserir(banco, 'quiz_sessao', { baralho_id: baralho, unidade_id: unidade, data: '2026-12-01', horario: '08:00' });
  await inserir(banco, 'quiz_jogador', { sessao_id: sessao, militar_id: militar, equipe: 'Alfa' });
  await inserir(banco, 'quiz_resposta', { sessao_id: sessao, cartao_id: cartao, militar_id: militar, alternativa: 'A', acertou: true });
  await migrarAte(banco, '9999');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0115: o acervo', () => {
  it('apaga o Quiz de teste por inteiro, tira o tema e põe a pasta no baralho; rodar de novo não apaga o que o Quiz novo gravou', async () => {
    for (const t of ['quiz_resposta', 'quiz_jogador', 'quiz_sessao', 'quiz_cartao', 'quiz_baralho']) expect(await contar(banco, t), t).toBe(0);
    expect((await banco.query("select 1 from information_schema.tables where table_name = 'quiz_tema'")).rows).toHaveLength(0);
    expect((await banco.query("select 1 from information_schema.columns where table_name = 'quiz_baralho' and column_name = 'tema_id'")).rows).toHaveLength(0);
    pasta = await inserir(banco, 'acervo_pasta', { unidade_id: unidade, nome: 'Primeiros socorros' });
    await inserir(banco, 'quiz_baralho', { pasta_id: pasta, unidade_id: unidade, nome: 'Baralho novo' });
    await rodarDeNovo(banco);
    expect(await contar(banco, 'quiz_baralho')).toBe(1);
  });

  it('um baralho sem pasta é recusado', async () => {
    await expect(banco.query("insert into quiz_baralho (unidade_id, nome) values ($1, 'Sem pasta')", [unidade])).rejects.toMatchObject({ code: '23502' });
  });

  it('o material é só link (http ou https) e a tag tem de ser uma das três', async () => {
    material = await inserir(banco, 'acervo_material', { pasta_id: pasta, unidade_id: unidade, titulo: 'Aula', link: 'https://exemplo.test/aula', tags: ['operacionalidade', 'militarismo'] });
    await expect(inserir(banco, 'acervo_material', { pasta_id: pasta, unidade_id: unidade, titulo: 'Ruim', link: 'ftp://x' })).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(banco, 'acervo_material', { pasta_id: pasta, unidade_id: unidade, titulo: 'Ruim', link: 'https://x.test', tags: ['outra'] })).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(banco, 'acervo_pasta', { unidade_id: unidade, nome: '   ' })).rejects.toMatchObject({ code: '23514' });
  });

  it('o espalhado é da pasta ou do material, nunca dos dois nem de nenhum, e uma vez por unidade', async () => {
    await expect(inserir(banco, 'acervo_espalhado', { unidade_id: unidade })).rejects.toMatchObject({ code: '23514' });
    await expect(inserir(banco, 'acervo_espalhado', { unidade_id: unidade, pasta_id: pasta, material_id: material })).rejects.toMatchObject({ code: '23514' });
    await inserir(banco, 'acervo_espalhado', { unidade_id: unidade, pasta_id: pasta });
    await expect(inserir(banco, 'acervo_espalhado', { unidade_id: unidade, pasta_id: pasta })).rejects.toMatchObject({ code: '23505' });
  });

  it('as tabelas novas têm a auditoria', async () => {
    const com = (await banco.query<{ t: string }>("select tgrelid::regclass::text as t from pg_trigger where tgname = 'auditoria_registro' and tgrelid::regclass::text like 'acervo_%' order by 1")).rows.map((r) => r.t);
    expect(com).toEqual(['acervo_espalhado', 'acervo_material', 'acervo_nome_adaptado', 'acervo_pasta', 'acervo_trava']);
  });

  it('apagar um material usado numa instrução deixa a linha da instrução, marcada "material apagado"', async () => {
    const instrucao = await inserir(banco, 'instrucao', { unidade_id: unidade, titulo: 'Instrução de teste', inicio: '2026-12-10', fim: '2026-12-10', quem_ministra: 'Sargento Fictício' });
    const linha = await inserir(banco, 'instrucao_material', { instrucao_id: instrucao, titulo: 'Aula', acervo_material_id: material });
    // a linha precisa de uma origem só
    await expect(banco.query('update instrucao_material set link = $2 where id = $1', [linha, 'https://x.test'])).rejects.toMatchObject({ code: '23514' });
    await banco.query('delete from acervo_material where id = $1', [material]);
    const r = (await banco.query<{ acervo_material_id: string | null; material_apagado: boolean }>('select acervo_material_id, material_apagado from instrucao_material where id = $1', [linha])).rows[0]!;
    expect(r).toEqual({ acervo_material_id: null, material_apagado: true });
  });
});
