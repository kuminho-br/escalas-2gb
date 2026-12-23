import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { ehDoPapelSql, servicosDoPapelNoCaminho, servicosDosPapeis, servicosDosPapeisSql } from '../src/cadastros/servico-do-papel.ts';
import { noPedido } from '../src/banco/medidor.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.300, Task 1: a resolução dos papéis pela unidade mais próxima. Árvore: CBMPE (raiz) > 2º GB > 1ª SB (cópia própria do Saldo e do Expediente) > 3ª SB (abaixo da 1ª SB, sem cópia) e 2ª SB (sem cópia).
let banco: Banco;
const un: Record<string, string> = {};
const sv: Record<string, string> = {};
const servico = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo: 'ordinario', cor: '#2F8F5B', ...extra });

beforeAll(async () => {
  banco = await bancoDeTeste();
  un.cbmpe = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  un.gb = (await banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
  un.sb1 = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB' and mae_id = $1", [un.gb])).rows[0]!.id;
  un.sb2 = (await banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [un.gb])).rows[0]!.id;
  un.sb3 = await inserir(banco, 'unidade', { tipo: 'secao', sigla: '7ª SB', nome: '7ª Seção de Bombeiros', mae_id: un.sb1, desde: '2026-11-01' });
  for (const n of ['Pronto', 'Expediente', 'Saldo']) sv[`cbmpe${n}`] = await servico(un.cbmpe, n);
  sv.sb1Saldo = await servico(un.sb1, 'Saldo');
  sv.sb1Expediente = await servico(un.sb1, 'Expediente');
});
afterAll(async () => {
  await banco.fechar();
});

describe('servicosDosPapeis', () => {
  const dos = (u: string) => servicosDosPapeis(banco, un[u]!);

  it('a unidade com cópia própria usa a cópia; a abaixo dela herda a cópia da unidade de cima mais próxima (não a do CBMPE); as outras herdam as do CBMPE', async () => {
    expect(await dos('cbmpe')).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.cbmpeExpediente, operacional: sv.cbmpeSaldo });
    expect(await dos('sb1')).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.sb1Expediente, operacional: sv.sb1Saldo });
    expect(await dos('sb3')).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.sb1Expediente, operacional: sv.sb1Saldo });
    expect(await dos('gb')).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.cbmpeExpediente, operacional: sv.cbmpeSaldo });
    expect(await dos('sb2')).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.cbmpeExpediente, operacional: sv.cbmpeSaldo });
  });

  it('a unidade criada depois herda sem gravar nada', async () => {
    const antes = (await banco.query<{ n: number }>('select count(*)::int as n from servico_do_papel')).rows[0]!.n;
    const nova = await inserir(banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: un.gb, desde: '2026-12-01' });
    expect(await servicosDosPapeis(banco, nova)).toEqual({ rodizio: sv.cbmpePronto, administrativo: sv.cbmpeExpediente, operacional: sv.cbmpeSaldo });
    expect((await banco.query<{ n: number }>('select count(*)::int as n from servico_do_papel')).rows[0]!.n).toBe(antes);
  });

  it('renomear o serviço não muda o papel: ele aponta para o id', async () => {
    await banco.query('alter table servico disable trigger servico_fixo');
    await banco.query("update servico set nome = 'Expediente Adm' where id = $1", [sv.sb1Expediente]);
    await banco.query('alter table servico enable trigger servico_fixo');
    expect((await dos('sb1')).administrativo).toBe(sv.sb1Expediente);
    expect((await dos('sb3')).administrativo).toBe(sv.sb1Expediente);
  });

  it('sem linha em nenhuma unidade do caminho, o papel é nulo', async () => {
    const solta = await inserir(banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção de Bombeiros', mae_id: un.gb, desde: '2026-12-01' });
    await banco.query('delete from servico_do_papel where papel = $1', ['rodizio']);
    expect((await servicosDosPapeis(banco, solta)).rodizio).toBeNull();
    // o resto (o administrativo e o operacional) segue
    expect((await servicosDosPapeis(banco, solta)).administrativo).toBe(sv.cbmpeExpediente);
    await banco.query("insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, 'rodizio', $2)", [un.cbmpe, sv.cbmpePronto]);
  });

  it('é uma consulta só por pedido', async () => {
    expect((await noPedido(() => servicosDosPapeis(banco, un.sb3!))).medida.consultas).toBe(1);
  });
});

