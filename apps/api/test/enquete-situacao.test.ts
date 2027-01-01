import type { Acompanhamento, CandidatosDaEnquete, EnqueteNaLista, MinhaEnquete } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15', { andando: true });

// 6.123, Task 5: só quem pode ser escalado (situação do rastreio de hoje com `escalavel`) vota, é votado e acompanha; quem já votou continua contado. Cenário fictício (apoio-enquete).
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
const relogio = new Date('2027-03-12T12:00:00-03:00');
const DE_OUTRA = 'Esta votação não é da sua unidade.';
const SO_OFICIAIS = 'Só os oficiais acompanham a votação.';

const minha = async (nome: string) => ((await (await cenario.gente[nome]!.pedir('GET', '/api/enquetes/minha')).json()) as MinhaEnquete);
const acompanhar = (id: string, nome = 'TENDELTA') => cenario.gente[nome]!.pedir('GET', `/api/enquetes/${id}/acompanhamento`);
const naLista = async (id: string) => ((await (await api.pedir('admin', 'GET', '/api/enquetes')).json()) as EnqueteNaLista[]).find((e) => e.id === id)!;
const paraASituacao = async (nome: string, situacao: string) => api.banco.query('update rastreio set situacao_id = $2 where militar_id = $1', [cenario.militares[nome], await situacaoDoMilitar(api.banco, situacao)]);

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  const pronto = { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' as const };
  for (const nome of ['SDALFA', 'CBBETA', 'SDRESERVA']) await pessoaDaEnquete(api, cenario, nome, nome === 'CBBETA' ? { ...pronto, posto: 'CB' } : pronto);
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'MAJAGREGADO', { posto: 'MAJ', quadro: 'QOA', unidade: 'GB', jornada: 'adm' });
  await paraASituacao('SDRESERVA', 'Reserva');
  await paraASituacao('MAJAGREGADO', 'Agregado');
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('quem está na reserva ou agregado não entra na enquete', () => {
  it('Review Focus 6: o QBMG da reserva não vê a enquete, o voto dele dá 403, e ele não é candidato nem entra no total', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Sem a reserva');
    expect(await minha('SDRESERVA')).toBeNull();
    const voto = await cenario.gente.SDRESERVA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: cenario.militares.CBBETA }, { categoriaId: e.adm, votadoId: cenario.militares.SGTGAMA }] });
    expect([voto.status, ((await voto.json()) as { erro: string }).erro]).toEqual([403, DE_OUTRA]);
    // quem está ativo vê a enquete, sem o militar da reserva entre os candidatos
    const lista = (await (await cenario.gente.SDALFA!.pedir('GET', `/api/enquetes/${e.id}/candidatos`)).json()) as CandidatosDaEnquete;
    expect(lista.map((x) => x.candidatos.map((p) => p.nomeGuerra))).toEqual([['CBBETA'], ['SGTGAMA']]);
    // o total: SDALFA, CBBETA e SGTGAMA (o da reserva e o agregado não contam)
    expect(await naLista(e.id)).toMatchObject({ votaram: 0, total: 3 });
    const acomp = (await (await acompanhar(e.id)).json()) as Acompanhamento;
    expect(acomp.participacao).toEqual({ votaram: 0, total: 3 });
    expect(acomp.faltam.map((p) => p.nomeGuerra).sort()).toEqual(['CBBETA', 'SDALFA', 'SGTGAMA']);
  });

  it('o oficial agregado não vota (mesmo com a opção ligada) nem acompanha, e o ativo vota', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Oficiais votam', { oficiaisVotam: true });
    expect(await minha('MAJAGREGADO')).toBeNull();
    const voto = await cenario.gente.MAJAGREGADO!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: cenario.militares.CBBETA }, { categoriaId: e.adm, votadoId: cenario.militares.SGTGAMA }] });
    expect([voto.status, ((await voto.json()) as { erro: string }).erro]).toEqual([403, DE_OUTRA]);
    const acomp = await acompanhar(e.id, 'MAJAGREGADO');
    expect([acomp.status, ((await acomp.json()) as { erro: string }).erro]).toEqual([403, SO_OFICIAIS]);
    // o oficial ativo entra como votante (SDALFA, CBBETA, SGTGAMA e TENDELTA)
    expect((await minha('TENDELTA'))?.papel).toBe('votante');
    expect(await naLista(e.id)).toMatchObject({ votaram: 0, total: 4 });
  });
});

describe('o que conta é o catálogo de situações, não o nome', () => {
  it('uma situação nova com `escalavel` ligado entra; a sem `escalavel`, não', async () => {
    const escalavel = await inserir(api.banco, 'situacao_militar', { nome: 'Em missão', escalavel: true });
    const parado = await inserir(api.banco, 'situacao_militar', { nome: 'Licença longa', escalavel: false });
    await pessoaDaEnquete(api, cenario, 'SDMISSAO', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
    await pessoaDaEnquete(api, cenario, 'SDPARADO', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
    await api.banco.query('update rastreio set situacao_id = $2 where militar_id = $1', [cenario.militares.SDMISSAO, escalavel]);
    await api.banco.query('update rastreio set situacao_id = $2 where militar_id = $1', [cenario.militares.SDPARADO, parado]);
    const e = await novaEnqueteDeTeste(api, cenario, 'Situações novas');
    expect((await minha('SDMISSAO'))?.papel).toBe('votante');
    expect(await minha('SDPARADO')).toBeNull();
    // SDALFA, CBBETA, SGTGAMA e SDMISSAO
    expect(await naLista(e.id)).toMatchObject({ votaram: 0, total: 4 });
  });

  it('quem votou e depois passou para a reserva continua em "votaram" (e no total), e o voto dele segue na apuração', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Votou e saiu');
    const voto = await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: cenario.militares.CBBETA }, { categoriaId: e.adm, votadoId: cenario.militares.SGTGAMA }] });
    expect(voto.status, await voto.clone().text()).toBe(201);
    await paraASituacao('SDALFA', 'Reserva');
    try {
      const acomp = (await (await acompanhar(e.id)).json()) as Acompanhamento;
      // os que ainda podem votar (CBBETA, SGTGAMA e SDMISSAO) e o que votou antes de sair
      expect(acomp.participacao).toEqual({ votaram: 1, total: 4 });
      expect(acomp.votos.map((v) => v.votante.nomeGuerra)).toEqual(['SDALFA']);
      expect(acomp.apuracao.map((a) => a.ranking.map((r) => [r.votado.nomeGuerra, r.votos]))).toEqual([[['CBBETA', 1]], [['SGTGAMA', 1]]]);
      expect(acomp.faltam.map((p) => p.nomeGuerra).sort()).toEqual(['CBBETA', 'SDMISSAO', 'SGTGAMA']);
      // ele mesmo já não vê a enquete (não é mais votante), e o voto que deu não muda
      expect(await minha('SDALFA')).toBeNull();
    } finally {
      await paraASituacao('SDALFA', 'Ativa');
    }
  });
});
