import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

// 6.93.1, Tarefa 2: a ficha e a lista do Pecúlio obedecem à soma (a hierarquia e as competências). Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const mes = hoje.slice(0, 7);
const FRASE = 'Você não cuida do Pecúlio deste militar.';
let sb2: string;
let sp: string;
let doSp: Pessoa;
let soEscalas: Pessoa;
let militarSb1: string;
let militarSb2: string;
let militarGb: string;
let seq = 0;
const novoMilitar = (unidadeId: string) => {
  seq++;
  return criarMilitar(api, { matricula: `10073${seq}-${seq}`, email: `dona${seq}@bombeiros.pe.gov.br`, unidadeId });
};
const competencia = (unidade: string, assunto: string, alcance: string, incluiAbaixo = true) =>
  inserir(api.banco, 'competencia', { unidade_id: unidade, assunto, alcance_unidade_id: alcance, inclui_abaixo: incluiAbaixo, desde: '2026-01-01' });
const sem = (id: string) => api.banco.query('delete from competencia where id = $1', [id]);

beforeAll(async () => {
  api = await montarApi();
  const { da } = await divisoesDoGb(api);
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  sp = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPD', nome: 'Seção de Pessoal de teste', mae_id: da, desde: '2020-01-01' });
  doSp = await entrarComo(api, { matricula: '100741-1', nome: 'ESCSPD', nivel: { papel: 'escalante', unidadeId: sp } });
  const outraSecao = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SEE', nome: 'Seção de Escalas de teste', mae_id: da, desde: '2020-01-01' });
  soEscalas = await entrarComo(api, { matricula: '100742-2', nome: 'ESCSEE', nivel: { papel: 'escalante', unidadeId: outraSecao } });
  await competencia(outraSecao, 'escalas', api.ids.gb);
  militarSb1 = await novoMilitar(api.ids.secao);
  militarSb2 = await novoMilitar(sb2);
  militarGb = await novoMilitar(api.ids.gb);
});
afterAll(async () => {
  await api.fechar();
});

describe('a Seção de Pessoal (a dona) com o Pecúlio sobre o 2º GB', () => {
  let k: string;
  beforeAll(async () => {
    k = await competencia(sp, 'peculio', api.ids.gb);
  });
  afterAll(async () => {
    await sem(k);
  });

  it('a SP edita o Pecúlio de um militar da 2ª SB pela ficha', async () => {
    const r = await doSp.pedir('PATCH', `/api/militares/${militarSb2}`, { nomeCompleto: 'Nome Pela Seção de Pessoal' });
    expect(r.status).toBe(200);
    expect((await r.json()).nomeCompleto).toBe('Nome Pela Seção de Pessoal');
    // e abre a ficha dele, com o Pecúlio liberado e a escala não
    const ficha = await (await doSp.pedir('GET', `/api/militares/${militarSb2}`)).json();
    expect(ficha.podeEditar).toEqual({ peculio: true, escala: false });
  });

  it('a SP inclui, edita e apaga um afastamento de um militar da 2ª SB', async () => {
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where ativo order by nome limit 1')).rows[0]!.id;
    const criado = await doSp.pedir('POST', `/api/militares/${militarSb2}/afastamentos`, { tipoAfastamentoId: tipo, inicio: `${mes}-05`, fim: `${mes}-06` });
    expect(criado.status).toBe(201);
    const id = (await criado.json()).id;
    expect((await doSp.pedir('PATCH', `/api/afastamentos/${id}`, { fim: `${mes}-07` })).status).toBe(200);
    expect((await doSp.pedir('DELETE', `/api/afastamentos/${id}`)).status).toBe(204);
  });

  it('a SP muda a situação de um militar da 2ª SB', async () => {
    const reserva = await situacaoDoMilitar(api.banco, 'Reserva');
    const r = await doSp.pedir('POST', `/api/militares/${militarSb2}/situacao`, { unidadeId: sb2, equipeId: null, jornada: 'adm', situacaoId: reserva, desde: `${mes}-20` });
    expect(r.status, JSON.stringify(await r.clone().json())).toBeLessThan(300);
  });

  it('a SP lista o Pecúlio do 2º GB, com os militares das seções de baixo', async () => {
    const r = await doSp.pedir('GET', `/api/unidades/${api.ids.gb}/peculio?mes=${mes}`);
    expect(r.status).toBe(200);
    const matriculas = ((await r.json()) as { militares: { matricula: string }[] }).militares.map((m) => m.matricula);
    expect(matriculas.length).toBeGreaterThan(2);
    // fora do 2º GB, não: a raiz é de quem tem nível nela
    expect((await doSp.pedir('GET', `/api/unidades/${api.ids.raiz}/peculio?mes=${mes}`)).status).toBe(403);
  });

  it('as telas da dona: a lista de unidades de lotação e as equipes abrem para as unidades do alcance dela', async () => {
    const unidades = ((await (await doSp.pedir('GET', '/api/unidades-de-lotacao')).json()) as { id: string }[]).map((x) => x.id);
    expect(unidades).toEqual(expect.arrayContaining([sb2, api.ids.secao, api.ids.gb, sp]));
    expect(unidades).not.toContain(api.ids.raiz);
    expect((await doSp.pedir('GET', `/api/unidades/${sb2}/equipes`)).status).toBe(200);
    expect((await doSp.pedir('GET', `/api/unidades/${api.ids.raiz}/equipes`)).status).toBe(403);
    // quem só tem o nível na 1ª SB continua com as dele (a hierarquia)
    const doAuxiliar = ((await (await api.pedir('escalante', 'GET', '/api/unidades-de-lotacao')).json()) as { id: string }[]).map((x) => x.id);
    expect(doAuxiliar).toContain(api.ids.secao);
    expect(doAuxiliar).not.toContain(sb2);
  });

  it('o auxiliar da 1ª SB continua editando a 1ª SB (hierarquia), e não a 2ª SB', async () => {
    expect((await api.pedir('escalante', 'PATCH', `/api/militares/${militarSb1}`, { nomeCompleto: 'Nome Pelo Auxiliar' })).status).toBe(200);
    expect((await api.pedir('escalante', 'PATCH', `/api/militares/${militarSb2}`, { nomeCompleto: 'Nome Alheio' })).status).toBe(403);
  });

  it('quem só tem o Pecúlio não muda motorista e CNH (são da escala)', async () => {
    const r = await doSp.pedir('PATCH', `/api/militares/${militarSb2}`, { motorista: true, cnh: ['B'] });
    expect(r.status).toBe(403);
    // junto com um campo do Pecúlio, nada é gravado
    const junto = await doSp.pedir('PATCH', `/api/militares/${militarSb2}`, { nomeCompleto: 'Outro Nome Completo', motorista: true });
    expect(junto.status).toBe(403);
    const depois = await (await api.pedir('gestorGb', 'GET', `/api/militares/${militarSb2}`)).json();
    expect(depois.nomeCompleto).toBe('Nome Pela Seção de Pessoal');
  });
});

