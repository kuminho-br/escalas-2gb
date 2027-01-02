import type { EfetivoDoDia, GuarnicaoNoEfetivo } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarEfetivoDoDia } from '../src/efetivo/efetivo-do-dia.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// Cenário fictício (D7). Escala Ordinário: Pronto A (08–20) e B (20–08), Saldo C (16–20) e JES A (08–20). Escala PE Seguro: diária A (08–16).
// Modelos: Salvamento (Motorista 1), Resgate (Motorista 1 e Auxiliar 1–2), ACO (Auxiliar 1), ABT (Motorista 1), Praia (Auxiliar 1), Mergulho
// (sem vínculo) e Antigo (desativado). Cada cenário usa um dia próprio, para um não mexer no outro.
let api: ApiDeTeste;
let outraSecao: string;
let ordinario: string;
let peSeguro: string;
let pronto: { id: string; a: string; b: string };
let saldo: { id: string; c: string };
let jes: { id: string; a: string };
let diaria: { id: string; a: string };
let motorista: string;
let auxiliar: string;
let salvamento: string;
let resgate: string;
let aco: string;
let abt: string;
let praia: string;
let mergulho: string;
let antigo: string;
const militares: Record<string, string> = {};
const HOJE = hojeRecife();
const atual = HOJE.slice(0, 7);
const dia = (n: number): string => new Date(Date.parse(`${HOJE}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const secao = () => `/api/unidades/${api.ids.secao}`;
const FAIXA_A = { inicio: '08:00', fim: '20:00' };
const FAIXA_B = { inicio: '20:00', fim: '08:00' };
const FAIXA_DIARIA = { inicio: '08:00', fim: '16:00' };
// 6.106: o que o painel desse dia fazia antes (medido na base) mais duas: o bloco "Sem escala" e o rótulo da lotação; 6.178: mais três, para a sobra da cota do mês anterior (medido: 35 passou a 38 neste painel)
// 6.211: mais uma, para os serviços equivalentes da linha só da sobra (o JES de cima e o da escala), numa consulta só para todas as linhas
// 6.213: as versões das guarnições são lidas uma vez por pedido (as duas escalas deste cenário dividem o Resgate): menos duas
// 6.215: as faixas das escalas vêm numa consulta só (eram uma por escala; são 2 escalas neste cenário): menos uma
// 6.219: os vínculos de todas as escalas são lidos de uma vez (eram 3 consultas por escala); medido: 34 passou a 22 neste painel (o teto era 36)
// 6.258: mais uma, para os serviços de cada escala com a cota que casa com eles (os dias fora da cota); 22 passou a 23
const TETO_DE_CONSULTAS = 23;

const efetivo = (data: string, quem: 'escalante' | 'semPapel' = 'escalante', unidade = api.ids.secao) => api.pedir(quem, 'GET', `/api/unidades/${unidade}/efetivo-do-dia/${data}`);
const ler = async (data: string): Promise<EfetivoDoDia> => {
  const r = await efetivo(data);
  expect(r.status).toBe(200);
  return r.json();
};
const card = (e: EfetivoDoDia, nome: string): GuarnicaoNoEfetivo => e.guarnicoes.find((g) => g.nome === nome)!;
const definirMeta = async (data: string, guarnicoes: string[]) => expect((await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${data}`, { guarnicoes })).status).toBe(200);
/** Os trechos ocupados, por função, linha e início: [função, nome, início, fim (minutos), serviço, acúmulo]. */
const resumo = (g: GuarnicaoNoEfetivo) =>
  g.funcoes.flatMap((f) => f.linhas.flatMap((l) => l.filter((t) => t.ocupante).map((t) => [f.funcao, t.ocupante!.nomeGuerra, t.inicio, t.fim, t.ocupante!.servico.nome, t.ocupante!.acumulo])));
/** As vagas (as faltas; a vaga opcional e a linha fina, de 6.134, têm `opcionais`): [função, início, fim, opções "Escala HH:MM–HH:MM"]. */
const vagas = (g: GuarnicaoNoEfetivo) =>
  g.funcoes.flatMap((f) => f.linhas.flatMap((l) => l.filter((t) => !t.ocupante && !t.opcional).map((t) => [f.funcao, t.inicio, t.fim, t.opcoes.map((o) => `${o.escala} ${o.inicio}–${o.fim}`)])))
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(a[1]) - Number(b[1]));

const servicoComTurnos = async (nome: string, tipo: string, cor: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  return { id, ...ids };
};
const alocar = (militar: string, escala: string, servico: string, turno: string, data: string, guarnicao: string | null, funcao: string | null) =>
  inserir(api.banco, 'alocacao', { militar_id: militares[militar], escala_id: escala, servico_id: servico, turno_id: turno, data, modelo_id: guarnicao, funcao_id: funcao, origem: 'manual' });
