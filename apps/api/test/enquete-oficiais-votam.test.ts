import type { Acompanhamento, CandidatosDaEnquete, EnqueteNaLista, MinhaEnquete } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.123, Task 2: cada enquete pode deixar os oficiais (QOC e QOA) votarem; o cadastro não oferece mais "Enquete de teste". Cenário fictício (apoio-enquete): a enquete é do GB, de 10/03/2027 às 8h a 17/03/2027 às 18h.
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let gente: CenarioDaEnquete['gente'];
let relogio = new Date('2027-03-12T12:00:00-03:00');
const DENTRO = new Date('2027-03-12T12:00:00-03:00');
const DEPOIS = new Date('2027-03-18T12:00:00-03:00');
let e: { id: string; op: string; adm: string };
const VOTE_PRIMEIRO = 'Vote primeiro para acompanhar a votação.';

const minha = async (quem: string): Promise<MinhaEnquete> => (await gente[quem]!.pedir('GET', '/api/enquetes/minha')).json();
const candidatos = async (quem: string): Promise<CandidatosDaEnquete> => (await gente[quem]!.pedir('GET', `/api/enquetes/${e.id}/candidatos`)).json();
const votar = (quem: string, op: string, adm: string) =>
  gente[quem]!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: gente[op]!.militarId }, { categoriaId: e.adm, votadoId: gente[adm]!.militarId }] });
