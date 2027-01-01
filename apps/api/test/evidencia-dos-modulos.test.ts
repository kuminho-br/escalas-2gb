import type { ModuloEmEvidencia, ModulosDaInicial } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.183, Tarefa 1: os módulos em evidência da tela inicial. Cenário fictício (D7): o 2º GB (gestorGb) e a 1ª SB embaixo dele (gestorSb, um gestor da própria seção); o escalante da 1ª SB e o militar comum. O relógio é
// injetado: 10/03/2027 em Recife.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
let gestorSb: Pessoa;
let gb: string;
let sb: string;
let outra: string;
const evidencias = (quem: 'gestorGb' | 'escalante' | 'semPapel' | 'admin', u: string) => api.pedir(quem, 'GET', `/api/unidades/${u}/evidencias`);
const lista = async (u: string, quem: 'gestorGb' | 'escalante' | 'semPapel' | 'admin' = 'semPapel') => {
  const r = await evidencias(quem, u);
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as ModuloEmEvidencia[];
};
const por = (quem: 'gestorGb' | 'escalante' | 'semPapel' | 'admin', u: string, modulo: string, ate: string) => api.pedir(quem, 'POST', `/api/unidades/${u}/evidencias`, { modulo, ate });
const erro = async (r: Response, status: number, frase?: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  if (frase) expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  gb = api.ids.gb;
  sb = api.ids.secao;
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  gestorSb = await entrarComo(api, { matricula: '100950-1', nome: 'GESTORSB', nivel: { papel: 'gestor', unidadeId: sb } });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from modulo_em_evidencia');
});

