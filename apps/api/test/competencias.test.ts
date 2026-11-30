import type { ListaDeCompetencias } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alcanceDe, competenciaEmVigor } from '../src/cadastros/competencias.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.93, Tarefa 3: a herança das competências e as rotas. Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const u = {} as Record<'da' | 'dot' | 'sbt1' | 'sbt2' | 'spt' | 'sb2', string>;
const idDe = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;
const lista = async (quem: Parameters<ApiDeTeste['pedir']>[0], unidade: string) => api.pedir(quem, 'GET', `/api/unidades/${unidade}/competencias`);

beforeAll(async () => {
  api = await montarApi();
  // 2º GB > Divisão de Operações de teste (DOT) > SBT1 e SBT2; 2º GB > Divisão Administrativa (DA) > SPT (Seção de Pessoal de teste); as SBs do cadastro de teste ficam direto debaixo do 2º GB
  u.da = await idDe('DA');
  u.dot = await inserir(api.banco, 'unidade', { tipo: 'divisao', sigla: 'DOT', nome: 'Divisão de Operações de teste', mae_id: api.ids.gb, desde: '2020-01-01' });
  u.sbt1 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SBT1', nome: 'Primeira seção de teste', mae_id: u.dot, desde: '2020-01-01' });
  u.sbt2 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SBT2', nome: 'Segunda seção de teste', mae_id: u.dot, desde: '2020-01-01' });
  u.sb2 = await idDe('2ª SB');
  u.spt = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPT', nome: 'Seção de Pessoal de teste', mae_id: u.da, desde: '2020-01-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a herança das competências', () => {
  it('a competência vale para a unidade e as de baixo; a mais próxima vence', async () => {
    // só a da raiz: a SBT1 herda dela
    expect(await competenciaEmVigor(api.banco, u.sbt1, 'peculio', hoje)).toMatchObject({ alcance: 'propria_arvore', daUnidadeId: api.ids.raiz });
    // a Divisão de Operações passa a ter a sua, de alcance fixo no 2º GB: as SBs de baixo herdam a dela, e a DA (irmã) continua com a da raiz
    await inserir(api.banco, 'competencia', { unidade_id: u.dot, assunto: 'peculio', alcance: 'unidade_fixa', alcance_unidade_id: api.ids.gb, desde: '2026-01-01' });
    expect(await competenciaEmVigor(api.banco, u.sbt1, 'peculio', hoje)).toMatchObject({ alcance: 'unidade_fixa', alcanceUnidadeId: api.ids.gb, daUnidadeId: u.dot });
    expect(await competenciaEmVigor(api.banco, u.dot, 'peculio', hoje)).toMatchObject({ daUnidadeId: u.dot });
    expect(await competenciaEmVigor(api.banco, u.da, 'peculio', hoje)).toMatchObject({ daUnidadeId: api.ids.raiz });
    // outro assunto não é afetado
    expect(await competenciaEmVigor(api.banco, u.sbt1, 'instrucao', hoje)).toMatchObject({ daUnidadeId: api.ids.raiz });
  });

  it('competência que ainda não começou ou já acabou não vale', async () => {
    await inserir(api.banco, 'competencia', { unidade_id: u.sb2, assunto: 'escalas', alcance: 'propria_arvore', desde: '2999-01-01' });
    await inserir(api.banco, 'competencia', { unidade_id: u.spt, assunto: 'escalas', alcance: 'propria_arvore', desde: '2020-01-01', ate: '2020-12-31' });
    expect(await competenciaEmVigor(api.banco, u.sb2, 'escalas', hoje)).toMatchObject({ daUnidadeId: api.ids.raiz });
    expect(await competenciaEmVigor(api.banco, u.spt, 'escalas', hoje)).toMatchObject({ daUnidadeId: api.ids.raiz });
  });

  it('o alcance fixo é o mesmo para todas que herdam; o da própria árvore é relativo', async () => {
    // "peculio" da DOT é fixo no 2º GB: as duas SBs de baixo herdam o mesmo alcance
    expect(await alcanceDe(api.banco, u.sbt1, 'peculio', hoje)).toBe(api.ids.gb);
    expect(await alcanceDe(api.banco, u.sbt2, 'peculio', hoje)).toBe(api.ids.gb);
    // "instrucao" é da própria árvore, vinda da raiz: cada unidade cuida da sua
    expect(await alcanceDe(api.banco, u.sbt1, 'instrucao', hoje)).toBe(u.sbt1);
    expect(await alcanceDe(api.banco, u.sbt2, 'instrucao', hoje)).toBe(u.sbt2);
    expect(await alcanceDe(api.banco, api.ids.gb, 'instrucao', hoje)).toBe(api.ids.gb);
  });

  it('sem nenhuma competência em vigor para o assunto, o alcance é nulo', async () => {
    await api.banco.query("update competencia set ate = '2026-01-02' where unidade_id = $1 and assunto = 'instrucao'", [api.ids.raiz]);
    try {
      expect(await competenciaEmVigor(api.banco, api.ids.secao, 'instrucao', hoje)).toBeNull();
      expect(await alcanceDe(api.banco, api.ids.secao, 'instrucao', hoje)).toBeNull();
    } finally {
      await api.banco.query("update competencia set ate = null where unidade_id = $1 and assunto = 'instrucao'", [api.ids.raiz]);
    }
  });
});

