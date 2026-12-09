import { diaDaSemana, diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.83, Tarefa 2: a emenda proibida (RN-24) pelo tipo do serviço e pelo parâmetro "Permitir PJES antes do Pronto ou do Saldo?". Cenário fictício (D7): uma seção com o
// Bioma (PJES, 19h às 7h), o Pronto e o Saldo (ordinários, 7h às 19h), numa escala só. O PJES da noite de sexta termina às 7h de sábado, quando o Pronto e o Saldo começam.
// O nome "JES" nem aparece: a regra é pelo tipo.
let api: ApiDeTeste;
let escalaId: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
// 6.147 (item 91): a recusa da emenda tem frase própria; o "Choque de horário" fica para o horário que se cruza de verdade
const EMENDA_PROIBIDA = 'O PJES termina na hora em que o outro serviço começa, e a unidade não permite emendar';
const proximoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
};
const mes = proximoMes(hojeRecife().slice(0, 7));
const sextas = diasDoMes(mes).filter((d) => diaDaSemana(d) === 5).slice(0, 4);
const sabado = (sexta: string) => `${sexta.slice(0, 8)}${String(Number(sexta.slice(8)) + 1).padStart(2, '0')}`;

const criarMilitar = async (nome: string, jornada: 'pronto' | 'adm', n: number) => {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${700 + n}-${n}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada, desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
};
const alocar = (nome: string, servicoNome: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data, origem: 'manual' });
const escalar = (nome: string, servicoNome: string, data: string) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: servico[servicoNome]!.turno, guarnicaoId: null, funcaoId: null });
const permitir = async (valor: 'true' | 'false') => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave: 'PERMITIR_PJES_ANTES_DO_PRONTO', valor, vigencia: mes })).status).toBe(201);

beforeAll(async () => {
  api = await montarApi();
  // a Tarde (10h às 14h) só entra nos testes da sobreposição: cruza com o Pronto e o Saldo
  for (const [nome, tipo, inicio, fim] of [['Bioma', 'pjes', '19:00', '07:00'], ['Pronto', 'ordinario', '07:00', '19:00'], ['Saldo', 'ordinario', '07:00', '19:00'], ['Tarde', 'ordinario', '10:00', '14:00']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: ['Bioma', 'Pronto', 'Saldo', 'Tarde'].map((n) => servico[n]!.id) })).status).toBe(200);
  await criarMilitar('ALFA', 'pronto', 1);
  await criarMilitar('BRAVO', 'adm', 2);
  await criarMilitar('CHARLIE', 'pronto', 3);
  await criarMilitar('DELTA', 'pronto', 4);
  await criarMilitar('ECHO', 'pronto', 5);
  expect(sextas.length).toBeGreaterThanOrEqual(4);
});
afterAll(async () => {
  await api.fechar();
});

