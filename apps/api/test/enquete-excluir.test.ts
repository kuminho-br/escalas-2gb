import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.123, Task 1: o administrador exclui a enquete com tudo (categorias, votos confirmados e marcas de visto); fora da exclusão o voto continua imutável. Cenário fictício (apoio-enquete).
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
const relogio = new Date('2027-03-12T12:00:00-03:00');
const IMUTAVEL = 'O voto não muda depois de confirmado.';

const matriculaDe = async (id: string) => (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [id])).rows[0]!.matricula;
const apagarMilitar = async (nome: string) => api.pedir('admin', 'DELETE', `/api/militares/${cenario.militares[nome]}`, { matricula: await matriculaDe(cenario.militares[nome]!) });
const votar = async (quem: string, op: string, enquete: { id: string; op: string }) =>
  expect((await cenario.gente[quem]!.pedir('POST', `/api/enquetes/${enquete.id}/voto`, { votos: [{ categoriaId: enquete.op, votadoId: cenario.militares[op] }] })).status, quem).toBe(201);
const excluir = (quem: 'admin' | 'gestorGb' | 'escalante', id: string) => api.pedir(quem, 'DELETE', `/api/enquetes/${id}`);
const contagem = async (tabela: 'enquete' | 'enquete_categoria' | 'enquete_voto' | 'enquete_visto', id: string) =>
  Number((await api.banco.query<{ n: number }>(`select count(*)::int as n from ${tabela} where ${tabela === 'enquete' ? 'id' : 'enquete_id'} = $1`, [id])).rows[0]!.n);
/** Uma enquete real, com dois votos confirmados e a marca de visto de um oficial. */
async function enqueteComVotos(titulo: string, abre: string, fecha: string) {
  const e = await novaEnqueteDeTeste(api, cenario, titulo, { abre, fecha });
  await votar('SDALFA', 'SDBETA', e);
  await votar('SDGAMA', 'SDBETA', e);
  await api.banco.query('insert into enquete_visto (enquete_id, usuario_id, ate_ordem) values ($1, $2, 1)', [e.id, cenario.gente.TENDELTA!.usuarioId]);
  return e;
}

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  const pronto = { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' as const };
  for (const nome of ['SDALFA', 'SDBETA', 'SDGAMA', 'SDEXTRA1', 'SDEXTRA2']) await pessoaDaEnquete(api, cenario, nome, pronto);
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('excluir a enquete', () => {
  it('exclui a enquete real com votos confirmados, e some tudo dela: categorias, votos e marcas de visto', async () => {
    const e = await enqueteComVotos('Real com votos', '2027-03-10T08:00:00-03:00', '2027-03-17T18:00:00-03:00');
    expect([await contagem('enquete', e.id), await contagem('enquete_categoria', e.id), await contagem('enquete_voto', e.id), await contagem('enquete_visto', e.id)]).toEqual([1, 2, 2, 1]);
    const r = await excluir('admin', e.id);
    expect(r.status, await r.clone().text()).toBe(204);
    expect([await contagem('enquete', e.id), await contagem('enquete_categoria', e.id), await contagem('enquete_voto', e.id), await contagem('enquete_visto', e.id)]).toEqual([0, 0, 0, 0]);
    // a auditoria registra as linhas apagadas, como em qualquer DELETE
    const apagadas = await api.banco.query<{ tabela: string }>("select distinct tabela from auditoria where acao = 'delete' and tabela in ('enquete', 'enquete_voto', 'enquete_categoria') and registro_id = any($1::text[])", [[e.id, e.op, e.adm]]);
    expect(apagadas.rows.map((x) => x.tabela).sort()).toContain('enquete');
  });

  it('a enquete de teste também é excluída', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'De teste', { deTeste: true, abre: '2027-03-11T08:00:00-03:00' });
    expect((await excluir('admin', e.id)).status).toBe(204);
    expect(await contagem('enquete', e.id)).toBe(0);
  });

  it('depois da exclusão o militar que votou pode ser apagado (antes dava 409)', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Para excluir e apagar', { abre: '2027-03-11T08:00:00-03:00', fecha: '2027-03-18T18:00:00-03:00' });
    await votar('SDEXTRA1', 'SDBETA', e);
    await votar('SDEXTRA2', 'SDBETA', e);
    expect((await apagarMilitar('SDEXTRA1')).status).toBe(409);
    expect((await excluir('admin', e.id)).status).toBe(204);
    // o voto saiu com a exclusão: o militar sai sem a recusa da 6.122, e o outro (que só votou nela) também
    const depois = await apagarMilitar('SDEXTRA1');
    expect(depois.status, await depois.clone().text()).toBe(204);
    expect((await apagarMilitar('SDEXTRA2')).status).toBe(204);
  });

  it('só o administrador exclui: outro nível dá 403 e a enquete fica', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Só o admin', { abre: '2027-03-11T09:00:00-03:00' });
    for (const quem of ['gestorGb', 'escalante'] as const) expect((await excluir(quem, e.id)).status, quem).toBe(403);
    expect(await contagem('enquete', e.id)).toBe(1);
  });

  it('a enquete que não existe (ou o endereço que não é um UUID) dá 404', async () => {
    expect((await excluir('admin', '00000000-0000-0000-0000-000000000000')).status).toBe(404);
    expect((await excluir('admin', 'nao-e-uuid')).status).toBe(404);
  });

  it('Review Focus 5: excluída a enquete aberta, o voto que chega depois recebe 404 "Enquete não encontrada." (e não 500)', async () => {
    const e = await novaEnqueteDeTeste(api, cenario, 'Aberta e excluída', { abre: '2027-03-11T10:00:00-03:00', fecha: '2027-03-19T18:00:00-03:00' });
    expect((await excluir('admin', e.id)).status).toBe(204);
    const r = await cenario.gente.SDBETA!.pedir('POST', `/api/enquetes/${e.id}/voto`, { votos: [{ categoriaId: e.op, votadoId: cenario.militares.SDGAMA }] });
    expect(r.status).toBe(404);
    expect(((await r.json()) as { erro: string }).erro).toBe('Enquete não encontrada.');
  });
});

