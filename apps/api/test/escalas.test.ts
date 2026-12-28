import { mesPorExtenso, somarMeses, type Escala, type LinhaEscala, type Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

let api: ApiDeTeste;
let outraSecao: string;
let pronto: Servico; // A e B
let expediente: Servico; // U
let bioma: Servico; // A, B e C
let servicoAlheio: string;
let abt: string; // guarnição ativa
let ar: string; // guarnição desativada
let guarnicaoAlheia: string;
const atual = hojeRecife().slice(0, 7);
const proximo = somarMeses(atual, 1);
const passado = somarMeses(atual, -1);
const F1 = { inicio: '08:00', fim: '20:00' };
const F2 = { inicio: '20:00', fim: '08:00' };
const secao = () => `/api/unidades/${api.ids.secao}`;

async function servico(nome: string, tipo: string, turnos: [string, string, string][]): Promise<Servico> {
  let s: Servico = await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json();
  for (const [letra, inicio, fim] of turnos) s = await (await api.pedir('escalante', 'POST', `/api/servicos/${s.id}/turnos`, { letra, inicio, fim })).json();
  return s;
}
async function guarnicao(nome: string, ativa = true): Promise<string> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa, composicao: [] },
  });
  return (await r.json()).id;
}
async function criar(nome: string): Promise<Escala> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome });
  expect(r.status).toBe(201);
  return r.json();
}
const servicosDa = (id: string, servicoIds: string[]) => api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds });
const vinculos = (id: string, mes: string, itens: unknown[]) => api.pedir('escalante', 'PUT', `/api/escalas/${id}/vinculos/${mes}`, { itens });

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // a 2ª SB da carga base (a sigla não se repete entre irmãs)
  pronto = await servico('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  expediente = await servico('Expediente', 'ordinario', [['A', '08:00', '16:00']]);
  bioma = await servico('Bioma', 'diaria', [['A', '00:00', '08:00'], ['B', '08:00', '16:00'], ['C', '16:00', '00:00']]);
  servicoAlheio = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Alheio', tipo: 'ordinario', cor: '#000000' });
  abt = await guarnicao('ABT');
  ar = await guarnicao('AR', false);
  guarnicaoAlheia = await inserir(api.banco, 'guarnicao', { unidade_id: outraSecao, nome: 'Alheia' });
});
afterAll(async () => {
  await api.fechar();
});

