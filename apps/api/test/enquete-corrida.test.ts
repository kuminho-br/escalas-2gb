import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import type { Banco } from '../src/banco/banco.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.123, revisão final: o voto confere a enquete e só depois grava. Se o administrador exclui ou edita a enquete nesse meio tempo, o voto não pode passar com as conferências velhas. O banco de teste tem uma
// conexão só, então a corrida é feita de propósito: `entreAsConferenciasEAGravacao` roda uma vez, no começo da transação seguinte, que é a da gravação do voto (todas as conferências já passaram).
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
const relogio = new Date('2027-03-12T12:00:00-03:00');
let gancho: (() => Promise<void>) | null = null;
const MUDOU = 'A enquete mudou. Abra a votação de novo.';
const FECHADA = 'A votação não está aberta.';

const comGancho = (banco: Banco): Banco => ({
  ...banco,
  transacao: async (fn) => {
    const rodar = gancho;
    gancho = null;
    if (rodar) await rodar();
    return banco.transacao(fn);
  },
});
const entreAsConferenciasEAGravacao = (fazer: () => Promise<void>) => {
  gancho = fazer;
};
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];
const votos = (e: { op: string; adm: string }) => ({ votos: [{ categoriaId: e.op, votadoId: cenario.militares.CBBETA }, { categoriaId: e.adm, votadoId: cenario.militares.SGTGAMA }] });
const gravados = async (id: string) => Number((await api.banco.query<{ n: number }>('select count(*)::int as n from enquete_voto where enquete_id = $1', [id])).rows[0]!.n);
const corpoDaEdicao = (mudar: Record<string, unknown>) => ({
  titulo: 'Editada no meio do voto',
  unidadeId: cenario.ids.GB,
  abreEm: '2027-03-10T08:00:00-03:00',
  fechaEm: '2027-03-17T18:00:00-03:00',
  oficiaisVotam: false,
  categorias: [
    { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
    { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
  ],
  ...mudar,
});

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco: comGancho(banco), auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  await pessoaDaEnquete(api, cenario, 'SDALFA', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'CBBETA', { posto: 'CB', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('o voto que chega no meio de uma exclusão ou de uma edição', () => {
  it('Review Focus 5: a enquete excluída entre as conferências e a gravação dá 404 "Enquete não encontrada." (e não 500), e nada é gravado', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Excluída no meio do voto');
    entreAsConferenciasEAGravacao(async () => {
      expect((await api.pedir('admin', 'DELETE', `/api/enquetes/${e.id}`)).status).toBe(204);
    });
    expect(await erro(await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, votos(e)))).toEqual([404, 'Enquete não encontrada.']);
    expect(await gravados(e.id)).toBe(0);
  });

  it('a enquete editada no meio (a jornada de uma categoria troca) recusa o voto com 409, e nada é gravado', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Editada no meio do voto');
    entreAsConferenciasEAGravacao(async () => {
      const r = await api.pedir('admin', 'PUT', `/api/enquetes/${e.id}`, corpoDaEdicao({ categorias: [
        { nome: 'Destaque operacional', jornada: 'adm', arte: 'operacional' },
        { nome: 'Destaque administrativo', jornada: 'pronto', arte: 'administrativo' },
      ] }));
      expect(r.status, await r.clone().text()).toBe(200);
    });
    expect(await erro(await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, votos(e)))).toEqual([409, MUDOU]);
    expect(await gravados(e.id)).toBe(0);
  });

  it('o encerramento adiantado no meio fecha a votação para este voto (409 "A votação não está aberta.")', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Fechada no meio do voto');
    entreAsConferenciasEAGravacao(async () => {
      const r = await api.pedir('admin', 'PUT', `/api/enquetes/${e.id}`, corpoDaEdicao({ fechaEm: '2027-03-11T08:00:00-03:00' }));
      expect(r.status, await r.clone().text()).toBe(200);
    });
    expect(await erro(await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, votos(e)))).toEqual([409, FECHADA]);
    expect(await gravados(e.id)).toBe(0);
  });

  it('sem corrida, o voto passa como antes (201) e a edição seguinte vê o voto (só título e prazo)', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Sem corrida');
    const voto = await cenario.gente.SDALFA!.pedir('POST', `/api/enquetes/${e.id}/voto`, votos(e));
    expect(voto.status, await voto.clone().text()).toBe(201);
    expect(await gravados(e.id)).toBe(2);
    const r = await api.pedir('admin', 'PUT', `/api/enquetes/${e.id}`, corpoDaEdicao({ oficiaisVotam: true }));
    expect(r.status).toBe(409);
  });
});