const grade = async () => (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json() as Promise<{ grupos: { linhas: { militarId: string; paresDeChoque: { de: string; ate: string }[]; choques: string[] }[] }[] }>;
const linhaDe = async (nome: string) => (await grade()).grupos.flatMap((g) => g.linhas).find((l) => l.militarId === militar[nome])!;

describe('a emenda proibida pelo tipo do serviço (6.83)', () => {
  it('o parâmetro aparece em Regras do processo com "Não"', async () => {
    const lista = (await (await api.pedir('escalante', 'GET', `${secao()}/parametros?mes=${mes}`)).json()) as { chave: string; rotulo: string; descricao: string; tipo: string; valor: unknown; origem: string }[];
    const p = lista.find((x) => x.chave === 'PERMITIR_PJES_ANTES_DO_PRONTO');
    expect(p).toMatchObject({
      rotulo: 'Permitir PJES antes do Pronto ou do Saldo?', tipo: 'simnao', valor: false, origem: 'padrao',
      descricao: 'Sim deixa o militar tirar um PJES e emendar em seguida com um Pronto ou um Saldo. O contrário (Pronto ou Saldo antes do PJES) é sempre permitido.',
    });
  });

  it('escalar Pronto às 7h depois de um PJES que termina às 7h é recusado', async () => {
    await alocar('ALFA', 'Bioma', sextas[0]!);
    const r = await escalar('ALFA', 'Pronto', sabado(sextas[0]!));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(EMENDA_PROIBIDA);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.ALFA, sabado(sextas[0]!)])).rows).toHaveLength(0);
  });

  it('com o parâmetro em Sim, passa; voltando a Não, recusa de novo', async () => {
    await permitir('true');
    expect((await escalar('ALFA', 'Pronto', sabado(sextas[0]!))).status).toBe(201);
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.ALFA, sabado(sextas[0]!)]);
    await permitir('false');
    expect((await escalar('ALFA', 'Pronto', sabado(sextas[0]!))).status).toBe(409);
  });

  it('Saldo depois de um PJES também é recusado; PJES depois de Pronto passa', async () => {
    // o Saldo é do Adm (num sábado não há expediente)
    await alocar('BRAVO', 'Bioma', sextas[1]!);
    const saldo = await escalar('BRAVO', 'Saldo', sabado(sextas[1]!));
    expect(saldo.status).toBe(409);
    expect((await saldo.json()).erro).toBe(EMENDA_PROIBIDA);
    // o inverso é permitido: Pronto de sexta às 7h e o Bioma que começa às 19h, quando o Pronto termina (cota e voluntariado à parte: a cota vem cadastrada)
    const servicoId = servico.Bioma!.id;
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId, quantidade: 10, prioridade: 1 })).status).toBe(201);
    await alocar('ALFA', 'Pronto', sextas[2]!);
    const depois = await escalar('ALFA', 'Bioma', sextas[2]!);
    expect(depois.status, JSON.stringify(await depois.clone().json())).toBe(201);
  });

  it('o PJES lançado antes de um Pronto que já existe também é recusado (a candidata é o lado "de")', async () => {
    await permitir('false');
    await alocar('ALFA', 'Pronto', sabado(sextas[3]!));
    const r = await escalar('ALFA', 'Bioma', sextas[3]!);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(EMENDA_PROIBIDA);
  });

  it('a Grade marca a emenda e manda o par de dias, e com o parâmetro em Sim a emenda some', async () => {
    await permitir('false');
    // o PJES da sexta e o Pronto do sábado de ALFA (o primeiro par do teste anterior ficou gravado: o PJES de sextas[0])
    await alocar('ALFA', 'Pronto', sabado(sextas[0]!));
    const linha = await linhaDe('ALFA');
    expect(linha.paresDeChoque).toContainEqual({ de: sextas[0]!, ate: sabado(sextas[0]!) });
    expect(linha.choques).toEqual(expect.arrayContaining([sextas[0]!, sabado(sextas[0]!)]));
    await permitir('true');
    const livre = await linhaDe('ALFA');
    expect(livre.paresDeChoque).not.toContainEqual({ de: sextas[0]!, ate: sabado(sextas[0]!) });
    expect(livre.choques).not.toContain(sextas[0]!);
    await permitir('false');
  });
});

describe('a frase da emenda e o choque de verdade (6.147, item 91)', () => {
  it('sobreposição e emenda juntas: Choque de horário (o PJES encosta no Pronto e a Tarde cruza com ele)', async () => {
    await permitir('false');
    await alocar('CHARLIE', 'Bioma', sextas[1]!);
    await alocar('CHARLIE', 'Tarde', sabado(sextas[1]!));
    const r = await escalar('CHARLIE', 'Pronto', sabado(sextas[1]!));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Choque de horário');
  });

  it('sobreposição de verdade, sem emenda nenhuma: Choque de horário', async () => {
    await permitir('false');
    await alocar('ECHO', 'Tarde', sabado(sextas[2]!));
    const r = await escalar('ECHO', 'Pronto', sabado(sextas[2]!));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Choque de horário');
  });

  it('a lista de fora conta a emenda à parte: na troca de militar, quem só emenda fica de fora com a frase da emenda', async () => {
    await permitir('false');
    // a vaga é o Bioma (PJES) da sexta; quem está nela é ECHO. DELTA tem o Pronto do sábado, que começa às 7h, quando o Bioma termina: só não pode porque emenda
    await alocar('DELTA', 'Pronto', sabado(sextas[3]!));
    const incumbente = await alocar('ECHO', 'Bioma', sextas[3]!);
    const r = await api.pedir('escalante', 'GET', `/api/alocacoes/${incumbente}/trocas`);
    expect(r.status).toBe(200);
    // a troca de militar põe quem está em choque entre os que ficaram de fora, com o motivo
    const trocas = (await r.json()) as { livres: { fora: { motivo: string; quantidade: number }[] } };
    expect(trocas.livres.fora).toContainEqual({ motivo: EMENDA_PROIBIDA, quantidade: expect.any(Number) });
    expect(trocas.livres.fora.map((x) => x.motivo)).not.toContain('Choque de horário');
  });

  it('a Grade (o painel do dia) diz "Emenda proibida: ... e a unidade não permite emendar"', async () => {
    await permitir('false');
    // o Pronto do sábado de DELTA já está lançado (o teste anterior); com o PJES da sexta, a frase do dia do Pronto
    await alocar('DELTA', 'Bioma', sextas[3]!);
    const r = await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}/militares/${militar.DELTA}/dias/${sabado(sextas[3]!)}`);
    expect(r.status).toBe(200);
    const painel = (await r.json()) as { choques: string[] };
    expect(painel.choques).toHaveLength(1);
    expect(painel.choques[0]).toMatch(/^Emenda proibida: Bioma A \(.*\)( do dia [\d/]+)? termina quando Pronto A \(.*\) começa, e a unidade não permite emendar$/);
  });
});

