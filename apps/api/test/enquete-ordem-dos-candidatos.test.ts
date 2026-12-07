import type { CandidatosDaEnquete } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';

// 6.137, item 151: na votação, os candidatos vêm em ordem de antiguidade (patente mais alta primeiro; na mesma patente, o número de antiguidade, e sem número por último; por fim, o nome de guerra),
// e não em ordem alfabética. Cenário fictício (apoio-enquete): o votante é um soldado da SB1 (pronto); os candidatos são cabos e um sargento da mesma SB.
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let e: { id: string; op: string; adm: string };
const relogio = new Date('2027-03-12T12:00:00-03:00');
const antiguidade = (nome: string, n: number | null) => api.banco.query('update militar set antiguidade = $2 where id = $1', [cenario.gente[nome]!.militarId, n]);
const nomes = async (): Promise<string[]> => {
  const r = await cenario.gente.SDVOTO!.pedir('GET', `/api/enquetes/${e.id}/candidatos`);
  expect(r.status).toBe(200);
  const lista: CandidatosDaEnquete = await r.json();
  return lista.find((x) => x.categoriaId === e.op)!.candidatos.map((p) => p.nomeGuerra);
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }), { espelho: true });
  cenario = await unidadesDaEnquete(api);
  const na = (nome: string, posto: string) => pessoaDaEnquete(api, cenario, nome, { posto, quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await na('SDVOTO', 'SD');
  // os cabos: dois com número de antiguidade (5 e 2) e dois sem; o sargento, de patente mais alta, tem o nome no fim do alfabeto
  for (const nome of ['CBMARES', 'CBCOSTA', 'CBAZEVEDO', 'CBBRITO']) await na(nome, 'CB');
  await na('SGTZULU', '3º SGT');
  await antiguidade('CBMARES', 5);
  await antiguidade('CBCOSTA', 2);
  e = await novaEnqueteDeTeste(api, cenario, 'Destaques do 2º GB');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('a ordem dos candidatos da enquete (6.137, item 151)', () => {
  // Review Focus 2: a patente mais alta vem primeiro, mesmo com o nome no fim do alfabeto
  // Review Focus 1: na mesma patente, quem tem número de antiguidade vem antes de quem não tem; entre os com número, o menor primeiro
  it('a patente mais alta primeiro; na mesma patente, o número de antiguidade; sem número por último; por fim, o nome de guerra', async () => {
    expect(await nomes()).toEqual(['SGTZULU', 'CBCOSTA', 'CBMARES', 'CBAZEVEDO', 'CBBRITO']);
  });

  it('quem não tem número de antiguidade fica atrás de quem tem, na mesma patente, qualquer que seja o nome', async () => {
    const lista = await nomes();
    expect(lista.indexOf('CBMARES')).toBeLessThan(lista.indexOf('CBAZEVEDO'));
    expect(lista.indexOf('CBMARES')).toBeLessThan(lista.indexOf('CBBRITO'));
  });

  it('o número menor vem antes: com a antiguidade trocada, a ordem acompanha', async () => {
    await antiguidade('CBMARES', 1);
    expect((await nomes()).slice(0, 3)).toEqual(['SGTZULU', 'CBMARES', 'CBCOSTA']);
    await antiguidade('CBMARES', 5);
  });

  it('a resposta traz só o que trazia: id, posto, nome de guerra e lotação (nada da ordem vaza)', async () => {
    const r = await cenario.gente.SDVOTO!.pedir('GET', `/api/enquetes/${e.id}/candidatos`);
    const lista: CandidatosDaEnquete = await r.json();
    for (const p of lista.flatMap((x) => x.candidatos)) expect(Object.keys(p).sort()).toEqual(['id', 'lotacao', 'nomeGuerra', 'posto']);
  });
});
