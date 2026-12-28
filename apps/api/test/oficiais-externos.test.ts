import type { EscalaDosOficiais, GradeDoMes, MemorialDaEscala, OficialExterno } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { escalaDaRodada, publicarOficiais, type RodadaDeTeste } from './apoio-oficiais.ts';
import { fixarHoje } from './relogio-fixo.ts';

// publicar abre a trava do passado: o relógio fica antes dos meses de 2027 destes testes
fixarHoje('2026-12-08');

// 6.313.2, regras 1 a 4 (spec 2.4): o oficial de outra unidade entra na escala dos oficiais por um vínculo próprio (`oficiais_externo`), só nela.
// Dados fictícios (D7): oficiais 1033xx-x. A escala dos oficiais é a do 2º GB; os oficiais de fora são lotados em outro grupamento (GB3).
let api: ApiDeTeste;
let rodada: RodadaDeTeste;
let gb3: string;
const posto: Record<string, string> = {};
const quadro: Record<string, string> = {};
const ids: Record<string, string> = {};
let seq = 0;

const SO_OFICIAL = 'Só oficial (QOC ou QOA) entra na escala dos oficiais.';
const SOBREPOSTO = 'Este oficial já está na escala nesse período.';
const DA_CASA = 'Este oficial já é da unidade: ele entra pela lista dos participantes.';
const OUTRA_DISTRIBUICAO = 'Só a escala dos oficiais (rodada de cotas) traz oficiais de outras unidades.';

