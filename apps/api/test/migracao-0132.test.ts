import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.307.3, Tarefa 2: a 0132 tira o gatilho dos serviços fixos, o que dá o papel pelo nome e a coluna `fixo`. O banco vai até a migração anterior (o esquema de hoje no real), e o arquivo roda por cima.
let banco: Banco;
let secao: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0132_servico_fixo_sai.sql'), 'utf8');
const gatilhos = async () => (await banco.query<{ tgname: string }>("select tgname from pg_trigger where tgrelid = 'servico'::regclass and tgname in ('servico_fixo', 'servico_registra_papel') and not tgisinternal order by 1")).rows.map((r) => r.tgname);
const colunaFixo = async () => (await banco.query("select 1 from information_schema.columns where table_name = 'servico' and column_name = 'fixo'")).rows.length;
const funcoes = async () => (await banco.query<{ proname: string }>("select proname from pg_proc where proname in ('servico_fixo', 'servico_registra_papel') order by 1")).rows.map((r) => r.proname);

beforeAll(async () => {
  banco = await bancoDeTesteAte('0132');
  secao = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0132 (o serviço fixo sai)', () => {
  it('antes dela, o esquema tem os dois gatilhos, as duas funções e a coluna', async () => {
    expect(await gatilhos()).toEqual(['servico_fixo', 'servico_registra_papel']);
    expect(await funcoes()).toEqual(['servico_fixo', 'servico_registra_papel']);
    expect(await colunaFixo()).toBe(1);
  });

  it('o que o gatilho pôs pelo nome fica gravado, e a coluna, os gatilhos e as funções saem; rodar de novo não falha', async () => {
    const saldo = await inserir(banco, 'servico', { unidade_id: secao, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9' });
    const expediente = await inserir(banco, 'servico', { unidade_id: secao, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1' });
    expect((await banco.query('select tira_do_expediente, sem_escala from servico where id = $1', [saldo])).rows[0]).toEqual({ tira_do_expediente: true, sem_escala: false });
    expect((await banco.query('select tira_do_expediente, sem_escala from servico where id = $1', [expediente])).rows[0]).toEqual({ tira_do_expediente: false, sem_escala: true });
    await banco.exec(sql());
    await banco.exec(sql());
    expect(await gatilhos()).toEqual([]);
    expect(await funcoes()).toEqual([]);
    expect(await colunaFixo()).toBe(0);
    expect((await banco.query('select tira_do_expediente, sem_escala from servico where id = $1', [saldo])).rows[0]).toEqual({ tira_do_expediente: true, sem_escala: false });
    expect((await banco.query('select tira_do_expediente, sem_escala from servico where id = $1', [expediente])).rows[0]).toEqual({ tira_do_expediente: false, sem_escala: true });
  });

  it('sem os gatilhos, o nome é livre: renomear o Pronto, mudar o tipo e desativar o serviço passam no banco, e o serviço com nome de papel nasce sem o papel', async () => {
    const pronto = await inserir(banco, 'servico', { unidade_id: secao, nome: 'Pronto Antigo', tipo: 'ordinario', cor: '#2F8F5B' });
    await banco.query("update servico set nome = 'Prontidão', tipo = 'pjes', ativo = false where id = $1", [pronto]);
    expect((await banco.query<{ nome: string; ativo: boolean }>('select nome, ativo from servico where id = $1', [pronto])).rows[0]).toEqual({ nome: 'Prontidão', ativo: false });
    // direto no SQL: o `inserir` dos testes dá o papel ao nome do cenário, e aqui o que se prova é o banco
    const novo = (await banco.query<{ id: string }>("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Pronto', 'ordinario', '#2F8F5B') returning id", [secao])).rows[0]!.id;
    expect((await banco.query('select 1 from servico_do_papel where servico_id = $1', [novo])).rows).toHaveLength(0);
  });
});