const criarModelo = async (nome: string, composicao: { funcaoId: string; minimo: number; maximo: number | null }[]): Promise<string> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: composicao.map((f) => ({ ...f, cnhExigida: null })) },
  });
  expect(r.status).toBe(201);
  return (await r.json()).id;
};
const criarEscala = async (nome: string, servicoIds: string[], vinculos: { modeloId: string; inicio: string; fim: string }[]): Promise<string> => {
  const id = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds })).status).toBe(200);
  const v = await api.pedir('escalante', 'PUT', `/api/escalas/${id}/vinculos/${atual}`, { itens: vinculos });
  expect(v.status).toBe(200);
  return id;
};

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // a 2ª SB da carga base (a sigla não se repete entre irmãs)
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  auxiliar = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Auxiliar' });
  pronto = await servicoComTurnos('Pronto', 'ordinario', '#2F8F5B', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]) as typeof pronto;
  saldo = await servicoComTurnos('Saldo', 'ordinario', '#2B7BB9', [['C', '16:00', '20:00']]) as typeof saldo;
  jes = await servicoComTurnos('JES', 'pjes', '#6E56A8', [['A', '08:00', '20:00']]) as typeof jes;
  diaria = await servicoComTurnos('PE Seguro', 'diaria', '#3C5F9C', [['A', '08:00', '16:00']]) as typeof diaria;
  const um = { minimo: 1, maximo: 1 };
  salvamento = await criarModelo('Salvamento', [{ funcaoId: motorista, ...um }]);
  resgate = await criarModelo('Resgate', [{ funcaoId: motorista, ...um }, { funcaoId: auxiliar, minimo: 1, maximo: 2 }]);
  aco = await criarModelo('ACO', [{ funcaoId: auxiliar, ...um }]);
  abt = await criarModelo('ABT', [{ funcaoId: motorista, ...um }]);
  praia = await criarModelo('Praia', [{ funcaoId: auxiliar, ...um }]);
  mergulho = await criarModelo('Mergulho', [{ funcaoId: motorista, ...um }]);
  antigo = await criarModelo('Antigo', [{ funcaoId: motorista, ...um }]);
  const nas = (modeloId: string, ...faixas: { inicio: string; fim: string }[]) => faixas.map((f) => ({ modeloId, ...f }));
  ordinario = await criarEscala('Ordinário', [pronto.id, saldo.id, jes.id], [
    ...nas(salvamento, FAIXA_A, FAIXA_B), ...nas(resgate, FAIXA_A, FAIXA_B), ...nas(aco, FAIXA_A), ...nas(abt, FAIXA_A), ...nas(antigo, FAIXA_A),
  ]);
  peSeguro = await criarEscala('PE Seguro', [diaria.id], [...nas(resgate, FAIXA_DIARIA), ...nas(praia, FAIXA_DIARIA)]);
  expect((await api.pedir('escalante', 'POST', `/api/guarnicoes/${antigo}/situacao`, { ativa: false, aPartirDe: atual })).status).toBe(200);
  const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-E', nome: 'Soldado E', ordem: 920 });
  for (const [i, nome] of ['MOT-A', 'MOT-B', 'AUX-DIA', 'AUX-SALDO', 'AUX-NOITE', 'MOT-ABT', 'COTA-1', 'COTA-2'].entries()) {
    militares[nome] = await inserir(api.banco, 'militar', { matricula: `10081${i}-${i}`, posto_grad_id: posto, nome_guerra: nome });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('o turno que atravessa a meia-noite (Review Focus 1)', () => {
  const d = dia(1);
  beforeAll(async () => {
    await definirMeta(d, [salvamento]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, d, salvamento, motorista);
    // 20h do dia anterior: entra às 20h de ontem e sai às 08h de hoje, mas pertence a ontem
    await alocar('MOT-B', ordinario, pronto.id, pronto.b, dia(0), salvamento, motorista);
  });

  it('o buraco de 20h às 08h aparece, com a escala que vincula o horário, e quem entra às 20h do dia anterior não cobre o dia', async () => {
    const e = await ler(d);
    const g = card(e, 'Salvamento');
    expect(g).toMatchObject({ ordem: 1, ativada: false, viatura: null });
    expect(g.horarios).toEqual([{ inicio: '08:00', fim: '08:00' }]);
    expect(g.faltas).toEqual([{ funcao: 'Motorista', faltam: 1, inicio: '20:00', fim: '08:00' }]);
    // 6.106: o de ontem aparece como o trecho que continua (00h às 08h), sem ativar nem fechar vaga
    expect(resumo(g)).toEqual([['Motorista', 'MOT-B', 0, 480, 'Pronto', false], ['Motorista', 'MOT-A', 480, 1200, 'Pronto', false]]);
    expect(vagas(g)).toEqual([['Motorista', 1200, 1920, ['Ordinário 20:00–08:00']]]);
    expect(e.meta).toEqual({ origem: 'dia', total: 1, ativadas: 0 });
  });
});

describe('o mesmo modelo em duas escalas, e a ordem do painel (Review Focus 2)', () => {
  const d = dia(2);
  beforeAll(async () => {
    await definirMeta(d, [aco, resgate]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, d, resgate, motorista);
    await alocar('MOT-B', ordinario, pronto.id, pronto.b, d, resgate, motorista);
    await alocar('AUX-DIA', peSeguro, diaria.id, diaria.a, d, resgate, auxiliar);
    await alocar('AUX-SALDO', ordinario, saldo.id, saldo.c, d, resgate, auxiliar);
    await alocar('AUX-NOITE', ordinario, pronto.id, pronto.b, d, resgate, auxiliar);
    await alocar('MOT-ABT', ordinario, pronto.id, pronto.a, d, abt, motorista);
  });

  it('um card só para o Resgate, com a diária de 08–16 e o Saldo de 16–20 fechando o auxiliar, e cada militar com o serviço dele', async () => {
    const e = await ler(d);
    expect(e.guarnicoes.filter((g) => g.nome === 'Resgate')).toHaveLength(1);
    const g = card(e, 'Resgate');
    expect(g.ativada).toBe(true);
    expect(g.faltas).toEqual([]);
    expect(resumo(g)).toEqual([
      ['Motorista', 'MOT-A', 480, 1200, 'Pronto', false],
      ['Motorista', 'MOT-B', 1200, 1920, 'Pronto', false],
      ['Auxiliar', 'AUX-DIA', 480, 960, 'PE Seguro', false],
      ['Auxiliar', 'AUX-SALDO', 960, 1200, 'Saldo', false],
      ['Auxiliar', 'AUX-NOITE', 1200, 1920, 'Pronto', false],
    ]);
    // diária e Saldo se encostam: a mesma linha; depois dela, só a vaga opcional do máximo 2 (6.134), que não é falta
    expect(g.funcoes[1]!.linhas.filter((l) => !l[0]!.opcional)).toHaveLength(1);
    expect(g.funcoes[1]!.linhas.filter((l) => l[0]!.opcional)).toEqual([[expect.objectContaining({ inicio: 480, fim: 1920, ocupante: null, opcional: 'vaga' })]]);
    expect(g.funcoes[1]!.linhas[0]![0]!.ocupante!.servico).toMatchObject({ id: diaria.id, nome: 'PE Seguro', cor: '#3C5F9C' });
    expect(g.funcoes[0]!.linhas[0]![0]!.ocupante).toMatchObject({ posto: 'SD-E', militarId: militares['MOT-A'], acumulo: false });
    expect(g.funcoes[0]).toMatchObject({ funcaoId: motorista, funcao: 'Motorista', minimo: 1, cnhExigida: null });
  });

  it('a ordem é a da meta, com o número; o que está fora da meta vem depois, sem número, e a não ativação não muda a posição', async () => {
    const e = await ler(d);
    expect(e.guarnicoes.map((g) => [g.nome, g.ordem, g.ativada])).toEqual([['ACO', 1, false], ['Resgate', 2, true], ['ABT', null, true]]);
    expect(e.meta).toEqual({ origem: 'dia', total: 2, ativadas: 1 });
    expect(card(e, 'ACO')).toMatchObject({ horarios: [{ inicio: '08:00', fim: '20:00' }], alocados: 0 });
    expect(resumo(card(e, 'ACO'))).toEqual([]);
    expect(card(e, 'ACO').faltas).toEqual([{ funcao: 'Auxiliar', faltam: 1, inicio: '08:00', fim: '20:00' }]);
  });

  it('alocados conta as alocações e os acúmulos do dia na guarnição', async () => {
    const e = await ler(d);
    expect(card(e, 'Resgate').alocados).toBe(5);
    expect(card(e, 'ABT').alocados).toBe(1);
  });
});

describe('acúmulo (decisão do design)', () => {
  const d = dia(3);
  let alocacaoId: string;
  let acumuloId: string;
  beforeAll(async () => {
    await definirMeta(d, [aco]);
    alocacaoId = await alocar('MOT-A', ordinario, pronto.id, pronto.a, d, abt, motorista);
    acumuloId = await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: alocacaoId, modelo_id: aco, funcao_id: auxiliar });
  });

  it('o militar do Pronto que acumula a função de auxiliar cobre o horário do turno dele', async () => {
    const e = await ler(d);
    expect(card(e, 'ACO').ativada).toBe(true);
    expect(resumo(card(e, 'ACO'))).toEqual([['Auxiliar', 'MOT-A', 480, 1200, 'Pronto', true]]);
    expect(resumo(card(e, 'ABT'))).toEqual([['Motorista', 'MOT-A', 480, 1200, 'Pronto', false]]);
    expect(e.meta.ativadas).toBe(1);
  });

  it('o trecho de acúmulo traz o acumuloId, e o da vaga original não', async () => {
    const e = await ler(d);
    // acumulaCom: no acúmulo, a vaga original; na vaga original, os acúmulos (os avisos do "Remover", como na Escala do mês)
    expect(card(e, 'ACO').funcoes[0]!.linhas[0]![0]!.ocupante!.alocacoes).toEqual([{ alocacaoId, escalaId: ordinario, acumuloId, inicio: '08:00', fim: '20:00', acumulaCom: ['Motorista ABT'] }]);
    expect(card(e, 'ABT').funcoes[0]!.linhas[0]![0]!.ocupante!.alocacoes).toEqual([{ alocacaoId, escalaId: ordinario, acumuloId: null, inicio: '08:00', fim: '20:00', acumulaCom: ['Auxiliar ACO'] }]);
    expect(card(e, 'ACO').alocados).toBe(1);
  });
});

describe('modelo da meta sem horário no dia (Review Focus 3)', () => {
  const d = dia(4);
  beforeAll(async () => {
    await definirMeta(d, [mergulho, antigo]);
  });

  it('o modelo sem vínculo e o desativado aparecem como não ativados, sem horários nem faltas, e não quebram o painel', async () => {
    const e = await ler(d);
    expect(e.guarnicoes.map((g) => [g.nome, g.ordem, g.ativada, g.horarios, g.faltas])).toEqual([
      ['Mergulho', 1, false, [], []],
      ['Antigo', 2, false, [], []],
    ]);
    expect(e.meta).toEqual({ origem: 'dia', total: 2, ativadas: 0 });
  });
});

describe('faltas de uma guarnição em duas escalas', () => {
  const d = dia(6);
  beforeAll(async () => {
    await definirMeta(d, [resgate, praia]);
  });

  it('os horários das duas escalas viram um trecho só nas faltas', async () => {
    const e = await ler(d);
    expect(card(e, 'Resgate').horarios).toEqual([{ inicio: '08:00', fim: '08:00' }]);
    expect(card(e, 'Resgate').faltas).toEqual([
      { funcao: 'Motorista', faltam: 1, inicio: '08:00', fim: '08:00' },
      { funcao: 'Auxiliar', faltam: 1, inicio: '08:00', fim: '08:00' },
    ]);
    expect(card(e, 'Praia').faltas).toEqual([{ funcao: 'Auxiliar', faltam: 1, inicio: '08:00', fim: '16:00' }]);
  });

  it('a vaga é uma faixa só, com todos os vínculos que a tocam, pelo nome da escala (4.2: vaga em faixa única)', async () => {
    const e = await ler(d);
    expect(vagas(card(e, 'Resgate')).filter((v) => v[0] === 'Auxiliar')).toEqual([
      ['Auxiliar', 480, 1920, ['Ordinário 08:00–20:00', 'Ordinário 20:00–08:00', 'PE Seguro 08:00–16:00']],
    ]);
    expect(card(e, 'Resgate').funcoes[1]!.linhas.filter((l) => !l[0]!.opcional)).toHaveLength(1);
    expect(card(e, 'Resgate').funcoes[1]!.linhas[0]![0]!.opcoes[0]).toMatchObject({ escalaId: ordinario, escala: 'Ordinário' });
  });
});

