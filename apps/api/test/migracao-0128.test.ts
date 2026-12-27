import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.300, Task 1: a tabela `servico_do_papel`, o preenchimento pelo nome de hoje e o gatilho de transição. Árvore da carga base: CBMPE > 2º GB > 1ª SB e 2ª SB.
// 6.307.3: a 0132 tirou o gatilho e a coluna `fixo`; o banco deste teste vai só até a migração anterior a ela, que é o esquema em que a 0128 vale.
let banco: Banco;
let cbmpe: string;
let sb1: string;
let sb2: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0128_servico_do_papel.sql'), 'utf8');
const id = async (q: string, p: unknown[] = []) => (await banco.query<{ id: string }>(q, p)).rows[0]!.id;
const servico = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo: 'ordinario', cor: '#2F8F5B', ...extra });
const linhas = async () => (await banco.query<{ unidade: string; papel: string; nome: string; servico_id: string }>(
  "select u.sigla as unidade, p.papel, s.nome, p.servico_id from servico_do_papel p join unidade u on u.id = p.unidade_id join servico s on s.id = p.servico_id order by u.sigla, p.papel")).rows;

beforeAll(async () => {
  banco = await bancoDeTesteAte('0132');
  cbmpe = await id('select id from unidade where mae_id is null');
  const gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  sb2 = await id("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb]);
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0128 (o serviço de cada papel)', () => {
  it('a tabela existe, com a chave (unidade, papel) e só os três papéis', async () => {
    const s = await servico(cbmpe, 'Pronto');
    await expect(inserir(banco, 'servico_do_papel', { unidade_id: cbmpe, papel: 'outro', servico_id: s })).rejects.toThrow(/violates check constraint/);
    await expect(inserir(banco, 'servico_do_papel', { unidade_id: cbmpe, papel: 'rodizio', servico_id: s })).rejects.toThrow(/duplicate key|unique/);
  });

  it('o gatilho põe o papel no serviço que nasce com o nome dele, só se a unidade ainda não tem; nome fora dos três não põe', async () => {
    await servico(cbmpe, 'Expediente');
    await servico(cbmpe, 'Saldo');
    await servico(cbmpe, 'Guarda');
    expect((await linhas()).filter((l) => l.unidade === 'CBMPE').map((l) => [l.papel, l.nome])).toEqual([['administrativo', 'Expediente'], ['operacional', 'Saldo'], ['rodizio', 'Pronto']]);
    // a unidade que já tem o papel não o troca por um segundo serviço de mesmo nome ("saldo ")
    await servico(cbmpe, 'saldo ');
    expect((await linhas()).filter((l) => l.unidade === 'CBMPE' && l.papel === 'operacional').map((l) => l.nome)).toEqual(['Saldo']);
  });

  it('o preenchimento grava o papel só na unidade que tem serviço próprio com o nome (o ativo primeiro) e deixa a unidade sem cópia herdar', async () => {
    await servico(sb1, 'Saldo');
    // o inativo e a adaptação não são o papel: o ativo, que não é adaptação, é
    await servico(sb1, 'Expediente', { ativo: false });
    await servico(sb2, 'Expediente', { adapta_id: (await banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'Expediente'", [cbmpe])).rows[0]!.id, adaptacao_desde: '2027-01-01' });
    await servico(sb1, 'expediente ');
    await servico(sb2, 'Guarda');
    // a tabela de antes da migração: vazia; o arquivo a enche pelo nome
    await banco.query('delete from servico_do_papel');
    await banco.exec(sql());
    expect((await linhas()).map((l) => [l.unidade, l.papel, l.nome])).toEqual([
      ['1ª SB', 'administrativo', 'expediente '], // o ativo; a adaptação da 2ª SB não vira papel
      ['1ª SB', 'operacional', 'Saldo'],
      ['CBMPE', 'administrativo', 'Expediente'],
      ['CBMPE', 'operacional', 'Saldo'],
      ['CBMPE', 'rodizio', 'Pronto'],
    ]);
  });

  it('rodar de novo o arquivo não falha nem duplica, e o gatilho continua um só', async () => {
    const antes = await linhas();
    await banco.exec(sql());
    await banco.exec(sql());
    expect(await linhas()).toEqual(antes);
    expect((await banco.query("select 1 from pg_trigger where tgname = 'servico_registra_papel' and not tgisinternal")).rows).toHaveLength(1);
    expect((await banco.query("select 1 from pg_trigger where tgname = 'auditoria_registro' and tgrelid = 'servico_do_papel'::regclass")).rows).toHaveLength(1);
  });

  it('renomear o serviço não muda o papel; renomear outro para o nome de um papel que a unidade não tem o põe; apagar o serviço tira a linha', async () => {
    const adm = (await linhas()).find((l) => l.unidade === 'CBMPE' && l.papel === 'administrativo')!;
    // o gatilho dos fixos (ainda neste esquema) proíbe renomear o Expediente; o teste o desliga para provar o que a tabela garante
    await banco.query('alter table servico disable trigger servico_fixo');
    await banco.query("update servico set nome = 'Expediente Adm' where id = $1", [adm.servico_id]);
    await banco.query('alter table servico enable trigger servico_fixo');
    expect((await linhas()).find((l) => l.unidade === 'CBMPE' && l.papel === 'administrativo')).toMatchObject({ nome: 'Expediente Adm', servico_id: adm.servico_id });
    const s = await servico(sb2, 'Rodízio novo');
    await banco.query("update servico set nome = 'PRONTO' where id = $1", [s]);
    expect((await linhas()).find((l) => l.unidade === '2ª SB' && l.papel === 'rodizio')).toMatchObject({ servico_id: s });
    await banco.query('delete from servico where id = $1', [s]);
    expect((await linhas()).some((l) => l.unidade === '2ª SB')).toBe(false);
  });

  it('a mudança de uma linha entra na auditoria', async () => {
    const n = (await banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'servico_do_papel'")).rows[0]!.n;
    expect(n).toBeGreaterThan(0);
  });
});