const sala = (quem: string) => gente[quem]!.pedir('GET', `/api/enquetes/${e.id}/acompanhamento`);
const visto = (quem: string) => gente[quem]!.pedir('POST', `/api/enquetes/${e.id}/visto`, { ateOrdem: 0 });
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];
const ligar = (ligada: boolean) => api.banco.query('update enquete set oficiais_votam = $2 where id = $1', [e.id, ligada]);

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  gente = cenario.gente;
  await pessoaDaEnquete(api, cenario, 'SDALFA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'CBBETA', { posto: 'CB', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'MAJEPSILON', { posto: 'MAJ', quadro: 'QOA', unidade: 'SB1', jornada: 'adm' });
  e = await novaEnqueteDeTeste(api, cenario, 'Destaques do 2º GB', { oficiaisVotam: true });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('com a opção ligada, o oficial vota', () => {
  it('o oficial que ainda não votou vê a enquete como votante (a carta do voto pendente), e o QBMG também', async () => {
    expect(await minha('TENDELTA')).toMatchObject({ papel: 'votante', meuVoto: null });
    expect(await minha('MAJEPSILON')).toMatchObject({ papel: 'votante', meuVoto: null });
    expect(await minha('SDALFA')).toMatchObject({ papel: 'votante' });
  });

  it('Review Focus 4: o oficial nunca é candidato, para ninguém; a lista dele é a mesma do QBMG, sem ele', async () => {
    for (const quem of ['SDALFA', 'TENDELTA', 'MAJEPSILON']) {
      const nomes = (await candidatos(quem)).flatMap((x) => x.candidatos.map((p) => p.nomeGuerra));
      expect(nomes, quem).not.toContain('TENDELTA');
      expect(nomes, quem).not.toContain('MAJEPSILON');
    }
    const doOficial = await candidatos('TENDELTA');
    expect(doOficial.map((x) => [x.categoriaId, x.candidatos.map((p) => p.nomeGuerra), x.foraDaLista])).toEqual([[e.op, ['CBBETA', 'SDALFA'], false], [e.adm, ['SGTGAMA'], false]]);
  });

  it('a participação conta os oficiais (no total e em quem falta), antes de qualquer voto', async () => {
    expect((await minha('SDALFA'))!.participacao).toEqual({ votaram: 0, total: 5 });
  });

  it('antes de votar, o acompanhamento e o visto recusam o oficial: "Vote primeiro para acompanhar a votação."', async () => {
    expect(await erro(await sala('TENDELTA'))).toEqual([403, VOTE_PRIMEIRO]);
    expect(await erro(await visto('TENDELTA'))).toEqual([403, VOTE_PRIMEIRO]);
    // quem não é oficial continua com a frase de sempre
    expect(await erro(await sala('SDALFA'))).toEqual([403, 'Só os oficiais acompanham a votação.']);
  });

  it('o oficial vota (201); depois do voto o papel é "oficial" (a carta do acompanhamento), o voto aparece e o acompanhamento abre', async () => {
    const r = await votar('TENDELTA', 'CBBETA', 'SGTGAMA');
    expect(r.status, await r.clone().text()).toBe(201);
    const depois = await minha('TENDELTA');
    expect(depois).toMatchObject({ papel: 'oficial' });
    expect(depois!.meuVoto!.escolhas.map((x) => x.votado.nomeGuerra)).toEqual(['CBBETA', 'SGTGAMA']);
    expect((await sala('TENDELTA')).status).toBe(200);
    expect((await visto('TENDELTA')).status).toBe(204);
  });

  it('Review Focus 3: o oficial que já votou não vota de novo ("Você já votou." 409) e o acompanhamento segue aberto', async () => {
    expect(await erro(await votar('TENDELTA', 'SDALFA', 'SGTGAMA'))).toEqual([409, 'Você já votou.']);
    expect((await sala('TENDELTA')).status).toBe(200);
  });

  it('a participação conta os oficiais: o total sobe, o voto dele conta, e quem falta traz o oficial que não votou', async () => {
    expect((await minha('SDALFA'))!.participacao).toEqual({ votaram: 1, total: 5 });
    const a = (await (await sala('TENDELTA')).json()) as Acompanhamento;
    expect(a.participacao).toEqual({ votaram: 1, total: 5 });
    expect(a.faltam.map((x) => x.nomeGuerra).sort()).toEqual(['CBBETA', 'MAJEPSILON', 'SDALFA', 'SGTGAMA']);
    expect(a.votos.map((v) => v.votante.nomeGuerra)).toEqual(['TENDELTA']);
  });

  it('encerrada a enquete, o oficial que não votou também acompanha: o papel é "oficial" e a sala abre', async () => {
    relogio = DEPOIS;
    expect(await minha('MAJEPSILON')).toMatchObject({ papel: 'oficial' });
    expect((await sala('MAJEPSILON')).status).toBe(200);
    expect((await visto('MAJEPSILON')).status).toBe(204);
    relogio = DENTRO;
  });
});

describe('com a opção desligada, nada muda', () => {
  it('o oficial é "oficial", o voto dele é recusado (403 "Esta votação não é da sua unidade.") e o acompanhamento abre sem votar', async () => {
    await ligar(false);
    try {
      expect(await minha('MAJEPSILON')).toMatchObject({ papel: 'oficial' });
      expect(await erro(await votar('MAJEPSILON', 'CBBETA', 'SGTGAMA'))).toEqual([403, 'Esta votação não é da sua unidade.']);
      expect((await sala('MAJEPSILON')).status).toBe(200);
      // os votantes de hoje (3) e o oficial que votou enquanto a opção estava ligada (a regra do "N de M" da 6.122: quem votou continua contado)
      expect((await minha('SDALFA'))!.participacao).toEqual({ votaram: 1, total: 4 });
    } finally {
      await ligar(true);
    }
  });
});

describe('o cadastro e a lista', () => {
  const nova = (extra: Record<string, unknown> = {}) => ({
    titulo: 'Outra enquete',
    unidadeId: cenario.ids.GB,
    abreEm: '2027-04-10T08:00:00-03:00',
    fechaEm: '2027-04-17T18:00:00-03:00',
    oficiaisVotam: false,
    categorias: [
      { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
      { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
    ],
    ...extra,
  });

  it('grava `oficiaisVotam` e a lista o traz; a enquete nasce sempre de verdade (nunca "de teste")', async () => {
    const r = await api.pedir('admin', 'POST', '/api/enquetes', nova({ oficiaisVotam: true }));
    expect(r.status, await r.clone().text()).toBe(201);
    const id = ((await r.json()) as { id: string }).id;
    expect((await api.banco.query('select oficiais_votam, de_teste from enquete where id = $1', [id])).rows).toEqual([{ oficiais_votam: true, de_teste: false }]);
    const lista = (await (await api.pedir('admin', 'GET', '/api/enquetes')).json()) as EnqueteNaLista[];
    expect(lista.find((x) => x.id === id)).toMatchObject({ oficiaisVotam: true, deTeste: false });
    expect(lista.find((x) => x.id === e.id)).toMatchObject({ oficiaisVotam: true });
  });

  it('o campo antigo `deTeste` é recusado (400), e o `oficiaisVotam` é obrigatório', async () => {
    const velho = await api.pedir('admin', 'POST', '/api/enquetes', { ...nova(), deTeste: false });
    expect(velho.status).toBe(400);
    expect(((await velho.json()) as { erro: string }).erro).toContain('deTeste');
    const sem = await api.pedir('admin', 'POST', '/api/enquetes', { ...nova(), oficiaisVotam: undefined });
    expect(sem.status).toBe(400);
  });
});