describe('escalas', () => {
  it('nova escala nasce com título ESCALA <NOME>, só escalados e todos os dias', async () => {
    const e = await criar('Defensoria');
    expect(e).toMatchObject({ nome: 'Defensoria', titulo: 'ESCALA DEFENSORIA', militaresDoc: 'escalados', diasDoc: 'todos', ativa: true, distribuicao: 'pre_escala', servicos: [], faixas: [], comLetra: true, vinculos: [], montaBlocosVoluntariado: true });
    const lista: LinhaEscala[] = await (await api.pedir('escalante', 'GET', `${secao()}/escalas`)).json();
    expect(lista.find((x) => x.id === e.id)).toEqual({ id: e.id, nome: 'Defensoria', ativa: true, servicos: [], comRodizio: false, montaBlocosVoluntariado: true, distribuicao: 'pre_escala', herdadoDe: null });
  });

  it('editar identificação', async () => {
    const e = await criar('CPRH');
    const r = await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { nome: 'CPRH', titulo: 'ESCALA DE SERVIÇO CPRH', militaresDoc: 'todos', diasDoc: 'com_escalados' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ titulo: 'ESCALA DE SERVIÇO CPRH', militaresDoc: 'todos', diasDoc: 'com_escalados' });
  });

  it('o serviço do militar no PDF (6.285): começa em Sim na escala nova e na que já existia; editar sem o campo não muda; com ele, grava; o que não é sim ou não é 400', async () => {
    const e = await criar('Com serviço no PDF');
    expect(e.servicoNoPdf).toBe(true);
    const antiga = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Antiga do serviço', titulo: 'ESCALA ANTIGA', militares_doc: 'todos', dias_doc: 'todos' });
    expect(((await (await api.pedir('escalante', 'GET', `/api/escalas/${antiga}`)).json()) as Escala).servicoNoPdf).toBe(true);
    const base = { nome: 'Com serviço no PDF', titulo: 'ESCALA COM SERVIÇO', militaresDoc: 'escalados', diasDoc: 'todos' };
    const editar = (extra: object) => api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { ...base, ...extra });
    const lido = async () => ((await (await api.pedir('escalante', 'GET', `/api/escalas/${e.id}`)).json()) as Escala).servicoNoPdf;
    const desligada = await editar({ servicoNoPdf: false });
    expect([desligada.status, ((await desligada.json()) as Escala).servicoNoPdf]).toEqual([200, false]);
    expect(await lido()).toBe(false);
    expect((await editar({})).status).toBe(200);
    expect(await lido()).toBe(false);
    expect((await editar({ servicoNoPdf: true })).status).toBe(200);
    expect(await lido()).toBe(true);
    expect((await editar({ servicoNoPdf: 'sim' })).status).toBe(400);
    expect(await lido()).toBe(true);
  });

  it('o resumo por militar no documento (6.173): começa em Sim na escala nova e na que já existia; editar sem o campo não muda; com ele, grava; o que não é sim ou não é 400', async () => {
    const e = await criar('Com resumo');
    expect(e.resumoPorMilitar).toBe(true);
    // a escala de antes da migração: gravada só com as colunas antigas
    const antiga = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Antiga do resumo', titulo: 'ESCALA ANTIGA', militares_doc: 'todos', dias_doc: 'todos' });
    expect(((await (await api.pedir('escalante', 'GET', `/api/escalas/${antiga}`)).json()) as Escala).resumoPorMilitar).toBe(true);
    const base = { nome: 'Com resumo', titulo: 'ESCALA COM RESUMO', militaresDoc: 'escalados', diasDoc: 'todos' };
    const editar = (extra: object) => api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { ...base, ...extra });
    const lido = async () => ((await (await api.pedir('escalante', 'GET', `/api/escalas/${e.id}`)).json()) as Escala).resumoPorMilitar;
    const desligada = await editar({ resumoPorMilitar: false });
    expect([desligada.status, ((await desligada.json()) as Escala).resumoPorMilitar]).toEqual([200, false]);
    expect(await lido()).toBe(false);
    // sem o campo, a edição não o muda
    expect((await editar({})).status).toBe(200);
    expect(await lido()).toBe(false);
    expect((await editar({ resumoPorMilitar: true })).status).toBe(200);
    expect(await lido()).toBe(true);
    expect((await editar({ resumoPorMilitar: 'sim' })).status).toBe(400);
    expect(await lido()).toBe(true);
  });

  it('quem assina a escala (6.161.1): o PATCH grava o assinante e a função, e a leitura os devolve com o posto e o nome de guerra; sem os campos, a edição não os apaga; null tira; a função só com espaços vira null', async () => {
    const e = await criar('Com assinante');
    expect(e).toMatchObject({ assinante: null, assinanteFuncao: null });
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const militarId = await inserir(api.banco, 'militar', { matricula: '107501-1', posto_grad_id: posto, nome_guerra: 'ASSINA', nome_completo: 'JOAO DA SILVA ASSINA', de_teste: true });
    const base = { nome: 'Com assinante', titulo: 'ESCALA COM ASSINANTE', militaresDoc: 'escalados', diasDoc: 'todos' };
    const editar = (extra: object) => api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { ...base, ...extra });
    const lido = async () => (await (await api.pedir('escalante', 'GET', `/api/escalas/${e.id}`)).json()) as Escala;
    const gravada = await editar({ assinanteId: militarId, assinanteFuncao: '  Comandante da 1ª SB ' });
    expect(gravada.status).toBe(200);
    expect(await gravada.json()).toMatchObject({ assinante: { militarId, posto: 'SD', nomeGuerra: 'ASSINA' }, assinanteFuncao: 'Comandante da 1ª SB' });
    expect(await lido()).toMatchObject({ assinante: { militarId, posto: 'SD', nomeGuerra: 'ASSINA' }, assinanteFuncao: 'Comandante da 1ª SB' });
    // Review Focus 1: o PATCH de antes (sem os campos novos) não apaga o assinante nem a função
    expect((await editar({})).status).toBe(200);
    expect(await lido()).toMatchObject({ assinante: { militarId }, assinanteFuncao: 'Comandante da 1ª SB' });
    // Review Focus 2: a função só com espaços vira null
    expect((await editar({ assinanteFuncao: '   ' })).status).toBe(200);
    expect(await lido()).toMatchObject({ assinante: { militarId }, assinanteFuncao: null });
    // tirar a escolha: null apaga o militar (a função, se mandada, segue o que veio)
    expect((await editar({ assinanteId: null, assinanteFuncao: 'Chefe da seção' })).status).toBe(200);
    expect(await lido()).toMatchObject({ assinante: null, assinanteFuncao: 'Chefe da seção' });
    // a função passa de 80 caracteres: 400
    expect((await editar({ assinanteFuncao: 'x'.repeat(81) })).status).toBe(400);
    // Review Focus 3: o militar apagado deixa a escala sem assinante
    expect((await editar({ assinanteId: militarId })).status).toBe(200);
    await api.banco.query('delete from militar where id = $1', [militarId]);
    expect(await lido()).toMatchObject({ assinante: null });
  });

  it('quem assina a escala: o militar que não existe dá 400 no campo, e nada é gravado', async () => {
    const e = await criar('Assinante inexistente');
    const r = await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { nome: 'Assinante inexistente', titulo: 'ESCALA X', militaresDoc: 'escalados', diasDoc: 'todos', assinanteId: '00000000-0000-4000-8000-000000000000', assinanteFuncao: 'Comandante' });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ campos: { assinanteId: 'Escolha um militar da lista.' } });
    expect(await (await api.pedir('escalante', 'GET', `/api/escalas/${e.id}`)).json()).toMatchObject({ assinante: null, assinanteFuncao: null, titulo: expect.not.stringMatching(/^ESCALA X$/) });
  });

  it('o jeito de distribuir (6.27): editar sem ele não muda; com ele, grava e aparece na lista; um valor que não existe é 400', async () => {
    const e = await criar('Rodada');
    const base = { nome: 'Rodada', titulo: 'ESCALA RODADA', militaresDoc: 'escalados', diasDoc: 'todos' };
    expect(((await (await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, base)).json()) as { distribuicao: string }).distribuicao).toBe('pre_escala');
    const r = await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { ...base, distribuicao: 'rodada_de_cotas' });
    expect(r.status).toBe(200);
    expect((await r.json()).distribuicao).toBe('rodada_de_cotas');
    const lista: LinhaEscala[] = await (await api.pedir('escalante', 'GET', `${secao()}/escalas`)).json();
    expect(lista.find((x) => x.id === e.id)!.distribuicao).toBe('rodada_de_cotas');
    // editar de novo sem o campo mantém a rodada de cotas
    expect(((await (await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, base)).json()) as { distribuicao: string }).distribuicao).toBe('rodada_de_cotas');
    expect((await api.pedir('escalante', 'PATCH', `/api/escalas/${e.id}`, { ...base, distribuicao: 'sorteio' })).status).toBe(400);
  });

  it('revisão final da 6.27: o jeito de distribuir não muda com militares escalados nem com mês de oficiais gravado (409), e muda quando a escala está vazia', async () => {
    const militar = (await api.banco.query<{ id: string }>('select id from militar limit 1')).rows[0]!.id;
    const comAlocacao = await criar('Com alocação');
    await servicosDa(comAlocacao.id, [pronto.id]);
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: comAlocacao.id, servico_id: pronto.id, turno_id: pronto.turnos[0]!.id, data: `${atual}-10`, origem: 'manual' });
    const base = { nome: 'Com alocação', titulo: 'ESCALA COM ALOCAÇÃO', militaresDoc: 'escalados', diasDoc: 'todos' };
    const r = await api.pedir('escalante', 'PATCH', `/api/escalas/${comAlocacao.id}`, { ...base, distribuicao: 'rodada_de_cotas' });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Esta escala já tem militares escalados ou um mês dos oficiais: o jeito de distribuir não muda.');
    // a mesma escala com o mesmo valor segue editável, e a vazia troca
    expect((await api.pedir('escalante', 'PATCH', `/api/escalas/${comAlocacao.id}`, { ...base, distribuicao: 'pre_escala' })).status).toBe(200);
    const vazia = await criar('Vazia');
    expect((await api.pedir('escalante', 'PATCH', `/api/escalas/${vazia.id}`, { nome: 'Vazia', titulo: 'ESCALA VAZIA', militaresDoc: 'escalados', diasDoc: 'todos', distribuicao: 'rodada_de_cotas' })).status).toBe(200);
    await inserir(api.banco, 'oficiais_mes', { unidade_id: api.ids.secao, escala_id: vazia.id, mes: `${atual}-01` });
    const volta = await api.pedir('escalante', 'PATCH', `/api/escalas/${vazia.id}`, { nome: 'Vazia', titulo: 'ESCALA VAZIA', militaresDoc: 'escalados', diasDoc: 'todos', distribuicao: 'pre_escala' });
    expect(volta.status).toBe(409);
  });

  it('reúne serviços na ordem e devolve as faixas', async () => {
    const e = await criar('Ordinário');
    const r = await servicosDa(e.id, [expediente.id, pronto.id]);
    expect(r.status).toBe(200);
    const f: Escala = await r.json();
    expect(f.servicos.map((s) => s.nome)).toEqual(['Expediente', 'Pronto']);
    // o A do Expediente (08h–16h) e o A do Pronto (08h–20h) têm horários diferentes: a letra deixa de acompanhar as colunas
    expect(f.faixas.map((x) => `${x.inicio}-${x.fim}`)).toEqual(['08:00-16:00', '08:00-20:00', '20:00-08:00']);
    expect(f.comLetra).toBe(false);
    const outra: Escala = await (await servicosDa(e.id, [pronto.id, expediente.id])).json();
    expect(outra.servicos.map((s) => s.nome)).toEqual(['Pronto', 'Expediente']);
    const lista: LinhaEscala[] = await (await api.pedir('escalante', 'GET', `${secao()}/escalas`)).json();
    expect(lista.find((x) => x.id === e.id)?.servicos).toEqual(['Pronto', 'Expediente']);
  });

  it('serviço de outra unidade é 400', async () => {
    const e = await criar('Com Alheio');
    const r = await servicosDa(e.id, [servicoAlheio]);
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toHaveProperty('servicoIds');
  });

  it('tirar serviço com alocação é 409', async () => {
    const e = await criar('Com Gente');
    await servicosDa(e.id, [pronto.id, expediente.id]);
    const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-E', nome: 'Soldado E', ordem: 951 });
    const militar = await inserir(api.banco, 'militar', { matricula: '100998-2', posto_grad_id: posto, nome_guerra: 'ESCALADO' });
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: e.id, servico_id: expediente.id, turno_id: expediente.turnos[0]!.id, data: '2026-12-01', origem: 'manual' });
    const r = await servicosDa(e.id, [pronto.id]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O serviço Expediente já tem militares escalados nesta escala.');
  });

  it('tirar serviço sem alocação deixa o vínculo da faixa que sumiu', async () => {
    const e = await criar('Órfã');
    await servicosDa(e.id, [bioma.id]);
    expect((await vinculos(e.id, atual, [{ guarnicaoId: abt, inicio: '16:00', fim: '00:00' }])).status).toBe(200);
    const f: Escala = await (await servicosDa(e.id, [pronto.id])).json();
    expect(f.faixas.map((x) => `${x.inicio}-${x.fim}`)).toEqual(['08:00-20:00', '20:00-08:00']);
    expect(f.vinculos[0]!.itens).toEqual([{ guarnicaoId: abt, guarnicao: 'ABT', ativaNoMes: true, inicio: '16:00', fim: '00:00' }]);
  });

  it('vínculo com faixa fora da escala é 400', async () => {
    const e = await criar('Letra Fora');
    await servicosDa(e.id, [pronto.id]);
    const r = await vinculos(e.id, atual, [{ guarnicaoId: abt, inicio: '16:00', fim: '00:00' }]);
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toEqual({ 'itens.0.inicio': 'A faixa 16h às 24h não existe nos serviços desta escala.' });
  });

  it('a mesma faixa duas vezes para a guarnição é 400', async () => {
    const e = await criar('Repetida');
    await servicosDa(e.id, [pronto.id]);
    const r = await vinculos(e.id, atual, [{ guarnicaoId: abt, ...F1 }, { guarnicaoId: abt, ...F1 }]);
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toEqual({ 'itens.1.inicio': 'Esta guarnição já está nesta faixa.' });
  });

  it('guarnição de outra unidade é 400', async () => {
    const e = await criar('Guarnição Alheia');
    await servicosDa(e.id, [pronto.id]);
    const r = await vinculos(e.id, atual, [{ guarnicaoId: guarnicaoAlheia, ...F1 }]);
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toHaveProperty('itens.0.guarnicaoId');
  });

  it('vínculo com guarnição desativada é gravado e volta com ativaNoMes false', async () => {
    const e = await criar('Desativada');
    await servicosDa(e.id, [pronto.id]);
    const r = await vinculos(e.id, atual, [{ guarnicaoId: ar, ...F2 }, { guarnicaoId: abt, ...F1 }]);
    expect(r.status).toBe(200);
    const f: Escala = await r.json();
    expect(f.vinculos).toEqual([
      { vigencia: atual, itens: [
        { guarnicaoId: abt, guarnicao: 'ABT', ativaNoMes: true, ...F1 },
        { guarnicaoId: ar, guarnicao: 'AR', ativaNoMes: false, ...F2 },
      ] },
    ]);
  });

  it('vínculos do mês corrente substituem', async () => {
    const e = await criar('Substitui');
    await servicosDa(e.id, [pronto.id]);
    await vinculos(e.id, atual, [{ guarnicaoId: abt, ...F1 }]);
    await vinculos(e.id, proximo, [{ guarnicaoId: abt, ...F2 }]);
    const f: Escala = await (await vinculos(e.id, atual, [{ guarnicaoId: abt, ...F1 }, { guarnicaoId: abt, ...F2 }])).json();
    expect(f.vinculos.map((v) => v.vigencia)).toEqual([proximo, atual]);
    expect(f.vinculos[1]!.itens.map((i) => `${i.inicio}-${i.fim}`)).toEqual(['08:00-20:00', '20:00-08:00']);
  });

  it('vínculo de mês passado é 409 com o mês mínimo', async () => {
    const e = await criar('Passado');
    await servicosDa(e.id, [pronto.id]);
    const r = await vinculos(e.id, passado, [{ guarnicaoId: abt, ...F1 }]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(`Só dá para mudar a partir de ${mesPorExtenso(atual)}.`);
  });

  it('nome repetido com outra caixa é 409', async () => {
    await criar('Bioma Escala');
    const r = await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'BIOMA ESCALA' });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Já existe a escala "Bioma Escala".');
  });

  it('desativar e reativar a escala', async () => {
    const e = await criar('Sazonal');
    const d = await api.pedir('escalante', 'POST', `/api/escalas/${e.id}/situacao`, { ativa: false });
    expect((await d.json()).ativa).toBe(false);
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${e.id}/situacao`, { ativa: true });
    expect((await r.json()).ativa).toBe(true);
  });

  it('sem papel na unidade: 403 em criar, serviços, vínculos e situação', async () => {
    const e = await criar('Protegida');
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${outraSecao}/escalas`, { nome: 'X' })).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `${secao()}/escalas`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/escalas/${e.id}`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'PUT', `/api/escalas/${e.id}/servicos`, { servicoIds: [] })).status).toBe(403);
    expect((await api.pedir('semPapel', 'PUT', `/api/escalas/${e.id}/vinculos/${atual}`, { itens: [] })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/escalas/${e.id}/situacao`, { ativa: false })).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', '/api/escalas/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});