describe('Bioma: três vínculos de 8h (Review Focus 1 e 2 da 4.2)', () => {
  const d = dia(600);
  let bioma: { id: string; a: string; b?: string; c?: string };
  let biomaMod: string;
  let escalaBioma: string;
  beforeAll(async () => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'BiomaT', tipo: 'diaria', cor: '#C97A00' });
    const turnos: Record<string, string> = {};
    for (const [letra, inicio, fim] of [['A', '00:00', '08:00'], ['B', '08:00', '16:00'], ['C', '16:00', '00:00']]) turnos[letra!.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    bioma = { id, a: turnos.a!, b: turnos.b, c: turnos.c };
    biomaMod = await criarModelo('Bioma modelo', [{ funcaoId: auxiliar, minimo: 1, maximo: 1 }]);
    escalaBioma = await criarEscala('Bioma 3 turnos', [id], [
      { modeloId: biomaMod, inicio: '00:00', fim: '08:00' }, { modeloId: biomaMod, inicio: '08:00', fim: '16:00' }, { modeloId: biomaMod, inicio: '16:00', fim: '00:00' },
    ]);
    await definirMeta(d, [biomaMod]);
  });

  it('sem ninguém, cada função tem uma linha com uma vaga só (0–1440) e as opções trazem os três horários', async () => {
    const g = card(await ler(d), 'Bioma modelo');
    expect(g.funcoes[0]!.linhas).toHaveLength(1);
    expect(g.funcoes[0]!.linhas[0]).toHaveLength(1);
    expect(vagas(g)).toEqual([['Auxiliar', 0, 1440, ['Bioma 3 turnos 00:00–08:00', 'Bioma 3 turnos 08:00–16:00', 'Bioma 3 turnos 16:00–00:00']]]);
  });

  it('escalar alguém no 08h–16h deixa duas vagas na mesma linha, cada uma só com os vínculos que a tocam', async () => {
    const d2 = dia(601);
    await definirMeta(d2, [biomaMod]);
    await inserir(api.banco, 'alocacao', { militar_id: militares['MOT-A'], escala_id: escalaBioma, servico_id: bioma.id, turno_id: bioma.b, data: d2, modelo_id: biomaMod, funcao_id: auxiliar, origem: 'manual' });
    const g = card(await ler(d2), 'Bioma modelo');
    expect(g.funcoes[0]!.linhas).toHaveLength(1);
    expect(vagas(g)).toEqual([
      ['Auxiliar', 0, 480, ['Bioma 3 turnos 00:00–08:00']],
      ['Auxiliar', 960, 1440, ['Bioma 3 turnos 16:00–00:00']],
    ]);
    expect(resumo(g)).toEqual([['Auxiliar', 'MOT-A', 480, 960, 'BiomaT', false]]);
  });
});
describe('o militar que emenda os turnos A e B (Review Focus 3)', () => {
  const d = dia(7);
  beforeAll(async () => {
    await definirMeta(d, [salvamento]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, d, salvamento, motorista);
    await alocar('MOT-A', ordinario, pronto.id, pronto.b, d, salvamento, motorista);
  });

  it('vira um trecho só, com as duas alocações, cada uma com o horário dela', async () => {
    const g = card(await ler(d), 'Salvamento');
    expect(g.ativada).toBe(true);
    expect(g.funcoes[0]!.linhas).toHaveLength(1);
    const t = g.funcoes[0]!.linhas[0]!;
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ inicio: 480, fim: 1920, opcoes: [] });
    expect(t[0]!.ocupante!.nomeGuerra).toBe('MOT-A');
    expect(t[0]!.ocupante!.alocacoes.map((a) => [a.inicio, a.fim])).toEqual([['08:00', '20:00'], ['20:00', '08:00']]);
  });
});

describe('vínculo cuja faixa não é mais turno da escala (Review Focus 2)', () => {
  const d = dia(8);
  let fantasma: string;
  beforeAll(async () => {
    fantasma = await criarModelo('Fantasma', [{ funcaoId: motorista, minimo: 1, maximo: 1 }]);
    const bioma = await servicoComTurnos('Bioma', 'diaria', '#5B8C3A', [['A', '08:00', '16:00']]);
    await criarEscala('Bioma', [bioma.id], [{ modeloId: fantasma, inicio: '08:00', fim: '16:00' }]);
    // o turno foi editado depois do vínculo: a faixa 08–16 já não existe na escala
    await api.banco.query(`update turno set inicio = '00:00', fim = '08:00' where servico_id = $1`, [bioma.id]);
    await definirMeta(d, [fantasma]);
  });

  it('não gera horário, falta nem vaga', async () => {
    const g = card(await ler(d), 'Fantasma');
    expect(g).toMatchObject({ horarios: [], faltas: [], funcoes: [], ativada: false });
  });
});

describe('desativadas hoje (Review Focus 3 da 4.1)', () => {
  const d = dia(501);
  beforeAll(async () => {
    // a meta padrão vale do dia 500 em diante (o dia 400, do teste do painel vazio, não é afetado)
    expect((await api.pedir('admin', 'PUT', `${secao()}/meta-padrao`, { desde: dia(500), guarnicoes: [aco, resgate] })).status).toBe(200);
  });

  it('um dia que segue o padrão não tem desativadas; depois de desativar, a guarnição aparece nelas e o dia seguinte continua no padrão', async () => {
    expect((await ler(d)).desativadas).toEqual([]);
    expect((await api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${d}/desativar`, { modeloId: aco })).status).toBe(200);
    const e = await ler(d);
    expect(e.desativadas).toEqual([{ modeloId: aco, nome: 'ACO', viatura: null }]);
    expect(e.guarnicoes.map((g) => g.nome)).toEqual(['Resgate']);
    expect((await ler(dia(502))).desativadas).toEqual([]);
  });

  it('um dia com meta própria que ainda tem toda a meta padrão não tem desativadas, e a que sobrou da própria meta não entra', async () => {
    const outro = dia(503);
    expect((await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${outro}`, { guarnicoes: [resgate, abt] })).status).toBe(200);
    // ACO está no padrão e fora do dia: desativada; ABT está no dia e fora do padrão: não é desativada
    expect((await ler(outro)).desativadas.map((x) => x.nome)).toEqual(['ACO']);
  });
});

describe('cotas restantes', () => {
  const d = dia(5);
  it('traz por serviço a soma das cotas do mês e das alocações já distribuídas', async () => {
    expect((await ler(d)).cotas).toEqual([]);
    const cota = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes: d.slice(0, 7), servicoId: jes.id, quantidade: 40, prioridade: 1 });
    expect(cota.status).toBe(201);
    await alocar('COTA-1', ordinario, jes.id, jes.a, d, null, null);
    await alocar('COTA-2', ordinario, jes.id, jes.a, d, null, null);
    expect((await ler(d)).cotas).toEqual([{ servicoId: jes.id, servico: 'JES', cor: '#6E56A8', quantidade: 40, usadas: 2 }]);
  });
});

// 6.178: a cota restante do painel é o total disponível (a recebida mais a sobra do mês anterior); o mês sem cota e com sobra também traz o serviço
describe('cotas restantes com a sobra (6.178)', () => {
  const [A, B, C] = ['2028-03', '2028-04', '2028-05'];
  /** `n` alocações do JES no mês, gravadas direto: dois militares dão até 56 (cada um ocupa um dia só uma vez). */
  const jesNoMes = async (mes: string, n: number) => {
    const dias = Array.from({ length: 28 }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
    for (let k = 0; k < n; k++) await alocar(k < 28 ? 'COTA-1' : 'COTA-2', ordinario, jes.id, jes.a, dias[k % 28]!, null, null);
  };
  const cotaDoMes = async (mes: string, quantidade: number) =>
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: jes.id, quantidade, prioridade: 1 })).status).toBe(201);
  const limpar = async () => {
    await api.banco.query("delete from alocacao where servico_id = $1 and data >= '2028-03-01' and data < '2028-06-01'", [jes.id]);
    await api.banco.query("delete from cota where mes >= '2028-03-01' and mes < '2028-06-01'");
  };

  it('a cota de abril (40) com 6 de sobra de março traz 46 e as usadas do mês; abril gasta primeiro as 6 de março, e maio, sem cota, traz as 12 que restaram da própria (6.200)', async () => {
    try {
      await cotaDoMes(A, 40);
      await jesNoMes(A, 34);
      await cotaDoMes(B, 40);
      await jesNoMes(B, 34);
      expect((await ler(`${B}-10`)).cotas).toEqual([{ servicoId: jes.id, servico: 'JES', cor: '#6E56A8', quantidade: 46, usadas: 34 }]);
      // 34 usadas: as 6 de março e 28 das 40 de abril; a sobra recebida não passa adiante, só as 12 da própria
      expect((await ler(`${C}-10`)).cotas).toEqual([{ servicoId: jes.id, servico: 'JES', cor: '#6E56A8', quantidade: 12, usadas: 0 }]);
    } finally {
      await limpar();
    }
  });
});

describe('quem está sem função e o que a tela precisa para dar função (6.76)', () => {
  const d = dia(6);
  it('o efetivo do dia traz quem está sem função, por escala e faixa, em ordem de início', async () => {
    await alocar('AUX-NOITE', ordinario, pronto.id, pronto.b, d, null, null);
    await alocar('AUX-DIA', ordinario, pronto.id, pronto.a, d, null, null);
    const e = await ler(d);
    expect(e.semFuncao).toEqual([
      { escalaId: ordinario, escala: 'Ordinário', inicio: '08:00', fim: '20:00', militares: [expect.objectContaining({ nomeGuerra: 'AUX-DIA', posto: 'SD-E', servico: { id: pronto.id, nome: 'Pronto', cor: '#2F8F5B' }, motorista: false, cnh: [] })] },
      { escalaId: ordinario, escala: 'Ordinário', inicio: '20:00', fim: '08:00', militares: [expect.objectContaining({ nomeGuerra: 'AUX-NOITE' })] },
    ]);
    expect(e.semFuncao[0]!.militares[0]).toHaveProperty('alocacaoId');
    expect(e.semFuncao[0]!.militares[0]).toHaveProperty('militarId');
  });

  // 6.133, item 153: o sem função de ontem é de ontem. O dia seguinte não o traz (o desenho apagado de quem vem de ontem é só dos trechos de uma função e de "Sem escala")
  it('no dia seguinte, quem ficou sem função no turno de ontem não aparece, e um dia sem ninguém não tem grupo vazio', async () => {
    expect((await ler(d)).semFuncao.map((g) => [g.inicio, g.fim, g.militares.map((m) => m.nomeGuerra)])).toEqual([['08:00', '20:00', ['AUX-DIA']], ['20:00', '08:00', ['AUX-NOITE']]]);
    expect((await ler(dia(7))).semFuncao).toEqual([]);
    expect((await ler(dia(399))).semFuncao).toEqual([]);
  });

  it('a alocação do trecho traz a escala, e o ocupante traz motorista e CNH', async () => {
    const dd = dia(8);
    await definirMeta(dd, [salvamento]);
    await api.banco.query("update militar set motorista = true, cnh = '{D}' where id = $1", [militares['MOT-A']]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, dd, salvamento, motorista);
    const g = card(await ler(dd), 'Salvamento');
    const t = g.funcoes[0]!.linhas.flat().find((x) => x.ocupante)!;
    expect(t.ocupante).toMatchObject({ nomeGuerra: 'MOT-A', motorista: true, cnh: ['D'] });
    expect(t.ocupante!.alocacoes[0]).toMatchObject({ escalaId: ordinario });
    await api.banco.query("update militar set motorista = false, cnh = '{}' where id = $1", [militares['MOT-A']]);
  });

  // 6.90: a placa do Efetivo por dia mostra a matrícula embaixo do nome
  it('o ocupante do trecho traz a matrícula', async () => {
    const dd = dia(9);
    await definirMeta(dd, [salvamento]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, dd, salvamento, motorista);
    const matricula = (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [militares['MOT-A']])).rows[0]!.matricula;
    const t = card(await ler(dd), 'Salvamento').funcoes[0]!.linhas.flat().find((x) => x.ocupante)!;
    expect(matricula).toMatch(/^\d{6}-\d$/);
    expect(t.ocupante!.matricula).toBe(matricula);
  });
});