async function militar(nome: string, antiguidade: number, opcoes: { unidade: string; quadro?: string; posto?: string; desde?: string }) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `1033${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto[opcoes.posto ?? 'CAP'], nome_guerra: nome.toUpperCase(), antiguidade });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: opcoes.unidade, jornada: 'pronto', desde: opcoes.desde ?? '2026-12-01', quadro_id: quadro[opcoes.quadro ?? 'QOC'] });
  ids[nome] = id;
  return id;
}

const externos = (escalaId = rodada.escalaId) => `/api/escalas/${escalaId}/oficiais-externos`;
const trazer = (nome: string, desde: string, ate: string | null = null, extra: object = {}, quem: 'gestorGb' | 'escalante' = 'gestorGb') =>
  api.pedir(quem, 'POST', externos(), { militarId: ids[nome], desde, ate, ...extra });
const lista = async (): Promise<OficialExterno[]> => (await api.pedir('gestorGb', 'GET', externos())).json();
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];
const rota = (mes: string, resto = '') => `/api/unidades/${api.ids.gb}/oficiais/${mes}${resto}`;
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await api.pedir('gestorGb', 'GET', rota(mes))).json();
const de = (e: EscalaDosOficiais, nome: string) => e.oficiais.find((o) => o.militarId === ids[nome]);
const marcar = (mes: string, nomes: string[]) => api.pedir('gestorGb', 'PUT', rota(mes, '/participantes'), { militarIds: nomes.map((n) => ids[n]) });
const apagarVinculos = () => api.banco.query('delete from oficiais_externo');
/** Apaga um mês aberto de teste (as cotas, as marcas e o memorial caem junto) e os lançamentos dele. */
const apagarMes = async (mes: string) => {
  await api.banco.query("delete from alocacao where data >= $1::date and data < ($1::date + interval '1 month')", [`${mes}-01`]);
  await api.banco.query('delete from oficiais_mes where mes = $1::date', [`${mes}-01`]);
};

beforeAll(async () => {
  api = await montarApi();
  for (const p of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows) posto[p.sigla] = p.id;
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  const tipoDoGb = (await api.banco.query<{ tipo: string }>('select tipo from unidade where id = $1', [api.ids.gb])).rows[0]!.tipo;
  gb3 = await inserir(api.banco, 'unidade', { tipo: tipoDoGb, sigla: 'GB3', nome: 'Terceiro grupamento', mae_id: api.ids.raiz, desde: '2020-01-01' });
  await militar('a', 1, { unidade: api.ids.gb });
  await militar('b', 2, { unidade: api.ids.gb });
  await militar('ext', 3, { unidade: gb3 });
  await militar('ext2', 4, { unidade: gb3, quadro: 'QOA' });
  await militar('praca', 5, { unidade: gb3, quadro: 'QBMG', posto: '2º SGT' });
  rodada = await escalaDaRodada(api.banco, api.ids.gb);
});
afterAll(async () => {
  await api.fechar();
});

describe('trazer, listar, mudar e tirar', () => {
  it('traz e lista: o oficial de outra unidade, com o posto, o nome de guerra, a lotação e o período', async () => {
    const r = await trazer('ext', '2027-03-10', '2027-03-31', { observacao: 'Apoio da DInter' });
    expect(r.status).toBe(201);
    const criado: OficialExterno = await r.json();
    expect(criado).toMatchObject({ militarId: ids.ext, posto: 'CAP', nomeGuerra: 'EXT', lotacao: 'GB3', desde: '2027-03-10', ate: '2027-03-31', observacao: 'Apoio da DInter' });
    expect(await lista()).toEqual([criado]);
  });

  it('o vínculo aberto (sem fim) vale: o fim é opcional', async () => {
    const r = await trazer('ext2', '2027-03-01');
    expect(r.status).toBe(201);
    expect(((await r.json()) as OficialExterno).ate).toBeNull();
  });

  it('muda o fim e tira', async () => {
    const [ext] = (await lista()).filter((x) => x.militarId === ids.ext);
    const mudou = await api.pedir('gestorGb', 'PATCH', `${externos()}/${ext!.vinculoId}`, { ate: '2027-03-20' });
    expect(mudou.status).toBe(200);
    expect(((await mudou.json()) as OficialExterno).ate).toBe('2027-03-20');
    expect((await api.pedir('gestorGb', 'PATCH', `${externos()}/${ext!.vinculoId}`, { ate: null })).status).toBe(200);
    expect((await api.pedir('gestorGb', 'PATCH', `${externos()}/${ext!.vinculoId}`, { ate: '2027-03-01' })).status).toBe(400);
    expect((await api.pedir('gestorGb', 'DELETE', `${externos()}/${ext!.vinculoId}`)).status).toBe(204);
    expect((await lista()).map((x) => x.militarId)).toEqual([ids.ext2]);
    expect((await api.pedir('gestorGb', 'DELETE', `${externos()}/${ext!.vinculoId}`)).status).toBe(404);
    await apagarVinculos();
  });
});

describe('as recusas', () => {
  it('praçaRecusa: quem não é QOC nem QOA não entra', async () => {
    expect(await erro(await trazer('praca', '2027-03-10'))).toEqual([400, SO_OFICIAL]);
    expect(await lista()).toEqual([]);
  });

  it('periodoSobrepostoRecusa: o mesmo oficial duas vezes no mesmo período (na criação e ao mudar o período)', async () => {
    expect((await trazer('ext', '2027-03-10', '2027-03-20')).status).toBe(201);
    expect(await erro(await trazer('ext', '2027-03-15', '2027-03-25'))).toEqual([400, SOBREPOSTO]);
    const segundo: OficialExterno = await (await trazer('ext', '2027-03-21', '2027-03-31')).json();
    const r = await api.pedir('gestorGb', 'PATCH', `${externos()}/${segundo.vinculoId}`, { desde: '2027-03-15' });
    expect(await erro(r)).toEqual([400, SOBREPOSTO]);
    await apagarVinculos();
  });

  it('daCasaRecusa: o oficial lotado na unidade ou numa de baixo entra pela lista dos participantes', async () => {
    expect(await erro(await trazer('a', '2027-03-10'))).toEqual([400, DA_CASA]);
    const sb = await militar('dasb', 9, { unidade: api.ids.secao });
    expect(await erro(await trazer('dasb', '2027-03-10'))).toEqual([400, DA_CASA]);
    // o oficial de teste da seção sai do cenário: os outros testes contam os oficiais do mês
    await api.banco.query('delete from rastreio where militar_id = $1', [sb]);
    await api.banco.query('delete from militar where id = $1', [sb]);
  });

  it('o fim antes do início e o militar que não existe', async () => {
    expect((await trazer('ext', '2027-03-10', '2027-03-09')).status).toBe(400);
    expect((await api.pedir('gestorGb', 'POST', externos(), { militarId: '00000000-0000-4000-8000-000000000000', desde: '2027-03-10' })).status).toBe(404);
  });

  it('outraDistribuicaoRecusa: só a escala de rodada de cotas traz oficiais de outras unidades', async () => {
    const comum = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Ordinário', titulo: 'ORDINARIO', militares_doc: 'todos', dias_doc: 'todos' });
    const r = await api.pedir('gestorGb', 'POST', externos(comum), { militarId: ids.ext, desde: '2027-03-10' });
    expect(await erro(r)).toEqual([400, OUTRA_DISTRIBUICAO]);
    expect((await api.pedir('gestorGb', 'GET', externos('00000000-0000-4000-8000-000000000000'))).status).toBe(404);
  });

  it('com oficial de outra unidade na escala, o jeito de distribuir não muda; sem ele, muda', async () => {
    const outra = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Outra rodada', titulo: 'OUTRA RODADA', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    const v = await api.pedir('gestorGb', 'POST', externos(outra), { militarId: ids.ext, desde: '2027-03-10' });
    expect(v.status).toBe(201);
    const base = { nome: 'Outra rodada', titulo: 'OUTRA RODADA', militaresDoc: 'escalados', diasDoc: 'todos' };
    const bloqueada = await api.pedir('gestorGb', 'PATCH', `/api/escalas/${outra}`, { ...base, distribuicao: 'pre_escala' });
    expect(await erro(bloqueada)).toEqual([409, 'Esta escala tem oficiais de outras unidades: tire-os antes de mudar o jeito de distribuir.']);
    expect((await api.pedir('gestorGb', 'DELETE', `${externos(outra)}/${((await v.json()) as OficialExterno).vinculoId}`)).status).toBe(204);
    expect((await api.pedir('gestorGb', 'PATCH', `/api/escalas/${outra}`, { ...base, distribuicao: 'pre_escala' })).status).toBe(200);
  });

  it('escalanteNaoTraz: quem só escala (o auxiliar, da seção ou do próprio 2º GB) não traz, não lista, não muda e não tira', async () => {
    const doGb = await entrarComo(api, { matricula: '103391-1', nome: 'ESCALANTEGB', posto: '1º SGT', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
    expect((await doGb.pedir('POST', externos(), { militarId: ids.ext, desde: '2027-03-10' })).status).toBe(403);
    expect((await doGb.pedir('GET', externos())).status).toBe(403);
    expect((await trazer('ext', '2027-03-10', null, {}, 'escalante')).status).toBe(403);
    expect((await api.pedir('escalante', 'GET', externos())).status).toBe(403);
    const v: OficialExterno = await (await trazer('ext', '2027-03-10')).json();
    expect((await api.pedir('escalante', 'PATCH', `${externos()}/${v.vinculoId}`, { ate: '2027-03-12' })).status).toBe(403);
    expect((await api.pedir('escalante', 'DELETE', `${externos()}/${v.vinculoId}`)).status).toBe(403);
    expect(await lista()).toHaveLength(1);
    await apagarVinculos();
  });
});

describe('quem só tem a competência', () => {
  it('quem tem acesso à escala só pela competência, sem nível de acesso na unidade nem acima, não traz oficial', async () => {
    // o gestor de outro grupamento, com a competência Escalas sobre o 2º GB e as unidades de baixo: escala lá (RN-32), mas a escala dos oficiais é do gestor da unidade
    const gestor3 = await entrarComo(api, { matricula: '103390-0', nome: 'GESTORGB3', posto: 'CEL', nivel: { papel: 'gestor', unidadeId: gb3 } });
    await inserir(api.banco, 'competencia', { unidade_id: gb3, assunto: 'escalas', alcance_unidade_id: api.ids.gb, inclui_abaixo: true, desde: '2026-01-01' });
    const r = await gestor3.pedir('POST', externos(), { militarId: ids.ext, desde: '2027-03-10' });
    expect(r.status).toBe(403);
    expect((await gestor3.pedir('GET', externos())).status).toBe(403);
    expect(await lista()).toEqual([]);
  });
});

describe('na rodada do mês', () => {
  it('entraNosElegiveisDoMes: o externo é elegível no mês do vínculo, e só nele; o gestor o marca como aos da casa', async () => {
    await trazer('ext', '2027-03-10', '2027-03-31');
    expect((await ler('2027-03')).oficiais.map((o) => o.nomeGuerra)).toEqual(['A', 'B', 'EXT']);
    expect((await ler('2027-02')).oficiais.map((o) => o.nomeGuerra)).toEqual(['A', 'B']);
    expect((await ler('2027-04')).oficiais.map((o) => o.nomeGuerra)).toEqual(['A', 'B']);
    const e = await ler('2027-03');
    expect(de(e, 'ext')).toMatchObject({ participa: false, lotacao: 'GB3', quadro: 'QOC', posto: 'CAP' });
    expect((await marcar('2027-03', ['a', 'b', 'ext'])).status).toBe(200);
    expect((await ler('2027-03')).oficiais.filter((o) => o.participa).map((o) => o.nomeGuerra)).toEqual(['A', 'B', 'EXT']);
    await api.banco.query('delete from oficiais_participante');
    await api.banco.query('delete from oficiais_mes');
    await apagarVinculos();
  });

  it('presencaPeloVinculo: um vínculo do dia 10 ao 31, com 3 dias de afastamento, dá presença de 19/31 (e o afastamento lançado em outra unidade conta, é o mesmo militar)', async () => {
    await trazer('ext2', '2027-03-10', '2027-03-31');
    const tipo = await inserir(api.banco, 'tipo_afastamento', { nome: 'Licença do externo' });
    expect(de(await ler('2027-03'), 'ext2')!.dias).toBe(22);
    await inserir(api.banco, 'afastamento', { militar_id: ids.ext2, tipo_afastamento_id: tipo, inicio: '2027-03-15', fim: '2027-03-17' });
    const e = await ler('2027-03');
    expect(de(e, 'ext2')!.dias).toBe(19);
    expect(de(e, 'ext2')!.afastamentos).toEqual([{ inicio: '2027-03-15', fim: '2027-03-17', tipo: 'Licença do externo' }]);
    // os da casa, lotados desde dezembro, têm o mês inteiro
    expect(de(e, 'a')!.dias).toBe(31);
    await api.banco.query('delete from afastamento');
    await apagarVinculos();
  });

  it('virar lotado da unidade no meio do mês não conta em dobro: um oficial só, com a união dos dias', async () => {
    await trazer('ext', '2027-03-01', '2027-03-31');
    // lotado do dia 16 em diante no 2º GB (a lotação anterior termina no dia 15)
    await api.banco.query("update rastreio set ate = '2027-03-15' where militar_id = $1", [ids.ext]);
    await inserir(api.banco, 'rastreio', { militar_id: ids.ext, unidade_id: api.ids.gb, jornada: 'pronto', desde: '2027-03-16', quadro_id: quadro.QOC });
    const e = await ler('2027-03');
    expect(e.oficiais.filter((o) => o.militarId === ids.ext)).toHaveLength(1);
    expect(de(e, 'ext')!.dias).toBe(31);
    expect(de(e, 'ext')!.lotacao).not.toBe('GB3');
    await api.banco.query("delete from rastreio where militar_id = $1 and unidade_id = $2", [ids.ext, api.ids.gb]);
    await api.banco.query("update rastreio set ate = null where militar_id = $1", [ids.ext]);
    await apagarVinculos();
  });

  it('o oficial que o vínculo trouxe pode participar, ser lançado, publicar e sair no memorial como os outros', async () => {
    await trazer('ext', '2027-04-01', '2027-04-30');
    expect((await marcar('2027-04', ['a', 'b', 'ext'])).status).toBe(200);
    const aberto = await api.pedir('gestorGb', 'POST', rota('2027-04', '/abrir'));
    expect(aberto.status).toBe(200);
    const e = await ler('2027-04');
    expect(de(e, 'ext')).toMatchObject({ participa: true, dias: 30 });
    expect(de(e, 'ext')!.cota).toBeGreaterThan(0);
    const lanc = await api.pedir('gestorGb', 'POST', rota('2027-04', '/lancamentos'), { dia: '2027-04-06', letra: 'A', servico: 'saldo', militarId: ids.ext });
    expect(lanc.status).toBe(200);
    const publicada = await publicarOficiais(api, rodada.escalaId, '2027-04');
    expect(publicada.status).toBe(200);
    const memorial: MemorialDaEscala = await (await api.pedir('gestorGb', 'GET', rota('2027-04', '/memorial'))).json();
    expect(memorial.servicos.map((s) => s.nomeGuerra)).toContain('EXT');
    expect(memorial.contaAtual!.participantes.map((p) => p.nomeGuerra)).toContain('EXT');
    // o PDF sai da Visualização da escala publicada: o externo está lá como os outros
    const visualizacao = await api.pedir('gestorGb', 'GET', `/api/visualizacao/escalas/${rodada.escalaId}/mes/2027-04`);
    expect(visualizacao.status).toBe(200);
    expect(JSON.stringify(await visualizacao.json())).toContain('EXT');
  });
});

describe('o vínculo e o que o oficial é no mês (revisão da 6.313.2)', () => {
  it('a presença do externo só conta os dias em que ele ainda é oficial em situação de ser escalado; sem nenhum, ele não é elegível', async () => {
    await apagarVinculos();
    const reserva = (await api.banco.query<{ id: string }>('select id from situacao_militar where not escalavel limit 1')).rows[0]!.id;
    await trazer('ext', '2027-03-01');
    // até o dia 10 ele é QOC em serviço; do dia 11 em diante está na reserva (quadro igual, situação que não deixa escalar)
    await api.banco.query("update rastreio set ate = '2027-03-10' where militar_id = $1", [ids.ext]);
    const naReserva = await inserir(api.banco, 'rastreio', { militar_id: ids.ext, unidade_id: gb3, jornada: 'pronto', desde: '2027-03-11', quadro_id: quadro.QOC, situacao_id: reserva });
    expect(de(await ler('2027-03'), 'ext')!.dias).toBe(10);
    // um vínculo só dos dias da reserva não deixa o oficial elegível
    await apagarVinculos();
    await trazer('ext', '2027-03-20', '2027-03-31');
    expect(de(await ler('2027-03'), 'ext')).toBeUndefined();
    await apagarVinculos();
    await api.banco.query('delete from rastreio where id = $1', [naReserva]);
    await api.banco.query("update rastreio set ate = null where militar_id = $1", [ids.ext]);
  });

  it('tirar ou encurtar o vínculo de quem participa de um mês aberto é recusado até ele sair da lista dos participantes', async () => {
    const v: OficialExterno = await (await trazer('ext', '2027-06-01', '2027-06-30')).json();
    expect((await marcar('2027-06', ['a', 'b', 'ext'])).status).toBe(200);
    expect((await api.pedir('gestorGb', 'POST', rota('2027-06', '/abrir'))).status).toBe(200);
    const frase = 'Este oficial participa da rodada de 06/2027: tire-o da lista dos participantes antes.';
    expect(await erro(await api.pedir('gestorGb', 'DELETE', `${externos()}/${v.vinculoId}`))).toEqual([409, frase]);
    expect(await erro(await api.pedir('gestorGb', 'PATCH', `${externos()}/${v.vinculoId}`, { desde: '2027-07-01', ate: null }))).toEqual([409, frase]);
    // nada mudou
    expect((await lista()).map((x) => [x.desde, x.ate])).toEqual([['2027-06-01', '2027-06-30']]);
    // encurtar sem sair do mês é permitido
    expect((await api.pedir('gestorGb', 'PATCH', `${externos()}/${v.vinculoId}`, { ate: '2027-06-20' })).status).toBe(200);
    // sai da lista dos participantes (as cotas se refazem) e então o vínculo sai
    expect((await marcar('2027-06', ['a', 'b'])).status).toBe(200);
    expect((await api.pedir('gestorGb', 'DELETE', `${externos()}/${v.vinculoId}`)).status).toBe(204);
    await apagarMes('2027-06');
  });

  it('o externo não pega turno num dia fora do vínculo (409); dentro do vínculo, sim', async () => {
    await trazer('ext', '2027-07-10', '2027-07-31');
    expect((await marcar('2027-07', ['a', 'b', 'ext'])).status).toBe(200);
    expect((await api.pedir('gestorGb', 'POST', rota('2027-07', '/abrir'))).status).toBe(200);
    const lancar = (dia: string, nome = 'ext') => api.pedir('gestorGb', 'POST', rota('2027-07', '/lancamentos'), { dia, letra: 'A', servico: 'saldo', militarId: ids[nome] });
    expect(await erro(await lancar('2027-07-05'))).toEqual([409, 'Este dia está fora do período deste oficial na escala. Mude o período em "Oficiais de outras unidades".']);
    expect((await lancar('2027-07-12')).status).toBe(200);
    // um oficial da casa não tem período: lança em qualquer dia do mês
    expect((await lancar('2027-07-05', 'a')).status).toBe(200);
    await apagarMes('2027-07');
    await apagarVinculos();
  });
});

describe('só na escala dos oficiais', () => {
  it('naoApareceEmOutrasEscalas: o vínculo não põe o oficial na Grade, nos candidatos das praças, na lista de Militares nem nos externos das praças; a lotação não muda', async () => {
    await apagarVinculos();
    await trazer('ext', '2027-03-01', '2027-03-31');
    const mes = '2027-03';
    const grade = async (unidade: string): Promise<GradeDoMes> => (await api.pedir('gestorGb', 'GET', `/api/unidades/${unidade}/grade/${mes}`)).json();
    for (const u of [api.ids.gb, api.ids.secao]) expect((await grade(u)).grupos.flatMap((g) => g.linhas.map((l) => l.nomeGuerra))).not.toContain('EXT');
    const militares: { nomeGuerra: string }[] = await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/militares`)).json();
    expect(militares.map((m) => m.nomeGuerra)).not.toContain('EXT');
    expect(await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/externos`)).json()).toEqual([]);
    // uma vaga das praças na 1ª SB: o oficial de fora não é candidato
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário', titulo: 'Escala', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
    const q = new URLSearchParams({ data: '2027-03-13', inicio: '08:00', fim: '20:00' });
    const candidatos: { aptos: { nomeGuerra: string }[] } = await (await api.pedir('gestorGb', 'GET', `/api/escalas/${escala}/mes/${mes}/candidatos?${q}`)).json();
    expect(candidatos.aptos.map((x) => x.nomeGuerra)).not.toContain('EXT');
    // a lotação dele é a de sempre
    const lotacao = (await api.banco.query<{ unidade_id: string }>('select unidade_id from rastreio where militar_id = $1', [ids.ext])).rows;
    expect(lotacao).toEqual([{ unidade_id: gb3 }]);
    expect((await api.banco.query('select 1 from vinculo_externo where militar_id = $1', [ids.ext])).rows).toHaveLength(0);
  });
});
