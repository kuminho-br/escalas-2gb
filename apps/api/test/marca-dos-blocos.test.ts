import { somarMeses, type LinhaEscala, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { entrarComo, criarMilitar, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.236: a marca "Entra nos blocos" decidida por unidade, com a trava de cima. Cenário fictício (D7): CBMPE > 2º GB > 1ª SB > uma seção abaixo dela, e um grupamento irmão do 2º GB.
// A escala é do 2º GB (a dona, com a marca "sim") e tem um serviço que considera o voluntariado em 08–20.
let api: ApiDeTeste;
let abaixo: string;
let irmao: string;
let servico: string;
let gestorSb: Pessoa;
const mes = hojeRecife().slice(0, 7);
const prox = somarMeses(mes, 1);
const MIN = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const ok = async (r: Response) => {
  expect(r.status).toBeLessThan(300);
  return (await r.json()) as { id: string };
};
let seq = 0;
/** Uma escala do 2º GB com o serviço das 08–20, ativa, com a marca da dona. */
async function escalaDoGb(monta = true): Promise<string> {
  const { id } = await ok(await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: `Escala de marca ${++seq}` }));
  await ok(await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [servico] }));
  if (!monta) await api.banco.query('update escala set monta_blocos_voluntariado = false where id = $1', [id]);
  return id;
}
const marcar = (quem: Pessoa | 'admin' | 'escalante' | 'gestorGb', unidade: string, escala: string, montaBlocos: boolean) => {
  const caminho = `/api/unidades/${unidade}/escalas/${escala}/blocos-do-voluntariado`;
  return typeof quem === 'string' ? api.pedir(quem, 'PATCH', caminho, { montaBlocos }) : quem.pedir('PATCH', caminho, { montaBlocos });
};
const corta = async (unidade: string) => (await blocosDaSecao(api.banco, unidade, mes)).some((b) => b.inicio === MIN('08:00') || b.fim === MIN('08:00'));
const linhaDe = async (unidade: string, escala: string): Promise<LinhaEscala> => {
  const lista = (await (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/escalas`)).json()) as LinhaEscala[];
  return lista.find((l) => l.id === escala)!;
};
const marcasGravadas = async (escala: string) => (await api.banco.query<{ unidade_id: string; monta: boolean }>('select unidade_id, monta from marca_de_blocos where escala_id = $1', [escala])).rows;
const travar = async (quem: 'gestorGb' | Pessoa, unidade: string) => {
  const r = typeof quem === 'string' ? await api.pedir(quem, 'POST', `/api/unidades/${unidade}/travas`, { assunto: 'voluntariado' }) : await quem.pedir('POST', `/api/unidades/${unidade}/travas`, { assunto: 'voluntariado' });
  expect(r.status).toBe(201);
};
const tirarTrava = async (unidade: string) => expect((await api.pedir('admin', 'DELETE', `/api/unidades/${unidade}/travas/voluntariado`)).status).toBe(200);

beforeAll(async () => {
  api = await montarApi();
  abaixo = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SEÇÃO MB', nome: 'Seção abaixo da 1ª SB de teste', mae_id: api.ids.secao, desde: '2020-01-01' });
  irmao = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB MB', nome: 'Terceiro Grupamento de teste', mae_id: api.ids.raiz, desde: '2020-01-01' });
  gestorSb = await entrarComo(api, { matricula: '100951-1', nome: 'GestorSB', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  servico = (await ok(await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/servicos`, { nome: 'Saldo MB', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: true }))).id;
  await ok(await api.pedir('admin', 'POST', `/api/servicos/${servico}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' }));
});
beforeEach(async () => {
  // cada teste parte limpo: as escalas dos testes anteriores saem dos blocos e não há trava
  await api.banco.query('update escala set ativa = false');
  await api.banco.query('delete from trava');
  await api.banco.query('delete from marca_de_blocos');
});
afterAll(async () => {
  await api.fechar();
});

describe('a marca "Entra nos blocos" por unidade (6.236)', () => {
  it('Review Focus 1, três níveis: a dona marca "sim", a 1ª SB desliga só para ela e a seção abaixo herda o "não" da 1ª SB', async () => {
    const e = await escalaDoGb();
    expect(await corta(api.ids.gb)).toBe(true);
    expect(await corta(api.ids.secao)).toBe(true);
    expect(await corta(abaixo)).toBe(true);

    const r = await marcar(gestorSb, api.ids.secao, e, false);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ id: e, montaBlocosVoluntariado: false, blocosDe: null });
    expect(await corta(api.ids.gb)).toBe(true);
    expect(await corta(api.ids.secao)).toBe(false);
    // a seção abaixo, sem marca própria, segue a 1ª SB
    expect(await corta(abaixo)).toBe(false);
    expect(await linhaDe(abaixo, e)).toMatchObject({ montaBlocosVoluntariado: false, blocosDe: '1ª SB' });
    expect(await marcasGravadas(e)).toEqual([{ unidade_id: api.ids.secao, monta: false }]);
  });

  it('a seção abaixo decide sozinha a marca dela, sem mexer na 1ª SB', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    expect((await marcar(gestorSb, abaixo, e, true)).status).toBe(200);
    expect(await corta(abaixo)).toBe(true);
    expect(await corta(api.ids.secao)).toBe(false);
    expect(await linhaDe(abaixo, e)).toMatchObject({ montaBlocosVoluntariado: true, blocosDe: null });
    // a marca da seção abaixo difere da que vem de cima (a da 1ª SB): a linha dela fica
    expect((await marcasGravadas(e)).length).toBe(2);
  });

  it('voltar ao valor de cima apaga a marca própria; depois a dona desligar a coluna faz a 1ª SB acompanhar', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    expect(await marcasGravadas(e)).toHaveLength(1);
    const volta = await marcar(gestorSb, api.ids.secao, e, true);
    expect(volta.status).toBe(200);
    expect(await volta.json()).toMatchObject({ montaBlocosVoluntariado: true, blocosDe: '2º GB' });
    expect(await marcasGravadas(e)).toEqual([]);
    // sem marca própria, a 1ª SB acompanha a coluna da dona
    expect((await marcar('gestorGb', api.ids.gb, e, false)).status).toBe(200);
    expect(await corta(api.ids.secao)).toBe(false);
    expect(await linhaDe(api.ids.secao, e)).toMatchObject({ montaBlocosVoluntariado: false, blocosDe: '2º GB' });
  });

  it('Review Focus 4: a dona muda a coluna depois; quem não marcou acompanha e quem marcou fica com a dele', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    // a dona desliga: a 1ª SB (marca própria "não") continua "não"; a dona religa: a 1ª SB não muda; e a seção abaixo, que acompanha a 1ª SB, também não
    await marcar('gestorGb', api.ids.gb, e, false);
    expect(await corta(api.ids.secao)).toBe(false);
    await marcar('gestorGb', api.ids.gb, e, true);
    expect(await corta(api.ids.secao)).toBe(false);
    expect(await corta(abaixo)).toBe(false);
    expect(await corta(api.ids.gb)).toBe(true);
    // o grupamento irmão não vê a escala do 2º GB: nada muda para ele
    expect(await corta(irmao)).toBe(false);
  });

  it('Review Focus 2: a trava "Voluntariado" do 2º GB recusa com 409 e guarda a marca da 1ª SB; tirar a trava a devolve', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    expect(await corta(api.ids.secao)).toBe(false);

    await travar('gestorGb', api.ids.gb);
    const recusa = await marcar(gestorSb, api.ids.secao, e, true);
    expect([recusa.status, ((await recusa.json()) as { erro: string }).erro]).toEqual([409, 'Travado por 2º GB.']);
    // sob a trava, os blocos da 1ª SB e da seção abaixo voltam ao "sim" da dona; a marca de baixo fica guardada
    expect(await corta(api.ids.secao)).toBe(true);
    expect(await corta(abaixo)).toBe(true);
    expect(await marcasGravadas(e)).toEqual([{ unidade_id: api.ids.secao, monta: false }]);
    expect(await linhaDe(api.ids.secao, e)).toMatchObject({ montaBlocosVoluntariado: true, blocosDe: '2º GB' });

    await tirarTrava(api.ids.gb);
    expect(await corta(api.ids.secao)).toBe(false);
    expect(await corta(abaixo)).toBe(false);
  });

  it('a trava da 1ª SB guarda só as marcas de baixo: a da própria 1ª SB segue valendo', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    await marcar(gestorSb, abaixo, e, true);
    expect(await corta(abaixo)).toBe(true);
    await travar(gestorSb, api.ids.secao);
    expect(await corta(api.ids.secao)).toBe(false);
    // a marca "sim" da seção abaixo fica guardada: ela volta a seguir a 1ª SB
    expect(await corta(abaixo)).toBe(false);
    expect((await marcar(gestorSb, abaixo, e, true)).status).toBe(409);
  });

  it('só o gestor grava: o escalante da 1ª SB recebe 403, e a marca não muda', async () => {
    const e = await escalaDoGb();
    expect((await marcar('escalante', api.ids.secao, e, false)).status).toBe(403);
    expect(await marcasGravadas(e)).toEqual([]);
    expect(await corta(api.ids.secao)).toBe(true);
  });

  it('escala que a unidade não vê dá 404', async () => {
    const e = await escalaDoGb();
    // o grupamento irmão não recebe a escala do 2º GB
    expect((await marcar('admin', irmao, e, false)).status).toBe(404);
    // a escala que não existe
    expect((await marcar('admin', api.ids.secao, '00000000-0000-4000-8000-000000000000', false)).status).toBe(404);
    // a rodada de cotas não desce
    const rodada = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: `Rodada de marca ${++seq}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    expect((await marcar('admin', api.ids.secao, rodada, false)).status).toBe(404);
    expect(await marcasGravadas(e)).toEqual([]);
  });

  it('a dona grava pela rota nova a coluna, como a rota de hoje', async () => {
    const e = await escalaDoGb();
    const r = await marcar('gestorGb', api.ids.gb, e, false);
    expect(r.status).toBe(200);
    const linha = (await r.json()) as LinhaEscala;
    expect(linha).toMatchObject({ id: e, montaBlocosVoluntariado: false });
    expect(linha.blocosDe ?? null).toBeNull();
    expect((await api.banco.query<{ m: boolean }>('select monta_blocos_voluntariado as m from escala where id = $1', [e])).rows[0]!.m).toBe(false);
    expect(await marcasGravadas(e)).toEqual([]);
    // a rota de hoje continua igual
    const antiga = await api.pedir('admin', 'PATCH', `/api/escalas/${e}/blocos-do-voluntariado`, { montaBlocos: true });
    expect(antiga.status).toBe(200);
    expect(await antiga.json()).toMatchObject({ montaBlocosVoluntariado: true });
  });

  it('Review Focus 3: os blocos do militar mudam com a marca da unidade dele, e não com a da dona', async () => {
    const e = await escalaDoGb();
    const doMilitar = async (id: string) => ((await (await api.pedir('admin', 'GET', `/api/militares/${id}/voluntariado/${mes}`)).json()) as VoluntariadoDoMilitar).blocos;
    const naSecao = await criarMilitar(api, { matricula: '100952-2', email: null, unidadeId: api.ids.secao });
    const noGb = await criarMilitar(api, { matricula: '100953-3', email: null, unidadeId: api.ids.gb });
    const cortado = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }];
    expect(await doMilitar(naSecao)).toEqual(cortado);
    await marcar(gestorSb, api.ids.secao, e, false);
    expect(await doMilitar(naSecao)).toEqual([{ inicio: '00:00', fim: '24:00' }]);
    expect(await doMilitar(noGb)).toEqual(cortado);
  });

  it('Review Focus 5: a adaptação nasce com a marca que valia para quem adapta', async () => {
    const e = await escalaDoGb();
    await marcar(gestorSb, api.ids.secao, e, false);
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${e}/adaptar`, { unidadeId: api.ids.secao, desde: prox });
    expect(r.status).toBe(201);
    const { id } = (await r.json()) as { id: string };
    const copia = (await api.banco.query<{ m: boolean; unidade_id: string }>('select monta_blocos_voluntariado as m, unidade_id from escala where id = $1', [id])).rows[0]!;
    expect(copia).toEqual({ m: false, unidade_id: api.ids.secao });
    // a origem não muda
    expect((await api.banco.query<{ m: boolean }>('select monta_blocos_voluntariado as m from escala where id = $1', [e])).rows[0]!.m).toBe(true);
  });

  it('a adaptação sem marca própria nasce com a marca da dona', async () => {
    const e = await escalaDoGb(false);
    const { id } = await ok(await api.pedir('escalante', 'POST', `/api/escalas/${e}/adaptar`, { unidadeId: api.ids.secao, desde: prox }));
    expect((await api.banco.query<{ m: boolean }>('select monta_blocos_voluntariado as m from escala where id = $1', [id])).rows[0]!.m).toBe(false);
  });

  it('a lista do painel: a marca que vale para a unidade, e `blocosDe` nulo com marca própria ou na própria escala, ou a sigla de quem decide', async () => {
    const e = await escalaDoGb();
    expect(await linhaDe(api.ids.secao, e)).toMatchObject({ montaBlocosVoluntariado: true, blocosDe: '2º GB', herdadoDe: '2º GB' });
    expect((await linhaDe(api.ids.gb, e)).blocosDe ?? null).toBeNull();
    await marcar(gestorSb, api.ids.secao, e, false);
    expect(await linhaDe(api.ids.secao, e)).toMatchObject({ montaBlocosVoluntariado: false, blocosDe: null });
    expect(await linhaDe(abaixo, e)).toMatchObject({ montaBlocosVoluntariado: false, blocosDe: '1ª SB' });
  });
});
