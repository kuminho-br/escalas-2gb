import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.313.1: a 0134 põe a coluna `escala_servico.papel` e preenche as escalas de rodada que já existem com a regra que o código decidia antes pelo nome e pela ordem. O banco vai até a migração anterior, e o arquivo roda por cima.
let banco: Banco;
let secao: string;
let rodada: string;
let comum: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0134_papel_na_escala_dos_oficiais.sql'), 'utf8');
const temColuna = async () => (await banco.query("select 1 from information_schema.columns where table_name = 'escala_servico' and column_name = 'papel'")).rows.length;
const papeisDa = async (escalaId: string) =>
  Object.fromEntries((await banco.query<{ nome: string; papel: string | null }>('select s.nome, es.papel from escala_servico es join servico s on s.id = es.servico_id where es.escala_id = $1', [escalaId])).rows.map((r) => [r.nome, r.papel]));

async function servico(nome: string, escalaId: string, ordem: number) {
  const id = await inserir(banco, 'servico', { unidade_id: secao, nome, tipo: 'ordinario', cor: '#2B7BB9' });
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, $3)', [escalaId, id, ordem]);
  return id;
}

beforeAll(async () => {
  banco = await bancoDeTesteAte('0134');
  secao = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  rodada = await inserir(banco, 'escala', { unidade_id: secao, nome: 'Oficiais', titulo: 'OFICIAIS', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
  comum = await inserir(banco, 'escala', { unidade_id: secao, nome: 'Comum', titulo: 'COMUM', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'pre_escala' });
  // o Saldo vem na frente do JES na ordem, e há um terceiro serviço: o JES (sem caixa nem acento) é lançado antes, o primeiro dos outros é o saldo, e os demais são lançados antes
  await servico('Saldo', rodada, 1);
  await servico('Jés', rodada, 2);
  await servico('Plantão', rodada, 3);
  await servico('Pronto', comum, 1);
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0134 (o papel na escala dos oficiais)', () => {
  it('antes dela, a coluna não existe', async () => {
    expect(await temColuna()).toBe(0);
  });

  it('a escala de rodada antiga sai com o JES como lançado antes e o primeiro dos outros como saldo; nas outras escalas a coluna fica nula; rodar de novo não falha', async () => {
    await banco.exec(sql());
    await banco.exec(sql());
    expect(await temColuna()).toBe(1);
    expect(await papeisDa(rodada)).toEqual({ Saldo: 'saldo', 'Jés': 'lancado_antes', 'Plantão': 'lancado_antes' });
    expect(await papeisDa(comum)).toEqual({ Pronto: null });
  });

  it('a coluna só aceita saldo, lancado_antes ou nulo', async () => {
    await expect(banco.query("update escala_servico set papel = 'jes' where escala_id = $1", [rodada])).rejects.toThrow();
  });
});