describe('o voto continua imutável fora da exclusão', () => {
  it('Review Focus 1: um DELETE direto de voto de enquete real, sem a marca da exclusão ou com a marca de outra enquete, dá a exceção', async () => {
    const e = await enqueteComVotos('Imutável', '2027-03-11T11:00:00-03:00', '2027-03-20T18:00:00-03:00');
    const outra = await novaEnqueteDeTeste(api, cenario, 'Outra', { abre: '2027-03-11T12:00:00-03:00' });
    await expect(api.banco.query('delete from enquete_voto where enquete_id = $1', [e.id])).rejects.toThrow(IMUTAVEL);
    await expect(
      api.banco.transacao(async (tx) => {
        await tx.query("select set_config('escalas.excluir_enquete', $1, true)", [outra.id]);
        await tx.query('delete from enquete_voto where enquete_id = $1', [e.id]);
      }),
    ).rejects.toThrow(IMUTAVEL);
    await expect(api.banco.query("update enquete_voto set votado_id = votante_id where enquete_id = $1", [e.id])).rejects.toThrow();
    expect(await contagem('enquete_voto', e.id)).toBe(2);
  });

  it('Review Focus 2: a marca da exclusão não vaza: depois de excluir uma enquete, o voto de outra enquete real continua sem poder sair', async () => {
    const guardada = await enqueteComVotos('Guardada', '2027-03-11T13:00:00-03:00', '2027-03-21T18:00:00-03:00');
    const excluida = await novaEnqueteDeTeste(api, cenario, 'Excluída em seguida', { abre: '2027-03-11T14:00:00-03:00' });
    expect((await excluir('admin', excluida.id)).status).toBe(204);
    await expect(api.banco.query('delete from enquete_voto where enquete_id = $1', [guardada.id])).rejects.toThrow(IMUTAVEL);
    expect(await contagem('enquete_voto', guardada.id)).toBe(2);
    // e a exclusão dessa, esta sim, leva os votos
    expect((await excluir('admin', guardada.id)).status).toBe(204);
    expect(await contagem('enquete_voto', guardada.id)).toBe(0);
  });
});
