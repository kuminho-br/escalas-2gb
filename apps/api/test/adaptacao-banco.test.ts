import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTeste, bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.98.6, Tarefa 1: as colunas da adaptação, a trava do item e as funções do banco que dizem o que vale no mês. Árvore fictícia (D7): CBMPE > 2º GB > 1ª SB e 2ª SB.
let banco: Banco;
let cbmpe: string;
let gb: string;
let sb1: string;
let sb2: string;
let usuario: string;
const servico = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo: 'ordinario', cor: '#2F8F5B', ...extra });
const adaptacao = (unidade: string, nome: string, de: string, desde: string, extra: Record<string, unknown> = {}) => servico(unidade, nome, { adapta_id: de, adaptacao_desde: desde, ...extra });
const emVigor = async (item: string, unidade: string, mes: string) => (await banco.query<{ id: string }>('select servico_em_vigor($1, $2, $3::date) as id', [item, unidade, mes])).rows[0]!.id;
const travar = (unidade: string, assunto: string, extra: Record<string, unknown> = {}) => inserir(banco, 'trava', { assunto, unidade_id: unidade, marcada_por: usuario, ...extra });

beforeAll(async () => {
  banco = await bancoDeTeste();
  const u = async (sql: string, p: unknown[] = []) => (await banco.query<{ id: string }>(sql, p)).rows[0]!.id;
  cbmpe = await u('select id from unidade where mae_id is null');
  gb = await u("select id from unidade where sigla = '2º GB'");
  sb1 = await u("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  sb2 = await u("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb]);
  const sd = await u("select id from posto_grad where sigla = 'SD'");
  const militar = await inserir(banco, 'militar', { matricula: '100800-1', posto_grad_id: sd, nome_guerra: 'M986' });
  usuario = await inserir(banco, 'usuario', { nome: 'Fulano M986', email: 'm986@exemplo.test', militar_id: militar });
});
afterAll(async () => {
  await banco.fechar();
});

