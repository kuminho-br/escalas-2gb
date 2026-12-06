import type { Acompanhamento } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { apagarMilitar, contagemParaVarios } from '../src/cadastros/apagar-militar.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';

// 6.122, revisão final: a enquete e o "apagar militar" (6.13), a limpeza dos dados de teste (6.58) e o acompanhamento depois de uma correção de lotação. Cenário fictício (apoio-enquete).
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let e: { id: string; op: string; adm: string };
const relogio = new Date('2027-03-12T12:00:00-03:00');
const COM_VOTO = 'Este militar tem voto na enquete dos destaques e não pode ser apagado.';

const matriculaDe = async (id: string) => (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [id])).rows[0]!.matricula;
const apagar = async (nome: string) => api.pedir('admin', 'DELETE', `/api/militares/${cenario.militares[nome]}`, { matricula: await matriculaDe(cenario.militares[nome]!) });
const votar = async (quem: string, op: string, enquete = e) =>
  expect((await cenario.gente[quem]!.pedir('POST', `/api/enquetes/${enquete.id}/voto`, { votos: [{ categoriaId: enquete.op, votadoId: cenario.militares[op] }] })).status, quem).toBe(201);
const sala = async () => {
  const r = await cenario.gente.TENDELTA!.pedir('GET', `/api/enquetes/${e.id}/acompanhamento`);
  expect(r.status).toBe(200);
  return (await r.json()) as Acompanhamento;
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  const pronto = { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' as const };
  for (const nome of ['SDALFA', 'SDBETA', 'SDGAMA', 'SDDELTA', 'SDCRIADOR']) await pessoaDaEnquete(api, cenario, nome, pronto);
  for (const nome of ['TESTEUM', 'TESTEDOIS']) await pessoaDaEnquete(api, cenario, nome, { ...pronto, deTeste: true });
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  e = await novaEnqueteDeTeste(api, cenario, 'Destaques do 2º GB');
  await votar('SDALFA', 'SDBETA');
  await votar('SDGAMA', 'SDBETA');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('o acompanhamento depois de uma correção de lotação', () => {
  it('a lotação corrigida para começar depois do voto não derruba a tela', async () => {
    await api.banco.query('delete from rastreio where militar_id = $1', [cenario.militares.SDGAMA]);
    expect((await sala()).votos.find((v) => v.votante.nomeGuerra === 'SDGAMA')!.votante.grupo).toBe('Sem lotação');
    await api.banco.query("insert into rastreio (militar_id, unidade_id, jornada, desde) values ($1, $2, 'pronto', '2027-03-20')", [cenario.militares.SDGAMA, cenario.ids.SB1]);
    const a = await sala();
    expect(a.votos.find((v) => v.votante.nomeGuerra === 'SDGAMA')!.votante.grupo).toBe('SB1 / GB');
    expect(a.participacao.votaram).toBe(2);
  });
});

describe('apagar militar e a limpeza dos dados de teste', () => {
  it('quem votou ou foi votado numa enquete de verdade não é apagado, e a frase diz por quê', async () => {
    for (const nome of ['SDALFA', 'SDBETA']) {
      const r = await apagar(nome);
      expect([r.status, await r.json()], nome).toEqual([409, { erro: COM_VOTO }]);
    }
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from enquete_voto')).rows[0]!.n).toBe(2);
  });

  it('apagar o militar de quem cadastrou não leva a enquete', async () => {
    const semVoto = await novaEnqueteDeTeste(api, cenario, 'Cadastrada por quem sai', { abre: '2027-04-01T08:00:00-03:00', fecha: '2027-04-08T08:00:00-03:00' });
    await api.banco.query('update enquete set criada_por = $2 where id = $1', [semVoto.id, cenario.gente.SDCRIADOR!.usuarioId]);
    expect((await apagar('SDCRIADOR')).status).toBe(204);
    expect((await api.banco.query('select criada_por from enquete where id = $1', [semVoto.id])).rows).toEqual([{ criada_por: null }]);
  });

  it('o militar sem voto é apagado como antes', async () => {
    expect((await apagar('SDDELTA')).status).toBe(204);
  });

  it('os militares de teste que votaram na enquete de teste saem na limpeza, com os votos de teste', async () => {
    const teste = await novaEnqueteDeTeste(api, cenario, 'Teste', { deTeste: true, abre: '2027-03-11T08:00:00-03:00' });
    await votar('TESTEUM', 'TESTEDOIS', teste);
    const ids = [cenario.militares.TESTEUM!, cenario.militares.TESTEDOIS!];
    await api.banco.transacao((tx) => contagemParaVarios(tx, ids, true));
    expect((await api.banco.query('select 1 from militar where id = any($1::uuid[])', [ids])).rows).toEqual([]);
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from enquete_voto where enquete_id = $1', [teste.id])).rows[0]!.n).toBe(0);
    // os votos de verdade ficam
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from enquete_voto where enquete_id = $1', [e.id])).rows[0]!.n).toBe(2);
    await expect(api.banco.transacao((tx) => apagarMilitar(tx, cenario.militares.SDALFA!))).rejects.toThrow('O voto não muda depois de confirmado.');
  });
});
