import type { CompetenciaDaUnidade, ListaDeCompetencias } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { competenciasDaUnidade } from '../src/cadastros/competencias.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.93.1, Tarefa 3 (rotas): a competência é uma unidade, com a marca "inclui as unidades de baixo"; todas somam. Dados fictícios (D7).
let api: ApiDeTeste;
const u = {} as Record<'da' | 'spt' | 'sb2', string>;
const idDe = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;
const lista = async (quem: Parameters<ApiDeTeste['pedir']>[0], unidade: string) => api.pedir(quem, 'GET', `/api/unidades/${unidade}/competencias`);
const criar = (quem: Parameters<ApiDeTeste['pedir']>[0], unidade: string, corpo: object) => api.pedir(quem, 'POST', `/api/unidades/${unidade}/competencias`, corpo);

beforeAll(async () => {
  api = await montarApi();
  u.da = await idDe('DA');
  u.sb2 = await idDe('2ª SB');
  // a Seção de Pessoal de teste, debaixo da DA (divisão, que não aparece na lotação): a unidade assessorada dela é o 2º GB
  u.spt = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPT', nome: 'Seção de Pessoal de teste', mae_id: u.da, desde: '2020-01-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('as rotas das competências', () => {
  it('o padrão ao criar é a unidade assessorada, pulando a divisão, com as de baixo ligadas', async () => {
    const r = await criar('admin', u.spt, { assunto: 'instrucao', desde: '2026-01-01' });
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ assunto: 'instrucao', alcanceUnidadeId: api.ids.gb, alcanceSigla: '2º GB', incluiAbaixo: true, daUnidadeId: u.spt, propria: true });
  });

  it('"só a unidade" desliga as de baixo; a unidade do alcance tem de existir', async () => {
    const so = await criar('admin', u.spt, { assunto: 'peculio', alcanceUnidadeId: api.ids.gb, incluiAbaixo: false, desde: '2026-01-01' });
    expect(so.status).toBe(201);
    expect(await so.json()).toMatchObject({ incluiAbaixo: false });
    const inexistente = await criar('admin', api.ids.secao, { assunto: 'escalas', alcanceUnidadeId: '00000000-0000-4000-8000-000000000000', desde: '2026-01-01' });
    expect(inexistente.status).toBe(400);
    // a antiga opção "a própria árvore" não existe mais: o corpo com `alcance` é recusado só se o contrato o proíbe; a unidade vem do alcanceUnidadeId
    expect((await criar('admin', api.ids.secao, { assunto: 'escalas', incluiAbaixo: 'talvez', desde: '2026-01-01' })).status).toBe(400);
  });

  it('o mesmo assunto na mesma unidade, com alcances diferentes, convivem; o mesmo alcance com período sobreposto é recusado, com a frase', async () => {
    const outra = await criar('admin', u.spt, { assunto: 'instrucao', alcanceUnidadeId: u.sb2, desde: '2026-01-01' });
    expect(outra.status).toBe(201);
    const repetida = await criar('admin', u.spt, { assunto: 'instrucao', alcanceUnidadeId: api.ids.gb, desde: '2026-06-01' });
    expect(repetida.status).toBe(409);
    expect((await repetida.json()).erro).toBe('Esta unidade já tem uma competência de Instrução com o mesmo alcance nesse período.');
  });

  it('a lista traz as próprias e as das unidades de baixo, todas somando (sem "vale a mais próxima")', async () => {
    const r = await lista('admin', u.spt);
    expect(r.status).toBe(200);
    const itens = ((await r.json()) as ListaDeCompetencias).competencias;
    expect(itens.every((c) => c.propria)).toBe(true);
    expect(itens.map((c) => c.assunto).sort()).toEqual(['instrucao', 'instrucao', 'peculio']);
    expect(itens[0]).not.toHaveProperty('valeAqui');
    // a de baixo vem na lista da de cima: a DA mostra as da SPT; a filha da SPT não recebe nada dela
    const filha = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPTF', nome: 'Filha da SPT', mae_id: u.spt, desde: '2020-01-01' });
    const daFilha = ((await (await lista('admin', filha)).json()) as ListaDeCompetencias).competencias;
    expect(daFilha).toEqual([]);
    const daDa = ((await (await lista('admin', u.da)).json()) as ListaDeCompetencias).competencias;
    expect(daDa.filter((c: CompetenciaDaUnidade) => !c.propria)).toHaveLength(3);
    expect(daDa.find((c: CompetenciaDaUnidade) => !c.propria)).toMatchObject({ daUnidadeId: u.spt, daUnidadeSigla: 'SPT' });
    // a de baixo mais próxima vem antes
    const neta = await inserir(api.banco, 'competencia', { unidade_id: filha, assunto: 'peculio', alcance_unidade_id: u.sb2, desde: '2026-01-01' });
    const comNeta = ((await (await lista('admin', u.da)).json()) as ListaDeCompetencias).competencias;
    expect(comNeta.map((c) => c.daUnidadeSigla)).toEqual(['SPT', 'SPT', 'SPT', 'SPTF']);
    await api.banco.query('delete from competencia where id = $1', [neta]);
  });

  it('só quem edita a estrutura cria competência: o administrador e o gestor ACIMA da unidade', async () => {
    const corpo = { assunto: 'escalas', alcanceUnidadeId: api.ids.gb, desde: '2026-01-01' };
    const doEscalante = await lista('escalante', api.ids.secao);
    expect(doEscalante.status).toBe(200);
    expect(((await doEscalante.json()) as ListaDeCompetencias).podeMudar).toBe(false);
    expect(((await (await lista('gestorGb', api.ids.secao)).json()) as ListaDeCompetencias).podeMudar).toBe(true);
    expect(((await (await lista('gestorGb', api.ids.gb)).json()) as ListaDeCompetencias).podeMudar).toBe(false);
    expect((await criar('escalante', api.ids.secao, corpo)).status).toBe(403);
    expect((await lista('semPapel', api.ids.secao)).status).toBe(403);
    expect((await criar('gestorGb', u.sb2, { ...corpo, desde: '2026-02-01', ate: '2026-12-31' })).status).toBe(201);
    expect((await criar('gestorGb', api.ids.gb, corpo)).status).toBe(403);
    expect((await criar('admin', api.ids.raiz, { ...corpo, desde: '2025-01-01', ate: '2025-12-31' })).status).toBe(201);
  });

  it('o gestor só aponta um alcance que ele mesmo alcança', async () => {
    const fora = await criar('gestorGb', api.ids.secao, { assunto: 'instrucao', alcanceUnidadeId: api.ids.raiz, desde: '2026-05-01', ate: '2026-05-31' });
    expect(fora.status).toBe(403);
    const dentro = await criar('gestorGb', api.ids.secao, { assunto: 'instrucao', alcanceUnidadeId: api.ids.gb, desde: '2026-05-01', ate: '2026-05-31' });
    expect(dentro.status).toBe(201);
  });

  it('o gestor não reativa nem muda as datas de um alcance que ele mesmo não alcança', async () => {
    const id = await inserir(api.banco, 'competencia', { unidade_id: u.sb2, assunto: 'instrucao', alcance_unidade_id: api.ids.raiz, desde: '2020-01-01', ate: '2020-12-31' });
    expect((await api.pedir('gestorGb', 'PATCH', `/api/competencias/${id}`, { ate: null })).status).toBe(403);
    expect((await api.pedir('gestorGb', 'PATCH', `/api/competencias/${id}`, { desde: '2019-06-01' })).status).toBe(403);
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${id}`, { desde: '2019-06-01' })).status).toBe(200);
    await api.banco.query('delete from competencia where id = $1', [id]);
  });

  it('unidade extinta: não ganha competência nova, e não se aponta como alcance; a que já tinha continua', async () => {
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SBX', nome: 'Seção extinta de teste', mae_id: api.ids.gb, desde: '2018-01-01', ate: '2019-12-31' });
    const nova = await criar('admin', extinta, { assunto: 'escalas', alcanceUnidadeId: api.ids.gb, desde: '2026-01-01' });
    expect(nova.status).toBe(409);
    expect((await nova.json()).erro).toBe('Esta unidade foi extinta.');
    expect((await criar('admin', u.sb2, { assunto: 'escalas', alcanceUnidadeId: extinta, desde: '2030-01-01' })).status).toBe(400);
  });

  it('edita (alcance, as de baixo e as datas), encerra e exclui a competência própria', async () => {
    const criada = await (await criar('admin', u.sb2, { assunto: 'peculio', alcanceUnidadeId: u.sb2, desde: '2026-01-01' })).json();
    const encerrada = await api.pedir('gestorGb', 'PATCH', `/api/competencias/${criada.id}`, { ate: '2026-12-31', incluiAbaixo: false });
    expect(encerrada.status).toBe(200);
    expect(await encerrada.json()).toMatchObject({ id: criada.id, ate: '2026-12-31', incluiAbaixo: false, assunto: 'peculio' });
    expect((await api.pedir('escalante', 'PATCH', `/api/competencias/${criada.id}`, { ate: '2026-06-30' })).status).toBe(403);
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${criada.id}`, {})).status).toBe(400);
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${criada.id}`, { desde: '2027-01-01' })).status).toBe(400);
    expect((await api.pedir('escalante', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(204);
    expect((await api.pedir('admin', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(404);
  });

  it('a lista da DivOp traz a competência da 1ª SB (de baixo, não própria) e a lista da unidade abaixo da 1ª SB não traz', async () => {
    const divOp = await idDe('DivOp');
    const maeAntes = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.secao])).rows[0]!.mae_id;
    await api.banco.query('update unidade set mae_id = $2 where id = $1', [api.ids.secao, divOp]);
    const abaixo = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPA', nome: 'Unidade abaixo da 1ª SB de teste', mae_id: api.ids.secao, desde: '2020-01-01' });
    const k = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: u.da, desde: '2026-01-01' });
    try {
      const hoje = hojeRecife();
      expect(await competenciasDaUnidade(api.banco, divOp, hoje)).toContainEqual(expect.objectContaining({ daUnidadeId: api.ids.secao, daUnidadeSigla: '1ª SB', propria: false, alcanceUnidadeId: u.da }));
      expect((await competenciasDaUnidade(api.banco, abaixo, hoje)).some((c) => c.daUnidadeId === api.ids.secao)).toBe(false);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [k]);
      await api.banco.query('update unidade set mae_id = $2 where id = $1', [api.ids.secao, maeAntes]);
    }
  });
});