describe('os módulos em evidência (6.183)', () => {
  // 6.222: a Gestão à vista saiu da tela inicial; uma aba ou um endereço antigo que ainda a peça recebe 404
  it('a rota antiga /api/inicio/gestao-a-vista não existe mais (404)', async () => {
    expect((await api.pedir('escalante', 'GET', `/api/inicio/gestao-a-vista?unidade=${api.ids.secao}`)).status).toBe(404);
  });

  it('o gestor põe um módulo em evidência até uma data, e a unidade e as de baixo veem', async () => {
    const r = await por('gestorGb', gb, 'visualizacao', '2027-03-20');
    expect(r.status, await r.clone().text()).toBe(201);
    const doGb = await lista(gb, 'gestorGb');
    expect(doGb).toEqual([{ id: expect.any(String), modulo: 'visualizacao', ate: '2027-03-20', postoPor: 'SD GESTORGB', daUnidade: { id: gb, sigla: '2º GB' }, podeTirar: true }]);
    // quem está na seção de baixo e a unidade irmã de baixo veem; a de cima não
    expect((await lista(sb)).map((e) => e.modulo)).toEqual(['visualizacao']);
    expect((await lista(outra)).map((e) => e.modulo)).toEqual(['visualizacao']);
    expect(await lista(api.ids.raiz)).toEqual([]);
    // o militar comum lê, mas não tira
    expect((await lista(gb, 'semPapel'))[0]!.podeTirar).toBe(false);
  });

  it('Missões e Publicações, que não têm bloco, também entram em evidência; um módulo que não existe é 400', async () => {
    expect((await por('gestorGb', gb, 'missoes', '2027-03-20')).status).toBe(201);
    expect((await por('gestorGb', gb, 'publicacoes', '2027-03-20')).status).toBe(201);
    expect((await lista(gb)).map((e) => e.modulo).sort()).toEqual(['missoes', 'publicacoes']);
    await erro(await por('gestorGb', gb, 'enquete', '2027-03-20'), 400);
  });

  it('pôr de novo o mesmo módulo na mesma unidade muda o "até", sem duplicar', async () => {
    await por('gestorGb', gb, 'quiz', '2027-03-15');
    expect((await por('gestorGb', gb, 'quiz', '2027-03-25')).status).toBe(201);
    expect(await lista(gb)).toMatchObject([{ modulo: 'quiz', ate: '2027-03-25' }]);
  });

  it('no dia seguinte ao "até", pelo dia de Recife, ele sai sozinho (Review Focus 1)', async () => {
    await por('gestorGb', gb, 'visualizacao', '2027-03-10');
    expect(await lista(gb)).toHaveLength(1);
    // 22h30 de 10/03 em Recife já é 11/03 em UTC: ainda vale
    relogio = new Date('2027-03-11T01:30:00Z');
    expect(await lista(gb)).toHaveLength(1);
    // 00h30 de 11/03 em Recife: saiu, e nada foi apagado
    relogio = new Date('2027-03-11T03:30:00Z');
    expect(await lista(gb)).toEqual([]);
    expect((await api.banco.query('select 1 from modulo_em_evidencia')).rows).toHaveLength(1);
  });

  it('a unidade de baixo vê o de cima com podeTirar falso, e o DELETE dá 403; o gestor da própria unidade tira o dela (Review Focus 2)', async () => {
    await por('gestorGb', gb, 'visualizacao', '2027-03-20');
    const [doGb] = await lista(sb);
    expect(doGb).toMatchObject({ modulo: 'visualizacao', daUnidade: { id: gb, sigla: '2º GB' }, podeTirar: false });
    const e = await gestorSb.pedir('DELETE', `/api/unidades/${sb}/evidencias/${doGb!.id}`);
    await erro(e, 403, 'Do 2º GB: só lá dá para tirar.');
    expect(await lista(sb)).toHaveLength(1);
    // pelo endereço da unidade de cima também não, e nada some
    await erro(await gestorSb.pedir('DELETE', `/api/unidades/${gb}/evidencias/${doGb!.id}`), 403);
    expect(await lista(gb)).toHaveLength(1);
    // quem é gestor lá tira
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${gb}/evidencias/${doGb!.id}`)).status).toBe(204);
    expect(await lista(sb)).toEqual([]);
  });

  it('a de baixo põe outro só para ela, e a de cima não o vê; o mesmo módulo nas duas vale o da de cima', async () => {
    await por('gestorGb', gb, 'visualizacao', '2027-03-20');
    expect((await gestorSb.pedir('POST', `/api/unidades/${sb}/evidencias`, { modulo: 'quiz', ate: '2027-03-18' })).status).toBe(201);
    expect((await gestorSb.pedir('POST', `/api/unidades/${sb}/evidencias`, { modulo: 'visualizacao', ate: '2027-03-12' })).status).toBe(201);
    const daSb = await lista(sb);
    expect(daSb.map((e) => [e.modulo, e.daUnidade.sigla, e.ate, e.podeTirar].join('|')).sort()).toEqual(['quiz|1ª SB|2027-03-18|false', 'visualizacao|2º GB|2027-03-20|false']);
    expect((await lista(gb)).map((e) => e.modulo)).toEqual(['visualizacao']);
    // o gestor da 1ª SB tira o dela (podeTirar verdadeiro para ele)
    const lidaPeloGestor = (await (await gestorSb.pedir('GET', `/api/unidades/${sb}/evidencias`)).json()) as ModuloEmEvidencia[];
    const dela = lidaPeloGestor.find((e) => e.modulo === 'quiz')!;
    expect(dela.podeTirar).toBe(true);
    expect((await gestorSb.pedir('DELETE', `/api/unidades/${sb}/evidencias/${dela.id}`)).status).toBe(204);
  });

  it('a de baixo, escondida pela de cima posta depois, volta quando a de cima vence ou é tirada (6.195)', async () => {
    const daSb = async () => (await (await gestorSb.pedir('GET', `/api/unidades/${sb}/evidencias`)).json()) as ModuloEmEvidencia[];
    const aDaSb = [{ modulo: 'visualizacao', ate: '2027-03-20', daUnidade: { id: sb, sigla: '1ª SB' }, podeTirar: true }];
    expect((await gestorSb.pedir('POST', `/api/unidades/${sb}/evidencias`, { modulo: 'visualizacao', ate: '2027-03-20' })).status).toBe(201);
    expect((await por('gestorGb', gb, 'visualizacao', '2027-03-11')).status).toBe(201);
    expect(await daSb()).toMatchObject([{ modulo: 'visualizacao', ate: '2027-03-11', daUnidade: { id: gb }, podeTirar: false }]);
    // venceu a de cima: a de baixo volta a aparecer
    relogio = new Date('2027-03-12T15:00:00Z');
    expect(await daSb()).toMatchObject(aDaSb);
    // a de cima é posta de novo e depois tirada: a de baixo volta a aparecer
    expect((await por('gestorGb', gb, 'visualizacao', '2027-03-25')).status).toBe(201);
    const [doGb] = await lista(gb);
    expect(await daSb()).toMatchObject([{ daUnidade: { id: gb } }]);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${gb}/evidencias/${doGb!.id}`)).status).toBe(204);
    expect(await daSb()).toMatchObject(aDaSb);
  });

  it('o escalante e o militar comum recebem 403 no POST e no DELETE; a unidade que não existe, 404', async () => {
    await por('gestorGb', gb, 'quiz', '2027-03-20');
    const [q] = await lista(sb);
    await erro(await por('escalante', sb, 'visualizacao', '2027-03-20'), 403);
    await erro(await por('semPapel', sb, 'visualizacao', '2027-03-20'), 403);
    await erro(await api.pedir('escalante', 'DELETE', `/api/unidades/${gb}/evidencias/${q!.id}`), 403);
    await erro(await por('gestorGb', '00000000-0000-4000-8000-000000000000', 'quiz', '2027-03-20'), 404);
    expect((await api.banco.query('select 1 from modulo_em_evidencia')).rows).toHaveLength(1);
  });

  it('o "até" antes de hoje dá 400, e hoje vale; uma data que não é data também é 400', async () => {
    await erro(await por('gestorGb', gb, 'quiz', '2027-03-09'), 400);
    await erro(await por('gestorGb', gb, 'quiz', '2027-02-30'), 400);
    await erro(await por('gestorGb', gb, 'quiz', 'amanhã'), 400);
    expect((await por('gestorGb', gb, 'quiz', '2027-03-10')).status).toBe(201);
    expect((await api.banco.query('select 1 from modulo_em_evidencia')).rows).toHaveLength(1);
  });

  it('tirar o que não existe, ou o de uma unidade que não é a da rota nem de cima dela, é 404', async () => {
    await por('gestorGb', gb, 'quiz', '2027-03-20');
    const [q] = await lista(gb);
    await erro(await api.pedir('gestorGb', 'DELETE', `/api/unidades/${gb}/evidencias/00000000-0000-4000-8000-000000000000`), 404);
    // o do 2º GB (de cima) não se tira pela rota da 1ª SB: 403
    await erro(await gestorSb.pedir('DELETE', `/api/unidades/${sb}/evidencias/${q!.id}`), 403);
    // o de uma unidade irmã (a 2ª SB) não existe para a rota da 1ª SB: 404
    const dela = await inserirDe(outra);
    await erro(await gestorSb.pedir('DELETE', `/api/unidades/${sb}/evidencias/${dela}`), 404);
  });

  it('a tela inicial lê as evidências e as imagens de uma vez, pela unidade de trabalho', async () => {
    await por('gestorGb', gb, 'visualizacao', '2027-03-20');
    const r = await api.pedir('semPapel', 'GET', `/api/inicio/modulos?unidade=${sb}`);
    expect(r.status, await r.clone().text()).toBe(200);
    const m = (await r.json()) as ModulosDaInicial;
    expect(m.evidencias.map((e) => e.modulo)).toEqual(['visualizacao']);
    expect(m.imagens.map((i) => i.origem)).toEqual(Array(10).fill('arte'));
    // sem unidade válida, nada
    expect(await (await api.pedir('semPapel', 'GET', '/api/inicio/modulos')).json()).toEqual({ evidencias: [], imagens: [] });
  });
});

async function inserirDe(unidade: string): Promise<string> {
  const { rows } = await api.banco.query<{ id: string }>("insert into modulo_em_evidencia (unidade_id, modulo, ate) values ($1, 'quiz', '2027-03-30') returning id", [unidade]);
  return rows[0]!.id;
}
