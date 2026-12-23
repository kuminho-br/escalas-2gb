import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { ehServicoAdministrativo, servicosDosPapeis, servicosDosPapeisSql } from '../src/cadastros/servico-do-papel.ts';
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

describe('servicosDosPapeisSql e ehServicoAdministrativo', () => {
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

  it('o serviço é o Administrativo de alguma unidade? Só o que a tabela aponta', async () => {
    expect(await ehServicoAdministrativo(banco, sv.sb1Expediente!)).toBe(true);
    expect(await ehServicoAdministrativo(banco, sv.cbmpeExpediente!)).toBe(true);
    expect(await ehServicoAdministrativo(banco, sv.sb1Saldo!)).toBe(false);
  });
});
