import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chaveDaCota } from '../src/cadastros/chave-da-cota.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.307.2: a chave da cota é o serviço em vigor da unidade no mês (o id), e não mais o serviço fixo de mesmo nome da cadeia (6.211). Cenário fictício, o do piloto: o JES existe na raiz (CBMPE), na DInter/1
// e na 1ª SB (o modelo antigo, que as fusões da 6.301 desfizeram), mas não na 2ª SB, que é irmã da 1ª SB. O nome não junta nenhum. Dados fictícios.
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
  it('o JES de cada unidade é a própria chave, visto de qualquer unidade: o nome não junta os serviços', async () => {
    for (const unidade of [sb2, api.ids.secao, dinter]) {
      for (const id of [jes.raiz, jes.dinter, jes.sb1]) expect(await chaveDaCota(api.banco, unidade, id, MES)).toBe(id);
    }
  });

  it('o serviço de mesmo nome em outra unidade não é o mesmo (nem o diária)', async () => {
    expect(await chaveDaCota(api.banco, sb2, biomaRaiz, MES)).toBe(biomaRaiz);
    expect(await chaveDaCota(api.banco, sb2, biomaDinter, MES)).toBe(biomaDinter);
    const emVigor = (await api.banco.query<{ v: string }>('select servico_em_vigor($1, $2, $3::date) as v', [biomaRaiz, sb2, `${MES}-01`])).rows[0]!.v;
    expect(emVigor).toBe(biomaRaiz);
  });

  it('o nome em outra caixa e com espaços nas pontas também não junta', async () => {
    const outro = await servico(api.ids.gb, ' jes ', 'pjes');
    expect(await chaveDaCota(api.banco, sb2, outro, MES)).toBe(outro);
    expect(await chaveDaCota(api.banco, sb2, jes.raiz, MES)).toBe(jes.raiz);
    await api.banco.query('delete from servico where id = $1', [outro]);
  });
});

describe('a adaptação segue como sempre (6.98.6)', () => {
  it('a chave é o serviço em vigor no mês, com as datas da adaptação', async () => {
    const saldoRaiz = await inserir(api.banco, 'servico', { unidade_id: api.ids.raiz, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9' });
    const saldoSb1 = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9', adapta_id: saldoRaiz, adaptacao_desde: '2027-02-01' });
    // antes da adaptação vale o de cima; depois, o da seção; e a seção da outra ponta da árvore continua com o de cima
    expect(await chaveDaCota(api.banco, api.ids.secao, saldoRaiz, '2027-01')).toBe(saldoRaiz);
    expect(await chaveDaCota(api.banco, api.ids.secao, saldoRaiz, '2027-02')).toBe(saldoSb1);
    expect(await chaveDaCota(api.banco, sb2, saldoRaiz, '2027-02')).toBe(saldoRaiz);
  });
});