describe('escalas que montam os blocos do voluntariado', () => {
  const marca = (id: string, corpo: unknown, quem: 'admin' | 'escalante' = 'admin') => api.pedir(quem, 'PATCH', `/api/escalas/${id}/blocos-do-voluntariado`, corpo);

  it('o administrador tira e põe a escala dos blocos; a escala e a lista mostram a marca', async () => {
    const e = await criar('Blocos');
    const tirou = await marca(e.id, { montaBlocos: false });
    expect(tirou.status).toBe(200);
    expect(await tirou.json()).toMatchObject({ id: e.id, montaBlocosVoluntariado: false });
    const lista: LinhaEscala[] = await (await api.pedir('escalante', 'GET', `${secao()}/escalas`)).json();
    expect(lista.find((x) => x.id === e.id)?.montaBlocosVoluntariado).toBe(false);
    expect((await (await marca(e.id, { montaBlocos: true })).json()).montaBlocosVoluntariado).toBe(true);
  });

  it('o escalante não muda a marca (403) e nada é gravado', async () => {
    const e = await criar('Blocos do escalante');
    expect((await marca(e.id, { montaBlocos: false }, 'escalante')).status).toBe(403);
    expect((await (await api.pedir('escalante', 'GET', `/api/escalas/${e.id}`)).json()).montaBlocosVoluntariado).toBe(true);
  });

  it('corpo inválido é 400 e escala que não existe é 404', async () => {
    const e = await criar('Blocos inválidos');
    expect((await marca(e.id, { montaBlocos: 'sim' })).status).toBe(400);
    expect((await marca('00000000-0000-0000-0000-000000000000', { montaBlocos: false })).status).toBe(404);
  });
});

