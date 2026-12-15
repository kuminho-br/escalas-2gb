import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chaveDaCota, servicosEquivalentes } from '../src/cadastros/chave-da-cota.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.211: a chave da cota reconhece o serviço fixo pelo nome na cadeia da unidade. Cenário fictício, o do piloto: o JES existe na raiz (CBMPE), na DInter/1 e na 1ª SB, mas não na 2ª SB, que é irmã
// da 1ª SB. Dados fictícios.
let api: ApiDeTeste;
const jes: Record<'raiz' | 'dinter' | 'sb1', string> = {} as never;
let dinter: string;
let sb2: string;
let biomaRaiz: string;
let biomaDinter: string;
const MES = '2027-01';
const servico = (unidadeId: string, nome: string, tipo: string) => inserir(api.banco, 'servico', { unidade_id: unidadeId, nome, tipo, cor: '#6E56A8' });

beforeAll(async () => {
  api = await montarApi();
  dinter = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DInter/1'")).rows[0]!.id;
  // a 9ª SB (a "2ª SB" do piloto), irmã da 1ª SB, debaixo do 2º GB, sem serviço nenhum
  sb2 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  jes.raiz = await servico(api.ids.raiz, 'JES', 'pjes');
  jes.dinter = await servico(dinter, 'JES', 'pjes');
  jes.sb1 = await servico(api.ids.secao, 'JES', 'pjes');
  biomaRaiz = await servico(api.ids.raiz, 'Bioma', 'diaria');
  biomaDinter = await servico(dinter, 'Bioma', 'diaria');
});
afterAll(async () => {
  await api.fechar();
});

describe('a chave da cota', () => {
  it('o JES de CBMPE e o da DInter/1 têm a mesma chave vista da 2ª SB: o mais próximo da unidade', async () => {
    expect(await chaveDaCota(api.banco, sb2, jes.raiz, MES)).toBe(jes.dinter);
    expect(await chaveDaCota(api.banco, sb2, jes.dinter, MES)).toBe(jes.dinter);
  });

  it('o JES da 1ª SB não conta para a 2ª SB: fora da cadeia, a chave é ele mesmo (Review Focus 3)', async () => {
    expect(await chaveDaCota(api.banco, sb2, jes.sb1, MES)).toBe(jes.sb1);
    expect(await chaveDaCota(api.banco, sb2, jes.dinter, MES)).not.toBe(jes.sb1);
  });

  it('a 1ª SB, que tem o JES próprio, fica com ele como chave, também para os de cima (nada muda para quem já funcionava)', async () => {
    expect(await chaveDaCota(api.banco, api.ids.secao, jes.sb1, MES)).toBe(jes.sb1);
    expect(await chaveDaCota(api.banco, api.ids.secao, jes.dinter, MES)).toBe(jes.sb1);
    expect(await chaveDaCota(api.banco, api.ids.secao, jes.raiz, MES)).toBe(jes.sb1);
  });

  it('o serviço que não é fixo segue a regra de hoje: o de mesmo nome em outra unidade não é o mesmo', async () => {
    expect(await chaveDaCota(api.banco, sb2, biomaRaiz, MES)).toBe(biomaRaiz);
    expect(await chaveDaCota(api.banco, sb2, biomaDinter, MES)).toBe(biomaDinter);
    const emVigor = (await api.banco.query<{ v: string }>('select servico_em_vigor($1, $2, $3::date) as v', [biomaRaiz, sb2, `${MES}-01`])).rows[0]!.v;
    expect(emVigor).toBe(biomaRaiz);
  });

  it('o nome vale sem caixa e sem espaços nas pontas (RN-111)', async () => {
    // o gatilho do banco aceita o nome do fixo em qualquer caixa
    const outro = await servico(api.ids.gb, ' jes ', 'pjes');
    expect(await chaveDaCota(api.banco, sb2, outro, MES)).toBe(outro);
    expect(await chaveDaCota(api.banco, sb2, jes.raiz, MES)).toBe(outro);
    await api.banco.query('delete from servico where id = $1', [outro]);
  });
});

describe('a adaptação segue como sempre (6.98.6)', () => {
  it('o fixo que uma unidade da cadeia adapta não entra na equivalência pelo nome: a chave é o serviço em vigor no mês, com as datas da adaptação', async () => {
    const saldoRaiz = await inserir(api.banco, 'servico', { unidade_id: api.ids.raiz, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9' });
    const saldoSb1 = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9', adapta_id: saldoRaiz, adaptacao_desde: '2027-02-01' });
    // antes da adaptação vale o de cima; depois, o da seção; e a seção da outra ponta da árvore continua com o de cima
    expect(await chaveDaCota(api.banco, api.ids.secao, saldoRaiz, '2027-01')).toBe(saldoRaiz);
    expect(await chaveDaCota(api.banco, api.ids.secao, saldoRaiz, '2027-02')).toBe(saldoSb1);
    expect(await chaveDaCota(api.banco, sb2, saldoRaiz, '2027-02')).toBe(saldoRaiz);
    expect(await servicosEquivalentes(api.banco, api.ids.secao, saldoRaiz, '2027-01')).toEqual([saldoRaiz]);
  });
});

describe('os serviços equivalentes', () => {
  it('da 2ª SB, o JES de CBMPE traz os dois de cima e não o da 1ª SB', async () => {
    expect(await servicosEquivalentes(api.banco, sb2, jes.raiz, MES)).toEqual([jes.raiz, jes.dinter].sort());
    expect(await servicosEquivalentes(api.banco, sb2, jes.dinter, MES)).toEqual([jes.raiz, jes.dinter].sort());
  });

  it('da 1ª SB, os três (o próprio e os de cima); o serviço que não é fixo traz só o em vigor', async () => {
    expect(await servicosEquivalentes(api.banco, api.ids.secao, jes.sb1, MES)).toEqual([jes.raiz, jes.dinter, jes.sb1].sort());
    expect(await servicosEquivalentes(api.banco, sb2, biomaRaiz, MES)).toEqual([biomaRaiz]);
  });
});