describe('servicosDosPapeisSql, ehDoPapelSql e servicosDoPapelNoCaminho', () => {
  it('o trecho de SQL dá o mesmo id para a unidade da linha, em lote', async () => {
    const { rows } = await banco.query<{ unidade: string; adm: string | null; saldo: string | null }>(
      `select u.sigla as unidade, ${servicosDosPapeisSql('administrativo', 'u.id')} as adm, ${servicosDosPapeisSql('operacional', 'u.id')} as saldo from unidade u where u.id = any($1::uuid[]) order by u.sigla`,
      [[un.sb1, un.sb2, un.sb3]],
    );
    expect(rows).toEqual([
      { unidade: '1ª SB', adm: sv.sb1Expediente, saldo: sv.sb1Saldo },
      { unidade: '2ª SB', adm: sv.cbmpeExpediente, saldo: sv.cbmpeSaldo },
      { unidade: '7ª SB', adm: sv.sb1Expediente, saldo: sv.sb1Saldo },
    ]);
  });

  const ehAdm = async (servico: string, unidade: string) =>
    (await banco.query<{ e: boolean }>(`select ${ehDoPapelSql('administrativo', '$1::uuid', '$2::uuid')} as e`, [servico, unidade])).rows[0]!.e;

  it('para o registro vale o papel de qualquer unidade do caminho: a unidade com a própria cópia reconhece também o serviço de cima (Review do Opus, achado 1) e a cópia não vale fora do caminho', async () => {
    // a 1ª SB tem cópia própria do Expediente, mas uma alocação ou escala dela ainda pode usar o do CBMPE
    expect(await ehAdm(sv.sb1Expediente!, un.sb1!)).toBe(true);
    expect(await ehAdm(sv.cbmpeExpediente!, un.sb1!)).toBe(true);
    expect(await ehAdm(sv.cbmpeExpediente!, un.sb2!)).toBe(true);
    // a cópia da 1ª SB não é papel de quem está fora do caminho dela
    expect(await ehAdm(sv.sb1Expediente!, un.sb2!)).toBe(false);
    // o Saldo não é o administrativo, e o resultado é sempre verdadeiro ou falso (nunca nulo), mesmo sem linha nenhuma
    expect(await ehAdm(sv.sb1Saldo!, un.sb1!)).toBe(false);
  });

  it('a adaptação de um serviço do papel também vale como ele (a adaptação encobre a origem só no mês dela, e tem o mesmo nome)', async () => {
    const adaptado = await servico(un.sb2!, 'Expediente', { adapta_id: sv.cbmpeExpediente, adaptacao_desde: '2027-01-01' });
    expect(await ehAdm(adaptado, un.sb2!)).toBe(true);
    // a adaptação não vira linha da tabela: o papel continua sendo o original
    expect((await servicosDosPapeis(banco, un.sb2!)).administrativo).toBe(sv.cbmpeExpediente);
    expect((await servicosDoPapelNoCaminho(banco, 'administrativo', un.sb2!)).sort()).toEqual([sv.cbmpeExpediente!, adaptado].sort());
  });

  it('os serviços do papel no caminho: a cópia e o de cima para a 1ª SB; só o de cima para a 2ª SB', async () => {
    const doCaminho = await servicosDoPapelNoCaminho(banco, 'administrativo', un.sb1!);
    expect(doCaminho).toEqual(expect.arrayContaining([sv.cbmpeExpediente!, sv.sb1Expediente!]));
    // a adaptação do Expediente do CBMPE feita na 2ª SB (do teste de cima) também entra: pelo nome, qualquer Expediente contava
    expect(doCaminho).toHaveLength(3);
  });
});