describe('quem só tem o assunto Escalas', () => {
  it('muda motorista e CNH, e não muda o Pecúlio (frase fixa)', async () => {
    const ok = await soEscalas.pedir('PATCH', `/api/militares/${militarSb2}`, { motorista: true, cnh: ['B'] });
    expect(ok.status).toBe(200);
    const r = await soEscalas.pedir('PATCH', `/api/militares/${militarSb2}`, { nomeCompleto: 'Sem Poder Aqui' });
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe(FRASE);
    const ficha = await (await soEscalas.pedir('GET', `/api/militares/${militarSb2}`)).json();
    expect(ficha.podeEditar).toEqual({ peculio: false, escala: true });
    // sem o Pecúlio, o CPF, o nascimento e o endereço nem existem na ficha
    expect(ficha.veDadosRestritos).toBe(false);
    for (const chave of ['cpf', 'nascimento', 'endereco']) expect(chave in ficha, chave).toBe(false);
  });
});

describe('"só a unidade"', () => {
  it('a competência sobre o 2º GB sem as de baixo cobre os lotados direto nele, e não os da 2ª SB', async () => {
    const k = await competencia(sp, 'peculio', api.ids.gb, false);
    try {
      expect((await doSp.pedir('PATCH', `/api/militares/${militarGb}`, { nomeCompleto: 'Lotado Direto no Grupamento' })).status).toBe(200);
      expect((await doSp.pedir('PATCH', `/api/militares/${militarSb2}`, { nomeCompleto: 'Lotado na Seção de Baixo' })).status).toBe(403);
      expect((await doSp.pedir('GET', `/api/militares/${militarSb2}`)).status).toBe(403);
      // a lista do 2º GB traz só o que o alcance cobre: o lotado direto no 2º GB, e não os das seções de baixo
      const lista = await (await doSp.pedir('GET', `/api/unidades/${api.ids.gb}/peculio?mes=${mes}`)).json();
      const lotacoes = new Set((lista.militares as { lotacao: string }[]).map((m) => m.lotacao));
      expect([...lotacoes]).toEqual(['2º GB']);
    } finally {
      await sem(k);
    }
  });
});