describe('6.98.6: a adaptação no mês', () => {
  let prontoGb: string;
  let prontoSb1: string;

  beforeAll(async () => {
    prontoGb = await servico(gb, 'Pronto');
    prontoSb1 = await adaptacao(sb1, 'Pronto', prontoGb, '2027-01-01');
  });

  it('vale a partir do mês de início, para a unidade que adaptou', async () => {
    expect(await emVigor(prontoGb, sb1, '2026-12-01')).toBe(prontoGb);
    expect(await emVigor(prontoGb, sb1, '2027-01-01')).toBe(prontoSb1);
    expect(await emVigor(prontoGb, sb2, '2027-01-01')).toBe(prontoGb);
    expect(await emVigor(prontoGb, gb, '2027-01-01')).toBe(prontoGb);
  });

  it('desfeita (adaptacao_ate), deixa de valer depois do último mês', async () => {
    const base = await servico(gb, 'Guarda');
    const copia = await adaptacao(sb1, 'Guarda', base, '2027-01-01', { adaptacao_ate: '2027-02-01' });
    expect(await emVigor(base, sb1, '2027-02-01')).toBe(copia);
    expect(await emVigor(base, sb1, '2027-03-01')).toBe(base);
  });

  it('a adaptação desativada não vale', async () => {
    const base = await servico(gb, 'Vigia');
    await adaptacao(sb1, 'Vigia', base, '2027-01-01', { ativo: false });
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(base);
  });

  it('a cadeia (CBMPE > GB > 1ª SB): a 1ª SB lê a dela, a 2ª SB lê a do GB', async () => {
    const doCbmpe = await servico(cbmpe, 'Cadeia');
    const doGb = await adaptacao(gb, 'Cadeia', doCbmpe, '2027-01-01');
    const doSb1 = await adaptacao(sb1, 'Cadeia', doGb, '2027-01-01');
    expect(await emVigor(doCbmpe, sb1, '2027-01-01')).toBe(doSb1);
    expect(await emVigor(doCbmpe, sb2, '2027-01-01')).toBe(doGb);
  });

  it('a trava do item suspende do mês seguinte ao da marcação até o mês da retirada', async () => {
    const base = await servico(gb, 'Travado');
    const copia = await adaptacao(sb1, 'Travado', base, '2027-01-01');
    const id = await travar(gb, 'servicos', { item_id: base, marcada_em: '2027-01-10T12:00:00-03:00' });
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(copia);
    expect(await emVigor(base, sb1, '2027-02-01')).toBe(base);
    await banco.query("update trava set retirada_por = $2, retirada_em = '2027-03-05T12:00:00-03:00' where id = $1", [id, usuario]);
    expect(await emVigor(base, sb1, '2027-03-01')).toBe(base);
    expect(await emVigor(base, sb1, '2027-04-01')).toBe(copia);
  });

  it('a trava do tema do GB, marcada em dezembro, suspende a adaptação em janeiro', async () => {
    const base = await servico(gb, 'Tema');
    const copia = await adaptacao(sb1, 'Tema', base, '2027-01-01');
    const id = await travar(gb, 'servicos', { marcada_em: '2026-12-10T12:00:00-03:00' });
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(base);
    await banco.query('delete from trava where id = $1', [id]);
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(copia);
  });

  it('a virada do mês da trava é a de Recife', async () => {
    const base = await servico(gb, 'Virada');
    const copia = await adaptacao(sb1, 'Virada', base, '2027-01-01');
    // 31/01 às 22h em Recife (já fevereiro no tempo universal): a marcação é de janeiro
    await travar(gb, 'servicos', { item_id: base, marcada_em: '2027-02-01T01:00:00Z' });
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(copia);
    expect(await emVigor(base, sb1, '2027-02-01')).toBe(base);
  });

  it('a trava da própria unidade, ou de baixo, não suspende', async () => {
    const base = await servico(gb, 'Propria');
    const copia = await adaptacao(sb1, 'Propria', base, '2027-01-01');
    await travar(sb1, 'servicos', { marcada_em: '2026-11-10T12:00:00-03:00' });
    expect(await emVigor(base, sb1, '2027-01-01')).toBe(copia);
    await banco.query('delete from trava where unidade_id = $1', [sb1]);
  });

  it('a guarnição segue a mesma regra, sem olhar o ativo', async () => {
    const base = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABT' });
    const copia = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABT', adapta_id: base, adaptacao_desde: '2027-01-01' });
    const g = async (mes: string) => (await banco.query<{ id: string }>('select modelo_em_vigor($1, $2, $3::date) as id', [base, sb1, mes])).rows[0]!.id;
    expect(await g('2026-12-01')).toBe(base);
    expect(await g('2027-01-01')).toBe(copia);
  });

  it('a composição da escala de cima, lida pela unidade, traz o serviço adaptado na mesma ordem', async () => {
    const escala = await inserir(banco, 'escala', { unidade_id: gb, nome: 'Ordinário 986', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    const outro = await servico(gb, 'Apoio 986');
    await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1), ($1, $3, 2)', [escala, outro, prontoGb]);
    const l = (await banco.query<{ servico_id: string; ordem: number }>('select * from servicos_da_escala($1, $2, $3::date) order by ordem', [escala, sb1, '2027-01-01'])).rows;
    expect(l).toEqual([{ servico_id: outro, ordem: 1 }, { servico_id: prontoSb1, ordem: 2 }]);
  });
});

describe('6.98.6: as restrições', () => {
  it('um item não tem duas travas ativas; com a antiga retirada, aceita a nova', async () => {
    const base = await servico(gb, 'Indice');
    const primeira = await travar(gb, 'servicos', { item_id: base });
    await expect(travar(gb, 'servicos', { item_id: base })).rejects.toThrow(/trava_ativa_do_item/);
    await banco.query('update trava set retirada_por = $2, retirada_em = now() where id = $1', [primeira, usuario]);
    await expect(travar(gb, 'servicos', { item_id: base })).resolves.toBeTruthy();
  });

  it('o item só se trava em serviços, guarnições e escalas', async () => {
    await expect(travar(gb, 'feriados', { item_id: gb })).rejects.toThrow(/trava_item_do_assunto/);
  });

  it('o elo e o início andam juntos, em dia 1, e o fim não vem antes do início', async () => {
    const base = await servico(gb, 'Checks');
    await expect(servico(sb1, 'C1', { adapta_id: base })).rejects.toThrow();
    await expect(adaptacao(sb1, 'C2', base, '2027-01-15')).rejects.toThrow();
    await expect(adaptacao(sb1, 'C3', base, '2027-02-01', { adaptacao_ate: '2027-01-01' })).rejects.toThrow();
  });

  it('uma adaptação aberta por unidade e origem; a desfeita não conta', async () => {
    const base = await servico(gb, 'Aberta');
    await adaptacao(sb1, 'A1', base, '2027-01-01', { adaptacao_ate: '2027-02-01' });
    await adaptacao(sb1, 'A2', base, '2027-03-01');
    await expect(adaptacao(sb1, 'A3', base, '2027-04-01')).rejects.toThrow(/servico_adaptacao_aberta/);
  });

  it('a migração roda de novo sem erro', async () => {
    // 9.1.1: a 0067 fala das tabelas `guarnicao*`, que a 0137 renomeou: roda de novo no banco de antes dela
    const antes = await bancoDeTesteAte('0137');
    try {
      const sql = readFileSync(join(PASTA_MIGRACOES, '0067_adaptacao.sql'), 'utf8');
      await antes.exec(sql);
      await antes.exec(sql);
    } finally {
      await antes.fechar();
    }
  });
});