describe('acesso', () => {
  it('o escalante lê; o militar sem papel e outra seção são 403; a data precisa existir', async () => {
    expect((await efetivo(dia(1))).status).toBe(200);
    expect((await efetivo(dia(1), 'semPapel')).status).toBe(403);
    expect((await efetivo(dia(1), 'escalante', outraSecao)).status).toBe(403);
    expect((await efetivo('2026-02-30')).status).toBe(400);
  });

  it('um dia sem nada é um painel vazio, e a meta padrão vazia não quebra', async () => {
    // bem longe do dia da cota (dia(5)), para nunca cair no mesmo mês dela
    expect(await ler(dia(400))).toEqual({ data: dia(400), meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] });
  });
});

// 6.106 (itens 109 e 83): os serviços sem escala num bloco próprio, e o turno que começou ontem aparece como o trecho que continua
describe('o bloco "Sem escala" e o turno que vem do dia anterior (6.106)', () => {
  // o mês do cenário é fixo e longe de hoje (e dos outros dias do arquivo, de dia(0) a dia(9) e de dia(399) em diante): nada aqui depende do dia em que a suíte roda. Com o "mês seguinte" a virada do
  // mês caía nos dias de hoje e as alocações dos outros testes entravam no painel (uma consulta a mais, a das permutas, a partir de 26/12/2026)
  const proximo = dia(200).slice(0, 7);
  const anterior = new Date(Date.UTC(Number(proximo.slice(0, 4)), Number(proximo.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  const primeiro = `${proximo}-01`;
  const ultimo = new Date(Date.parse(`${primeiro}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  let noite: { id: string; b: string };
  let longo: { id: string; a: string };
  let tarde: { id: string; c: string };
  let expediente: { id: string; a: string };
  let sobreaviso: string;
  let turnoDoSobreaviso: string;

  beforeAll(async () => {
    noite = (await servicoComTurnos('Noite', 'ordinario', '#333333', [['B', '19:00', '07:00']])) as typeof noite;
    longo = (await servicoComTurnos('Plantão 24h', 'ordinario', '#444444', [['A', '07:00', '07:00']])) as typeof longo;
    tarde = (await servicoComTurnos('Tarde', 'ordinario', '#666666', [['C', '16:00', '00:00']])) as typeof tarde;
    for (const [i, s] of [noite.id, longo.id, tarde.id].entries()) await inserir(api.banco, 'escala_servico', { escala_id: ordinario, servico_id: s, ordem: 10 + i }, 'escala_id');
    expediente = (await servicoComTurnos('Expediente', 'ordinario', '#8A94A1', [['A', '08:00', '16:00']])) as typeof expediente;
    sobreaviso = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sobreaviso', tipo: 'ordinario', cor: '#555555', sem_escala: true });
    turnoDoSobreaviso = await inserir(api.banco, 'turno', { servico_id: sobreaviso, letra: 'A', inicio: '18:00', fim: '23:00' });
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-E'")).rows[0]!.id;
    let n = 0;
    for (const [nome, unidade] of [['VEM-NOITE', api.ids.secao], ['VEM-LONGO', api.ids.secao], ['VEM-SOLTO', api.ids.secao], ['VEM-TARDE', api.ids.secao], ['HOJE', api.ids.secao], ['EXP-1', api.ids.secao], ['EXP-2', api.ids.secao], ['SOBRE', outraSecao]] as const) {
      n++;
      militares[nome] = await inserir(api.banco, 'militar', { matricula: `10082${n}-${n}`, posto_grad_id: posto, nome_guerra: nome });
      await inserir(api.banco, 'rastreio', { militar_id: militares[nome], unidade_id: unidade, jornada: 'adm', desde: '2020-01-01' });
    }
    // uma cota no mês anterior: a sobra dela chega ao mês do cenário, que então faz a consulta das cotas fora do dia (a medida do teto de consultas)
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes: anterior, servicoId: jes.id, quantidade: 40, prioridade: 1 })).status).toBe(201);
    await definirMeta(primeiro, [abt]);
    // gente do próprio dia na meta, para o painel não sair vazio
    await alocar('HOJE', ordinario, pronto.id, pronto.a, primeiro, salvamento, motorista);
    for (const [nome, servico, turno] of [['EXP-2', expediente.id, expediente.a], ['EXP-1', expediente.id, expediente.a], ['SOBRE', sobreaviso, turnoDoSobreaviso]] as const) {
      await inserir(api.banco, 'alocacao', { militar_id: militares[nome], escala_id: null, unidade_id: api.ids.secao, servico_id: servico, turno_id: turno, data: primeiro, origem: 'manual' });
    }
  });

  it('o bloco "Sem escala": um grupo por serviço e turno, em ordem de início, cada militar com a seção dele; só os lançados pela unidade', async () => {
    const e = await ler(primeiro);
    expect(e.semEscala.map((g) => [g.servico.nome, g.inicio, g.fim, g.militares.map((m) => [m.nomeGuerra, m.lotacao])])).toEqual([
      ['Expediente', '08:00', '16:00', [['EXP-1', '1ª SB / 2º GB'], ['EXP-2', '1ª SB / 2º GB']]],
      ['Sobreaviso', '18:00', '23:00', [['SOBRE', '2ª SB / 2º GB']]],
    ]);
    expect((await api.pedir('admin', 'GET', `/api/unidades/${outraSecao}/efetivo-do-dia/${primeiro}`).then((r) => r.json()) as EfetivoDoDia).semEscala).toEqual([]);
  });

  it('o 19h–07h do último dia do mês aparece no dia 1 como 00h–07h, e a ativação, as faltas, a meta e as cotas ficam como estavam', async () => {
    const antes = await ler(primeiro);
    const alocacaoId = await alocar('VEM-NOITE', ordinario, noite.id, noite.b, ultimo, abt, motorista);
    const depois = await ler(primeiro);
    const g = card(depois, 'ABT');
    expect(resumo(g)).toContainEqual(['Motorista', 'VEM-NOITE', 0, 420, 'Noite', false]);
    const trecho = g.funcoes.flatMap((f) => f.linhas.flat()).find((t) => t.ocupante?.nomeGuerra === 'VEM-NOITE')!;
    expect(trecho.ocupante!.alocacoes).toEqual([{ alocacaoId, escalaId: ordinario, acumuloId: null, inicio: '00:00', fim: '07:00', acumulaCom: [], vemDoDia: ultimo }]);
    const semOTrecho = card(antes, 'ABT');
    expect([g.ativada, g.faltas, g.alocados]).toEqual([semOTrecho.ativada, semOTrecho.faltas, semOTrecho.alocados]);
    expect(vagas(g)).toEqual(vagas(semOTrecho));
    expect(depois.meta).toEqual(antes.meta);
    expect(depois.cotas).toEqual(antes.cotas);
  });

  it('o de 24 h (07h–07h) também continua das 00h às 07h, e o que termina à meia-noite não continua', async () => {
    await alocar('VEM-LONGO', ordinario, longo.id, longo.a, ultimo, salvamento, motorista);
    await alocar('VEM-TARDE', ordinario, tarde.id, tarde.c, ultimo, salvamento, motorista);
    const g = card(await ler(primeiro), 'Salvamento');
    expect(resumo(g)).toContainEqual(['Motorista', 'VEM-LONGO', 0, 420, 'Plantão 24h', false]);
    expect(resumo(g).some((t) => t[1] === 'VEM-TARDE')).toBe(false);
  });

  it('em "Alocados sem função", o que vem de ontem não tem grupo no dia seguinte (153), e o de ontem continua lá', async () => {
    const alocacaoId = await alocar('VEM-SOLTO', ordinario, noite.id, noite.b, ultimo, null, null);
    expect((await ler(primeiro)).semFuncao.some((g) => g.militares.some((m) => m.nomeGuerra === 'VEM-SOLTO'))).toBe(false);
    const naVespera = (await ler(ultimo)).semFuncao.find((g) => g.militares.some((m) => m.nomeGuerra === 'VEM-SOLTO'))!;
    expect(naVespera).toMatchObject({ escalaId: ordinario, inicio: '19:00', fim: '07:00' });
    expect(naVespera.militares).toEqual([expect.objectContaining({ alocacaoId })]);
    expect(naVespera.militares[0]).not.toHaveProperty('vemDoDia');
  });

  it('o painel não faz mais que duas consultas a mais que antes', async () => {
    let n = 0;
    const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
    await montarEfetivoDoDia(contador, api.ids.secao, primeiro);
    expect(n).toBeLessThanOrEqual(TETO_DE_CONSULTAS);
  });

  // decisão de 3/12: "o serviço que passa da meia-noite" é todo serviço, o sem escala também
  it('o serviço sem escala que passa da meia-noite aparece no bloco do dia seguinte, cortado em 00h, com o dia de onde vem', async () => {
    const noturno = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sobreaviso Noturno', tipo: 'ordinario', cor: '#777777', sem_escala: true });
    const turno = await inserir(api.banco, 'turno', { servico_id: noturno, letra: 'A', inicio: '19:00', fim: '07:00' });
    const [ontem, amanha] = [`${proximo}-05`, `${proximo}-06`];
    await inserir(api.banco, 'alocacao', { militar_id: militares['SOBRE'], escala_id: null, unidade_id: api.ids.secao, servico_id: noturno, turno_id: turno, data: ontem, origem: 'manual' });
    expect((await ler(amanha)).semEscala).toEqual([
      { servico: { id: noturno, nome: 'Sobreaviso Noturno', cor: '#777777' }, inicio: '00:00', fim: '07:00', vemDoDia: ontem, militares: [expect.objectContaining({ nomeGuerra: 'SOBRE', lotacao: '2ª SB / 2º GB' })] },
    ]);
    const noDia = (await ler(ontem)).semEscala;
    expect(noDia).toEqual([expect.objectContaining({ inicio: '19:00', fim: '07:00' })]);
    expect(noDia[0]).not.toHaveProperty('vemDoDia');
  });
});

// 6.134 (item 154): a vaga opcional, do mínimo ao máximo, e a linha fina da função sem limite. Só desenho e alvo de soltar: a ativação e as faltas não mudam. Ao fim do arquivo, para as guarnições novas não
// entrarem nos painéis dos outros cenários.
describe('a vaga opcional e a linha da função sem limite (6.134)', () => {
  const hoje = dia(700);
  let opcionais: { id: string; a: string };
  let quatro: string;
  let aberta: string;
  /** As opcionais: [função, início, fim, tipo, opções]. */
  const opcionaisDe = (g: GuarnicaoNoEfetivo) =>
    g.funcoes.flatMap((f) => f.linhas.flatMap((l) => l.filter((t) => t.opcional).map((t) => [f.funcao, t.inicio, t.fim, t.opcional, t.opcoes.map((o) => `${o.escala} ${o.inicio}–${o.fim}`)])));
  const mover = (alocacaoId: string, modeloId: string, funcaoId: string) => api.pedir('escalante', 'POST', '/api/alocacoes/movimentos', { movimentos: [{ alocacaoId, de: null, para: { modeloId, funcaoId } }] });
  let escalaDe: string;

  beforeAll(async () => {
    opcionais = (await servicoComTurnos('Opcionais', 'ordinario', '#556677', [['A', '08:00', '20:00']])) as typeof opcionais;
    quatro = await criarModelo('Quatro', [{ funcaoId: auxiliar, minimo: 2, maximo: 4 }]);
    aberta = await criarModelo('Aberta', [{ funcaoId: motorista, minimo: 1, maximo: 1 }, { funcaoId: auxiliar, minimo: 1, maximo: null }]);
    escalaDe = await criarEscala('Opcionais', [opcionais.id], [{ modeloId: quatro, inicio: '08:00', fim: '20:00' }, { modeloId: aberta, inicio: '08:00', fim: '20:00' }]);
    await definirMeta(hoje, [quatro, aberta]);
  });

  it('mínimo 2 e máximo 4 com 2 ocupados: duas vagas opcionais, nenhuma falta, e a guarnição ativada', async () => {
    await alocar('MOT-A', escalaDe, opcionais.id, opcionais.a, hoje, quatro, auxiliar);
    await alocar('MOT-B', escalaDe, opcionais.id, opcionais.a, hoje, quatro, auxiliar);
    const g = card(await ler(hoje), 'Quatro');
    expect([g.ativada, g.faltas]).toEqual([true, []]);
    expect(vagas(g)).toEqual([]);
    expect(opcionaisDe(g)).toEqual([
      ['Auxiliar', 480, 1200, 'vaga', ['Opcionais 08:00–20:00']],
      ['Auxiliar', 480, 1200, 'vaga', ['Opcionais 08:00–20:00']],
    ]);
    expect(g.funcoes[0]).not.toHaveProperty('semLimite');
  });

  it('com 1 ocupado (abaixo do mínimo 2), a falta é só a do mínimo e as opcionais vêm depois, até o máximo', async () => {
    const outro = dia(701);
    await definirMeta(outro, [quatro]);
    await alocar('MOT-A', escalaDe, opcionais.id, opcionais.a, outro, quatro, auxiliar);
    const g = card(await ler(outro), 'Quatro');
    expect(g.ativada).toBe(false);
    expect(g.faltas).toEqual([{ funcao: 'Auxiliar', faltam: 1, inicio: '08:00', fim: '20:00' }]);
    expect(vagas(g)).toEqual([['Auxiliar', 480, 1200, ['Opcionais 08:00–20:00']]]);
    // mínimo 2 e máximo 4 com 1 ocupado: 4 - max(1, 2) = 2 opcionais
    expect(opcionaisDe(g).map((o) => o[3])).toEqual(['vaga', 'vaga']);
  });

  it('a função sem limite tem uma linha "solte aqui para pôr mais um", com a marca de função aberta', async () => {
    const d = dia(702);
    await definirMeta(d, [aberta]);
    await alocar('MOT-A', escalaDe, opcionais.id, opcionais.a, d, aberta, motorista);
    for (const nome of ['MOT-B', 'AUX-DIA', 'AUX-SALDO']) await alocar(nome, escalaDe, opcionais.id, opcionais.a, d, aberta, auxiliar);
    const g = card(await ler(d), 'Aberta');
    expect([g.ativada, g.faltas]).toEqual([true, []]);
    const aux = g.funcoes.find((f) => f.funcao === 'Auxiliar')!;
    expect(aux.semLimite).toBe(true);
    expect(g.funcoes.find((f) => f.funcao === 'Motorista')).not.toHaveProperty('semLimite');
    // uma linha por militar e, por fim, a linha fina
    expect(aux.linhas).toHaveLength(4);
    expect(opcionaisDe(g)).toEqual([['Auxiliar', 480, 1200, 'linha', ['Opcionais 08:00–20:00']]]);
  });

  // 6.185: o defeito do cartão com horários separados: a vaga opcional vai no buraco da linha de quem está na função, e não numa linha só dela
  it('função de mínimo 0 e máximo 1 com dois militares em horários separados: uma linha só, com a vaga opcional no buraco e no fim', async () => {
    const d = dia(704);
    const turnos = (await servicoComTurnos('Buracos', 'ordinario', '#667788', [['A', '08:00', '12:00'], ['B', '14:00', '18:00'], ['C', '08:00', '20:00']])) as { id: string; a: string; b: string };
    // o turno C (o dia todo) dá a faixa 08–20 em que a guarnição vale; os dois militares estão nos turnos curtos, em horários separados
    const uma = await criarModelo('Uma', [{ funcaoId: auxiliar, minimo: 0, maximo: 1 }]);
    const escala = await criarEscala('Buracos', [turnos.id], [{ modeloId: uma, inicio: '08:00', fim: '20:00' }]);
    await definirMeta(d, [uma]);
    await alocar('MOT-A', escala, turnos.id, turnos.a, d, uma, auxiliar);
    await alocar('MOT-B', escala, turnos.id, turnos.b, d, uma, auxiliar);
    const g = card(await ler(d), 'Uma');
    expect(g.funcoes[0]!.linhas).toHaveLength(1);
    expect(opcionaisDe(g).map((o) => [o[1], o[2]])).toEqual([[720, 840], [1080, 1200]]);
    expect(g.funcoes[0]!.linhas[0]!.map((t) => t.ocupante?.nomeGuerra ?? (t.opcional ? 'opcional' : 'vaga'))).toEqual(['MOT-A', 'opcional', 'MOT-B', 'opcional']);
  });

  // Review Focus 4: soltar na vaga opcional grava a alocação na função; a guarnição não muda de "ativada", e a vaga opcional livre nunca vira "Falta"
  it('quem é solto na vaga opcional fica na função, a guarnição segue ativada e a opcional livre diminui', async () => {
    const d = dia(703);
    await definirMeta(d, [quatro]);
    await alocar('MOT-A', escalaDe, opcionais.id, opcionais.a, d, quatro, auxiliar);
    await alocar('MOT-B', escalaDe, opcionais.id, opcionais.a, d, quatro, auxiliar);
    const solto = await alocar('COTA-1', escalaDe, opcionais.id, opcionais.a, d, null, null);
    const antes = card(await ler(d), 'Quatro');
    expect([antes.ativada, antes.faltas]).toEqual([true, []]);
    expect(opcionaisDe(antes)).toHaveLength(2);
    // o alvo é a opcional (a opção diz a escala e a faixa): o mesmo movimento do dar função
    const r = await mover(solto, quatro, auxiliar);
    expect(r.status, await r.clone().text()).toBe(200);
    expect((await api.banco.query<{ modelo_id: string; funcao_id: string }>('select modelo_id, funcao_id from alocacao where id = $1', [solto])).rows[0]).toEqual({ modelo_id: quatro, funcao_id: auxiliar });
    const depois = card(await ler(d), 'Quatro');
    expect([depois.ativada, depois.faltas]).toEqual([true, []]);
    expect(opcionaisDe(depois)).toHaveLength(1);
    expect(resumo(depois).map((t) => t[1])).toEqual(['MOT-A', 'MOT-B', 'COTA-1']);
    // chegando ao máximo (4), a última opcional some
    await alocar('COTA-2', escalaDe, opcionais.id, opcionais.a, d, quatro, auxiliar);
    expect(opcionaisDe(card(await ler(d), 'Quatro'))).toHaveLength(0);
  });
});

// 6.133 (itens 139 e 153): a faixa das 00h às 08h do Efetivo por dia. Só o serviço de hoje gera vaga, falta e "sem função"; o que vem de ontem só se desenha. Ao fim do arquivo, para as guarnições novas não entrarem nos painéis dos outros cenários.
describe('a madrugada: o que vem de ontem não gera vaga nem sem função de hoje (6.133)', () => {
  const ontem = dia(600);
  const hoje = dia(601);
  let madrugada: { id: string; a: string };
  let doZero: string;

  beforeAll(async () => {
    madrugada = (await servicoComTurnos('Madrugada', 'ordinario', '#555566', [['A', '00:00', '08:00']])) as typeof madrugada;
    doZero = await criarModelo('Do Zero', [{ funcaoId: auxiliar, minimo: 1, maximo: 1 }]);
    await criarEscala('Madrugada', [madrugada.id], [{ modeloId: doZero, inicio: '00:00', fim: '08:00' }]);
  });

  // Review Focus 1: o turno das 20h às 08h ficou com a vaga vazia ontem; hoje a guarnição está cheia, e nada das 00h às 08h aparece como vaga ou falta
  it('a vaga que ficou vazia ontem à noite não aparece como vaga nem como falta de hoje', async () => {
    await definirMeta(hoje, [salvamento]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, hoje, salvamento, motorista);
    await alocar('MOT-B', ordinario, pronto.id, pronto.b, hoje, salvamento, motorista);
    const g = card(await ler(hoje), 'Salvamento');
    expect(resumo(g)).toEqual([['Motorista', 'MOT-A', 480, 1200, 'Pronto', false], ['Motorista', 'MOT-B', 1200, 1920, 'Pronto', false]]);
    expect(vagas(g)).toEqual([]);
    expect(g.faltas).toEqual([]);
    expect(g.ativada).toBe(true);
  });

  // a revisão final: com a hora de ontem vazia e a de hoje também, só sobra o que é de hoje (a falta das 20h às 08h), e nada das 00h às 08h
  it('com o turno das 20h às 08h vazio ontem e hoje, só a vaga e a falta de hoje (20h às 08h) existem', async () => {
    const [ontemVazio, hojeVazio] = [dia(604), dia(605)];
    await definirMeta(hojeVazio, [salvamento]);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, ontemVazio, salvamento, motorista);
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, hojeVazio, salvamento, motorista);
    const g = card(await ler(hojeVazio), 'Salvamento');
    expect(resumo(g)).toEqual([['Motorista', 'MOT-A', 480, 1200, 'Pronto', false]]);
    expect(vagas(g)).toEqual([['Motorista', 1200, 1920, ['Ordinário 20:00–08:00']]]);
    expect(g.faltas).toEqual([{ funcao: 'Motorista', faltam: 1, inicio: '20:00', fim: '08:00' }]);
    expect(g.ativada).toBe(false);
  });

  // a revisão final (Review Focus 4, na API): o mesmo militar no turno de ontem à noite e no de hoje às 08h, na mesma função, são dois trechos, e o de ontem só se desenha
  it('o mesmo militar ontem das 20h às 08h e hoje das 08h às 20h são dois trechos, e o de ontem continua sendo o que vem do dia anterior', async () => {
    const [ontemDele, hojeDele] = [dia(602), dia(603)];
    await definirMeta(hojeDele, [salvamento]);
    const idOntem = await alocar('MOT-A', ordinario, pronto.id, pronto.b, ontemDele, salvamento, motorista);
    const idHoje = await alocar('MOT-A', ordinario, pronto.id, pronto.a, hojeDele, salvamento, motorista);
    const g = card(await ler(hojeDele), 'Salvamento');
    expect(resumo(g)).toEqual([['Motorista', 'MOT-A', 0, 480, 'Pronto', false], ['Motorista', 'MOT-A', 480, 1200, 'Pronto', false]]);
    const trechos = g.funcoes[0]!.linhas.flat().filter((t) => t.ocupante);
    expect(trechos.map((t) => t.ocupante!.alocacoes)).toEqual([
      [{ alocacaoId: idOntem, escalaId: ordinario, acumuloId: null, inicio: '00:00', fim: '08:00', acumulaCom: [], vemDoDia: ontemDele }],
      [{ alocacaoId: idHoje, escalaId: ordinario, acumuloId: null, inicio: '08:00', fim: '20:00', acumulaCom: [] }],
    ]);
    // o de ontem não fecha a vaga da noite de hoje nem vira alocado do dia
    expect(vagas(g)).toEqual([['Motorista', 1200, 1920, ['Ordinário 20:00–08:00']]]);
    expect(g.alocados).toBe(1);
  });

  // Review Focus 2: quem entra às 00h hoje (serviço de hoje) segue com a vaga de 00h às 08h, tendo ou não alguém vindo de ontem
  it('a guarnição que entra às 00h hoje segue com a vaga das 00h às 08h, mesmo com gente vinda de ontem', async () => {
    await definirMeta(hoje, [doZero]);
    expect(vagas(card(await ler(hoje), 'Do Zero'))).toEqual([['Auxiliar', 0, 480, ['Madrugada 00:00–08:00']]]);
    await alocar('AUX-NOITE', ordinario, pronto.id, pronto.b, ontem, doZero, auxiliar);
    const g = card(await ler(hoje), 'Do Zero');
    expect(resumo(g)).toEqual([['Auxiliar', 'AUX-NOITE', 0, 480, 'Pronto', false]]);
    expect(vagas(g)).toEqual([['Auxiliar', 0, 480, ['Madrugada 00:00–08:00']]]);
    expect(g.faltas).toEqual([{ funcao: 'Auxiliar', faltam: 1, inicio: '00:00', fim: '08:00' }]);
    expect(g.ativada).toBe(false);
  });

  // Review Focus 3: o sem função de ontem é de ontem
  it('quem ficou sem função no turno das 20h às 08h aparece em "Alocados sem função" de ontem e não no de hoje', async () => {
    await alocar('COTA-1', ordinario, pronto.id, pronto.b, ontem, null, null);
    expect((await ler(ontem)).semFuncao.map((s) => [s.inicio, s.fim, s.militares.map((m) => m.nomeGuerra)])).toEqual([['20:00', '08:00', ['COTA-1']]]);
    expect((await ler(hoje)).semFuncao).toEqual([]);
  });

  it('"Sem escala" ainda traz quem vem de ontem, com vemDoDia', async () => {
    const noturno = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Plantão Noturno', tipo: 'ordinario', cor: '#778899', sem_escala: true });
    const turno = await inserir(api.banco, 'turno', { servico_id: noturno, letra: 'A', inicio: '22:00', fim: '06:00' });
    await inserir(api.banco, 'alocacao', { militar_id: militares['COTA-2'], escala_id: null, unidade_id: api.ids.secao, servico_id: noturno, turno_id: turno, data: ontem, origem: 'manual' });
    expect((await ler(hoje)).semEscala).toEqual([
      { servico: { id: noturno, nome: 'Plantão Noturno', cor: '#778899' }, inicio: '00:00', fim: '06:00', vemDoDia: ontem, militares: [expect.objectContaining({ nomeGuerra: 'COTA-2' })] },
    ]);
    expect((await ler(hoje)).semFuncao).toEqual([]);
  });
});

// 6.138 (item 152): quem entrou por permuta autorizada aparece em "Alocados sem função" com o original, como a placa da guarnição (6.125). Cenário fictício; cada teste usa dias próprios.
describe('a permuta de quem está sem função (6.138)', () => {
  // permuta não passa de um mês a outro: os dias ficam todos no mesmo mês, dois à frente do de hoje (o mês que vem é o do "Sem escala", 6.106), seja qual for o dia em que a suíte rode
  const mesDaPermuta = new Date(Date.UTC(Number(HOJE.slice(0, 4)), Number(HOJE.slice(5, 7)) + 1, 1)).toISOString().slice(0, 7);
  const diaDoMes = (n: number): string => `${mesDaPermuta}-${String(n).padStart(2, '0')}`;
  const permutar = async (a: string, b: string) => {
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(r.status, await r.clone().text()).toBe(201);
  };
  const semFuncaoDe = async (data: string) => (await ler(data)).semFuncao.flatMap((g) => g.militares);
  beforeAll(async () => {
    const posto = (await api.banco.query<{ posto_grad_id: string }>('select posto_grad_id from militar where id = $1', [militares['AUX-DIA']])).rows[0]!.posto_grad_id;
    const alfa = await equipePadrao(api.banco, 'Alfa');
    for (const [i, nome] of ['PERM-A', 'PERM-B', 'PERM-C', 'SEM-PERM'].entries()) {
      militares[nome] = await inserir(api.banco, 'militar', { matricula: `10084${i}-${i}`, posto_grad_id: posto, nome_guerra: nome });
      // a permuta só vale entre militares lotados na seção, no Pronto, numa equipe do ciclo
      await inserir(api.banco, 'rastreio', { militar_id: militares[nome], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2020-01-01' });
    }
  });

  it('o militar sem função de uma permuta autorizada traz permutaDe com o original', async () => {
    const a1 = await alocar('PERM-A', ordinario, pronto.id, pronto.a, diaDoMes(1), null, null);
    const a2 = await alocar('PERM-B', ordinario, pronto.id, pronto.a, diaDoMes(2), null, null);
    await permutar(a1, a2);
    // o serviço do dia 1º era do PERM-A e passou ao PERM-B; o do dia 2, ao contrário
    expect((await semFuncaoDe(diaDoMes(1))).find((m) => m.alocacaoId === a1)).toMatchObject({ nomeGuerra: 'PERM-B', permutaDe: { posto: 'SD-E', nomeGuerra: 'PERM-A' } });
    expect((await semFuncaoDe(diaDoMes(2))).find((m) => m.alocacaoId === a2)).toMatchObject({ nomeGuerra: 'PERM-A', permutaDe: { posto: 'SD-E', nomeGuerra: 'PERM-B' } });
  });

  it('o militar sem função sem permuta não traz permutaDe', async () => {
    const a1 = await alocar('PERM-A', ordinario, pronto.id, pronto.a, diaDoMes(3), null, null);
    const a2 = await alocar('PERM-B', ordinario, pronto.id, pronto.a, diaDoMes(4), null, null);
    await alocar('SEM-PERM', ordinario, pronto.id, pronto.a, diaDoMes(3), null, null);
    await permutar(a1, a2);
    const doDia = await semFuncaoDe(diaDoMes(3));
    expect(doDia.map((m) => m.nomeGuerra).sort()).toEqual(['PERM-B', 'SEM-PERM']);
    expect(doDia.find((m) => m.nomeGuerra === 'SEM-PERM')).not.toHaveProperty('permutaDe');
    // a permuta pendente também não conta: antes de autorizada, nada muda
    const p1 = await alocar('PERM-C', ordinario, pronto.id, pronto.a, diaDoMes(5), null, null);
    const p2 = await alocar('SEM-PERM', ordinario, pronto.id, pronto.a, diaDoMes(6), null, null);
    const pendente = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA: p1, alocacaoB: p2, motivo: 'Troca combinada entre os dois' });
    expect(pendente.status, await pendente.clone().text()).toBe(201);
    expect((await semFuncaoDe(diaDoMes(5))).find((m) => m.alocacaoId === p1)).not.toHaveProperty('permutaDe');
  });

  it('a permuta de ontem não aparece na lista de hoje', async () => {
    const ontem = await alocar('PERM-A', ordinario, pronto.id, pronto.a, diaDoMes(7), null, null);
    const longe = await alocar('PERM-B', ordinario, pronto.id, pronto.a, diaDoMes(10), null, null);
    await permutar(ontem, longe);
    expect((await semFuncaoDe(diaDoMes(7))).find((m) => m.alocacaoId === ontem)).toHaveProperty('permutaDe');
    // no dia seguinte a lista é só de quem tem alocação nele: nem o militar da permuta de ontem, nem o selo dele
    await alocar('SEM-PERM', ordinario, pronto.id, pronto.a, diaDoMes(8), null, null);
    const hoje = await semFuncaoDe(diaDoMes(8));
    expect(hoje.map((m) => m.nomeGuerra)).toEqual(['SEM-PERM']);
    expect(hoje[0]).not.toHaveProperty('permutaDe');
  });
});

// 6.180: o Efetivo por dia é uma linha do tempo, e a hora de início manda; no mesmo horário, o mais antigo fica na linha de cima (RN-101: o posto, a antiguidade e a matrícula). Os militares são lançados
// na ordem inversa da esperada, direto no banco.
describe('no mesmo horário, o mais antigo na linha de cima (6.180)', () => {
  const novos = ['MODERNO', 'SEM', 'ANTIGO', 'CHEFE'];
  /** [nome, início] dos trechos ocupados da função Auxiliar do Resgate, na ordem das linhas. */
  const auxiliares = (g: GuarnicaoNoEfetivo) => resumo(g).filter((r) => r[0] === 'Auxiliar').map((r) => [r[1], r[2], r[5]]);

  beforeAll(async () => {
    await inserir(api.banco, 'posto_grad', { sigla: 'ST-E', nome: 'Subtenente E', ordem: 921 });
    const posto = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [sigla])).rows[0]!.id;
    const criar = async (nome: string, matricula: string, sigla: string, antiguidade: number | null) => {
      militares[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: await posto(sigla), nome_guerra: nome, antiguidade, de_teste: true });
    };
    await criar('MODERNO', '101701-1', 'SD-E', 30);
    await criar('SEM', '101702-2', 'SD-E', null);
    await criar('ANTIGO', '101703-3', 'SD-E', 10);
    await criar('CHEFE', '101704-4', 'ST-E', 99);
    // o mesmo posto e a mesma antiguidade: a matrícula decide (a menor, CEDO, vem primeiro)
    await criar('TARDE', '101722-2', 'SD-E', 50);
    await criar('CEDO', '101721-1', 'SD-E', 50);
  });

  it('quatro militares no mesmo turno e na mesma função saem por antiguidade: o posto, o número (quem não tem, por último)', async () => {
    const d = dia(800);
    await definirMeta(d, [resgate]);
    for (const nome of novos) await alocar(nome, ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    const g = card(await ler(d), 'Resgate');
    expect(auxiliares(g).map((r) => r[0])).toEqual(['CHEFE', 'ANTIGO', 'MODERNO', 'SEM']);
  });

  it('o horário continua mandando: o trecho das 08h vem antes do das 20h na mesma linha, mesmo com o mais antigo no turno B', async () => {
    const d = dia(810); // longe do 800: o turno B do CHEFE atravessa a meia-noite e apareceria no dia seguinte
    await definirMeta(d, [resgate]);
    // o MODERNO no turno A (08h às 20h) e o CHEFE (o mais antigo) no turno B (20h às 08h): um emenda no outro, na mesma linha
    await alocar('CHEFE', ordinario, pronto.id, pronto.b, d, resgate, auxiliar);
    await alocar('MODERNO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    const g = card(await ler(d), 'Resgate');
    const linhas = g.funcoes.find((f) => f.funcao === 'Auxiliar')!.linhas.map((l) => l.filter((t) => t.ocupante).map((t) => [t.ocupante!.nomeGuerra, t.inicio])).filter((l) => l.length);
    expect(linhas).toEqual([[['MODERNO', 480], ['CHEFE', 1200]]]);
  });

  it('dois no turno A e dois no turno B: a primeira linha leva o mais antigo do A e o mais antigo do B, a segunda os seguintes', async () => {
    const d = dia(840);
    await definirMeta(d, [resgate]);
    // lançados misturados: o SEM e o CHEFE (o mais antigo de todos) no B; o MODERNO e o ANTIGO no A
    await alocar('SEM', ordinario, pronto.id, pronto.b, d, resgate, auxiliar);
    await alocar('MODERNO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    await alocar('CHEFE', ordinario, pronto.id, pronto.b, d, resgate, auxiliar);
    await alocar('ANTIGO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    const g = card(await ler(d), 'Resgate');
    const linhas = g.funcoes.find((f) => f.funcao === 'Auxiliar')!.linhas.map((l) => l.filter((t) => t.ocupante).map((t) => [t.ocupante!.nomeGuerra, t.inicio])).filter((l) => l.length);
    expect(linhas).toEqual([[['ANTIGO', 480], ['CHEFE', 1200]], [['MODERNO', 480], ['SEM', 1200]]]);
  });

  it('com o mesmo posto e a mesma antiguidade, decide a matrícula', async () => {
    const d = dia(830);
    await definirMeta(d, [resgate]);
    // lançados na ordem inversa: TARDE (a matrícula maior) primeiro
    await alocar('TARDE', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    await alocar('CEDO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    expect(auxiliares(card(await ler(d), 'Resgate')).map((r) => r[0])).toEqual(['CEDO', 'TARDE']);
  });

  it('quem acumula a função entra na posição da antiguidade dele, e não no fim: o CHEFE (o mais antigo) fica na linha de cima', async () => {
    const d = dia(820);
    await definirMeta(d, [resgate]);
    await alocar('MODERNO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    // o CHEFE é Motorista do Resgate e acumula uma vaga de Auxiliar; foi lançado depois
    const doChefe = await alocar('CHEFE', ordinario, pronto.id, pronto.a, d, resgate, motorista);
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doChefe, modelo_id: resgate, funcao_id: auxiliar });
    const g = card(await ler(d), 'Resgate');
    expect(auxiliares(g)).toEqual([['CHEFE', 480, true], ['MODERNO', 480, false]]);
  });

  it('quem acumula a função no meio dela fica no meio: entre o mais antigo e o mais moderno (6.184)', async () => {
    const d = dia(850);
    await definirMeta(d, [resgate]);
    // o MODERNO (antiguidade 30) é Motorista do Resgate e acumula uma vaga de Auxiliar, onde o ANTIGO (10) e o SEM (sem número) são da vaga; o acúmulo foi lançado antes dos dois
    const doModerno = await alocar('MODERNO', ordinario, pronto.id, pronto.a, d, resgate, motorista);
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doModerno, modelo_id: resgate, funcao_id: auxiliar });
    await alocar('SEM', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    await alocar('ANTIGO', ordinario, pronto.id, pronto.a, d, resgate, auxiliar);
    const g = card(await ler(d), 'Resgate');
    expect(auxiliares(g)).toEqual([['ANTIGO', 480, false], ['MODERNO', 480, true], ['SEM', 480, false]]);
  });
});

// 6.280 (item 243): o dia seguinte, antes das 08h, aparece na ponta das 24h às 08h dos serviços de 00h às 24h, só para ver: entra na mesma consulta, em minutos de 1440 a 1920, e não conta na ativação, nas faltas
// nem na contagem do dia. Cenário fictício: a Florestal (Motorista 1) vinculada ao Plantão de 24h (00h às 00h); a Incêndio (Motorista 1) ao Plantão das 08h às 08h.
describe('o dia seguinte na ponta das 24h às 08h (6.280)', () => {
  let florestal: string;
  let incendio: string;
  let plantao: { id: string; a: string };
  let longo: { id: string; a: string };
  let manha: { id: string; a: string };
  let escala24: string;
  let escala08: string;
  const mil: Record<string, string> = {};
  const amanha = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const lugar = (nome: string, d: string, turno: string, guarnicao: string) => inserir(api.banco, 'alocacao', { militar_id: mil[nome], escala_id: escala24, servico_id: plantao.id, turno_id: turno, data: d, modelo_id: guarnicao, funcao_id: motorista, origem: 'manual' });

  beforeAll(async () => {
    plantao = (await servicoComTurnos('Plantão de 24h', 'ordinario', '#456789', [['A', '00:00', '00:00']])) as typeof plantao;
    manha = (await servicoComTurnos('Plantão cedo', 'ordinario', '#456780', [['A', '04:00', '12:00']])) as typeof manha;
    longo = (await servicoComTurnos('Plantão das 08h', 'ordinario', '#456781', [['A', '08:00', '08:00']])) as typeof longo;
    florestal = await criarModelo('Florestal', [{ funcaoId: motorista, minimo: 1, maximo: 1 }]);
    incendio = await criarModelo('Incêndio', [{ funcaoId: motorista, minimo: 1, maximo: 1 }]);
    escala24 = await criarEscala('Escala de 24h', [plantao.id, manha.id], [{ modeloId: florestal, inicio: '00:00', fim: '00:00' }]);
    escala08 = await criarEscala('Escala das 08h', [longo.id], [{ modeloId: incendio, inicio: '08:00', fim: '08:00' }]);
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-E'")).rows[0]!.id;
    for (const [i, nome] of ['CARDOSO', 'SOUZA', 'PRADO'].entries()) mil[nome] = await inserir(api.banco, 'militar', { matricula: `10091${i}-${i}`, posto_grad_id: posto, nome_guerra: nome });
    for (const nome of Object.keys(mil)) militares[nome] = mil[nome]!;
  });

  it('o dia seguinte entra na ponta: o trecho vai de 1440 a 1920, com a marca vaiParaODia e o horário no relógio', async () => {
    const [d, d1] = [dia(900), dia(901)];
    await definirMeta(d, [florestal]);
    await lugar('SOUZA', d, plantao.a, florestal);
    const id = await lugar('CARDOSO', d1, plantao.a, florestal);
    const g = card(await ler(d), 'Florestal');
    expect(resumo(g)).toEqual([['Motorista', 'SOUZA', 0, 1440, 'Plantão de 24h', false], ['Motorista', 'CARDOSO', 1440, 1920, 'Plantão de 24h', false]]);
    const trecho = g.funcoes[0]!.linhas.flat().find((t) => t.ocupante?.nomeGuerra === 'CARDOSO')!;
    expect(trecho.ocupante!.alocacoes).toEqual([{ alocacaoId: id, escalaId: escala24, acumuloId: null, inicio: '00:00', fim: '08:00', acumulaCom: [], vaiParaODia: d1 }]);
  });

  it('o turno do dia seguinte que começa às 08h não entra', async () => {
    const [d, d1] = [dia(902), dia(903)];
    await definirMeta(d, [incendio]);
    await inserir(api.banco, 'alocacao', { militar_id: mil.CARDOSO, escala_id: escala08, servico_id: longo.id, turno_id: longo.a, data: d1, modelo_id: incendio, funcao_id: motorista, origem: 'manual' });
    expect(resumo(card(await ler(d), 'Incêndio'))).toEqual([]);
  });

  it('só a guarnição cujo serviço termina às 24h ganha a ponta: a de 08h às 08h, e a de 08h às 20h, não', async () => {
    const [d, d1] = [dia(912), dia(913)];
    await definirMeta(d, [incendio]);
    await inserir(api.banco, 'alocacao', { militar_id: mil.PRADO, escala_id: escala24, servico_id: manha.id, turno_id: manha.a, data: d1, modelo_id: incendio, funcao_id: motorista, origem: 'manual' });
    await inserir(api.banco, 'alocacao', { militar_id: mil.SOUZA, escala_id: escala08, servico_id: longo.id, turno_id: longo.a, data: d, modelo_id: incendio, funcao_id: motorista, origem: 'manual' });
    // o serviço de hoje vai até as 08h de amanhã: o turno das 04h de amanhã não é ponta nenhuma, e sim o serviço de amanhã
    expect(resumo(card(await ler(d), 'Incêndio'))).toEqual([['Motorista', 'SOUZA', 480, 1920, 'Plantão das 08h', false]]);
  });

  it('o turno do dia seguinte das 04h às 12h é cortado às 08h', async () => {
    const [d, d1] = [dia(904), dia(905)];
    await definirMeta(d, [florestal]);
    await inserir(api.banco, 'alocacao', { militar_id: mil.PRADO, escala_id: escala24, servico_id: manha.id, turno_id: manha.a, data: d1, modelo_id: florestal, funcao_id: motorista, origem: 'manual' });
    const g = card(await ler(d), 'Florestal');
    expect(resumo(g)).toEqual([['Motorista', 'PRADO', 1680, 1920, 'Plantão cedo', false]]);
    expect(g.funcoes[0]!.linhas.flat().find((t) => t.ocupante)!.ocupante!.alocacoes[0]).toMatchObject({ inicio: '04:00', fim: '08:00', vaiParaODia: d1 });
  });

  it('o mesmo militar hoje e amanhã na mesma função fica em dois trechos: [0, 1440] e [1440, 1920]', async () => {
    const [d, d1] = [dia(906), dia(907)];
    await definirMeta(d, [florestal]);
    await lugar('SOUZA', d, plantao.a, florestal);
    await lugar('SOUZA', d1, plantao.a, florestal);
    const g = card(await ler(d), 'Florestal');
    expect(resumo(g).map((r) => [r[1], r[2], r[3]])).toEqual([['SOUZA', 0, 1440], ['SOUZA', 1440, 1920]]);
  });

  it('o dia seguinte não conta: alocados, ativada e faltas são os mesmos com e sem ele', async () => {
    const [d, d1] = [dia(908), dia(909)];
    await definirMeta(d, [florestal]);
    const sem = card(await ler(d), 'Florestal');
    await lugar('CARDOSO', d1, plantao.a, florestal);
    const com = card(await ler(d), 'Florestal');
    expect(resumo(com)).toHaveLength(1);
    expect([com.alocados, com.ativada, com.faltas]).toEqual([sem.alocados, sem.ativada, sem.faltas]);
    expect(vagas(com)).toEqual(vagas(sem));
    // quem só tem gente do dia seguinte continua sem ninguém hoje: a vaga de hoje segue aberta
    expect(com.alocados).toBe(0);
    expect(com.ativada).toBe(false);
  });

  it('a guarnição fora da meta com gente só no dia seguinte não aparece no dia: ela entra pelo que é de hoje (ou de ontem)', async () => {
    const [d, d1] = [dia(910), dia(911)];
    await lugar('PRADO', d1, plantao.a, florestal);
    expect((await ler(d)).guarnicoes.find((x) => x.nome === 'Florestal')).toBeUndefined();
    // e com alguém hoje, ela aparece com os dois
    await lugar('SOUZA', d, plantao.a, florestal);
    expect(resumo(card(await ler(d), 'Florestal')).map((r) => r[1])).toEqual(['SOUZA', 'PRADO']);
  });
});

describe('a guarnição da meta no cartão (9.1.2)', () => {
  it('o cartão da guarnição que está na meta do dia diz a guarnição cadastrada dela (o nome vem do modelo enquanto o usuário não a renomeia); o de fora da meta não diz', async () => {
    const d = dia(300);
    await definirMeta(d, [abt]);
    const e = await ler(d);
    const daAbt = (await api.banco.query<{ id: string }>('select id from guarnicao where modelo_id = $1 and unidade_id = $2', [abt, api.ids.secao])).rows[0]!;
    expect(card(e, 'ABT')).toMatchObject({ guarnicaoId: daAbt.id, guarnicaoNome: 'ABT', ordem: 1 });
    // uma guarnição com gente no dia mas fora da meta não tem a guarnição da meta
    await alocar('MOT-A', ordinario, pronto.id, pronto.a, d, resgate, motorista);
    const fora = card(await ler(d), 'Resgate');
    expect(fora.ordem).toBeNull();
    expect(fora.guarnicaoId).toBeUndefined();
  });
});