describe('as rotas das competências', () => {
  it('o padrão ao criar é a unidade assessorada, pulando a divisão', async () => {
    const r = await api.pedir('admin', 'POST', `/api/unidades/${u.spt}/competencias`, { assunto: 'instrucao', desde: '2026-01-01' });
    expect(r.status).toBe(201);
    // a SPT está debaixo da DA (divisão, que não aparece na lotação): a unidade assessorada é o 2º GB
    expect(await r.json()).toMatchObject({ assunto: 'instrucao', alcance: 'unidade_fixa', alcanceUnidadeId: api.ids.gb, alcanceSigla: '2º GB', daUnidadeId: u.spt, propria: true });
    expect(await alcanceDe(api.banco, u.spt, 'instrucao', hoje)).toBe(api.ids.gb);
  });

  it('o alcance da própria árvore dispensa a unidade; o fixo pede uma unidade que exista', async () => {
    const propria = await api.pedir('admin', 'POST', `/api/unidades/${u.spt}/competencias`, { assunto: 'peculio', alcance: 'propria_arvore', desde: '2026-01-01' });
    expect(propria.status).toBe(201);
    expect(await propria.json()).toMatchObject({ alcance: 'propria_arvore', alcanceUnidadeId: null, alcanceSigla: null });
    const sem = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/competencias`, { assunto: 'escalas', alcance: 'unidade_fixa', alcanceUnidadeId: '00000000-0000-4000-8000-000000000000', desde: '2026-01-01' });
    expect(sem.status).toBe(400);
    const comProprio = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/competencias`, { assunto: 'escalas', alcance: 'propria_arvore', alcanceUnidadeId: api.ids.gb, desde: '2026-01-01' });
    expect(comProprio.status).toBe(400);
  });

  it('dois períodos sobrepostos do mesmo assunto na mesma unidade são recusados, com a frase', async () => {
    const r = await api.pedir('admin', 'POST', `/api/unidades/${u.spt}/competencias`, { assunto: 'instrucao', desde: '2026-06-01' });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Esta unidade já tem uma competência de Instrução nesse período.');
  });

  it('a lista traz as próprias e as herdadas, com a origem', async () => {
    const r = await lista('admin', u.spt);
    expect(r.status).toBe(200);
    const itens = ((await r.json()) as ListaDeCompetencias).competencias;
    const propriasDaSpt = itens.filter((c) => c.propria);
    expect(propriasDaSpt.map((c) => c.assunto).sort()).toEqual(['escalas', 'instrucao', 'peculio']);
    const herdada = itens.find((c) => !c.propria && c.assunto === 'instrucao')!;
    expect(herdada).toMatchObject({ daUnidadeId: api.ids.raiz, daUnidadeSigla: 'CBMPE', alcance: 'propria_arvore' });
    // a herdada de "instrucao" não vale aqui: a própria da SPT é mais próxima
    expect(herdada.valeAqui).toBe(false);
    expect(propriasDaSpt.find((c) => c.assunto === 'instrucao')!.valeAqui).toBe(true);
  });

  it('só quem edita a estrutura cria competência: o administrador e o gestor ACIMA da unidade', async () => {
    const corpo = { assunto: 'escalas', alcance: 'propria_arvore', desde: '2026-01-01' };
    // o escalante da 1ª SB lê a lista, mas não cria
    const doEscalante = await lista('escalante', api.ids.secao);
    expect(doEscalante.status).toBe(200);
    expect(((await doEscalante.json()) as ListaDeCompetencias).podeMudar).toBe(false);
    expect(((await (await lista('gestorGb', api.ids.secao)).json()) as ListaDeCompetencias).podeMudar).toBe(true);
    expect(((await (await lista('gestorGb', api.ids.gb)).json()) as ListaDeCompetencias).podeMudar).toBe(false);
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/competencias`, corpo)).status).toBe(403);
    // o militar comum nem lê
    expect((await lista('semPapel', api.ids.secao)).status).toBe(403);
    // o gestor do 2º GB cria numa unidade de baixo, mas não na própria (para ninguém se dar alcance a si mesmo)
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${u.sb2}/competencias`, { ...corpo, desde: '2026-02-01', ate: '2026-12-31' })).status).toBe(201);
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/competencias`, corpo)).status).toBe(403);
    // e o administrador, em qualquer uma (inclusive a raiz)
    expect((await api.pedir('admin', 'POST', `/api/unidades/${api.ids.raiz}/competencias`, { ...corpo, desde: '2025-01-01', ate: '2025-12-31' })).status).toBe(201);
  });

  it('o gestor só aponta um alcance fixo que ele mesmo alcança', async () => {
    const fora = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/competencias`, { assunto: 'instrucao', alcance: 'unidade_fixa', alcanceUnidadeId: api.ids.raiz, desde: '2026-05-01', ate: '2026-05-31' });
    expect(fora.status).toBe(403);
    const dentro = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/competencias`, { assunto: 'instrucao', alcance: 'unidade_fixa', alcanceUnidadeId: api.ids.gb, desde: '2026-05-01', ate: '2026-05-31' });
    expect(dentro.status).toBe(201);
  });

  it('o gestor não reativa nem muda as datas de um alcance fixo que ele mesmo não alcança', async () => {
    const id = await inserir(api.banco, 'competencia', { unidade_id: u.sb2, assunto: 'instrucao', alcance: 'unidade_fixa', alcance_unidade_id: api.ids.raiz, desde: '2020-01-01', ate: '2020-12-31' });
    expect((await api.pedir('gestorGb', 'PATCH', `/api/competencias/${id}`, { ate: null })).status).toBe(403);
    expect((await api.pedir('gestorGb', 'PATCH', `/api/competencias/${id}`, { desde: '2019-06-01' })).status).toBe(403);
    // o administrador pode
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${id}`, { desde: '2019-06-01' })).status).toBe(200);
    await api.banco.query('delete from competencia where id = $1', [id]);
  });

  it('unidade extinta: não ganha competência nova, e não se aponta como alcance; a que já tinha continua valendo', async () => {
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SBX', nome: 'Seção extinta de teste', mae_id: api.ids.gb, desde: '2018-01-01', ate: '2019-12-31' });
    const nova = await api.pedir('admin', 'POST', `/api/unidades/${extinta}/competencias`, { assunto: 'escalas', alcance: 'propria_arvore', desde: '2026-01-01' });
    expect(nova.status).toBe(409);
    expect((await nova.json()).erro).toBe('Esta unidade foi extinta.');
    const apontando = await api.pedir('admin', 'POST', `/api/unidades/${u.sb2}/competencias`, { assunto: 'escalas', alcance: 'unidade_fixa', alcanceUnidadeId: extinta, desde: '2030-01-01' });
    expect(apontando.status).toBe(400);
    // a competência que a unidade extinta já tinha segue valendo pela árvore (a herança não olha a extinção)
    await inserir(api.banco, 'competencia', { unidade_id: extinta, assunto: 'peculio', alcance: 'unidade_fixa', alcance_unidade_id: api.ids.gb, desde: '2018-01-01' });
    expect(await alcanceDe(api.banco, extinta, 'peculio', hoje)).toBe(api.ids.gb);
  });

  it('edita e encerra a competência própria, e a exclui; a herdada não se edita pela unidade de baixo', async () => {
    const criada = await (await api.pedir('admin', 'POST', `/api/unidades/${u.sb2}/competencias`, { assunto: 'peculio', alcance: 'propria_arvore', desde: '2026-01-01' })).json();
    const encerrada = await api.pedir('gestorGb', 'PATCH', `/api/competencias/${criada.id}`, { ate: '2026-12-31' });
    expect(encerrada.status).toBe(200);
    expect(await encerrada.json()).toMatchObject({ id: criada.id, ate: '2026-12-31', assunto: 'peculio' });
    expect((await api.pedir('escalante', 'PATCH', `/api/competencias/${criada.id}`, { ate: '2026-06-30' })).status).toBe(403);
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${criada.id}`, {})).status).toBe(400);
    expect((await api.pedir('admin', 'PATCH', `/api/competencias/${criada.id}`, { desde: '2027-01-01' })).status).toBe(400); // desde depois de até
    expect((await api.pedir('escalante', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(204);
    expect((await api.pedir('admin', 'DELETE', `/api/competencias/${criada.id}`)).status).toBe(404);
  });
});
