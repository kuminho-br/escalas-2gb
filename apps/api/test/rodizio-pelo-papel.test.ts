import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { equipeDoDia1, equipeJaNoMes, equipesDoCiclo } from '../src/escala/ciclo-do-mes.ts';
import { guarnicoesDoPronto } from '../src/escala/funcoes-padrao.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { previaDoZerar } from '../src/escala/zerar.ts';
import { servicosDaRodada } from '../src/oficiais/leitura.ts';
import { voluntariadoDoMilitar } from '../src/voluntariado/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.307.1 (Herança, etapa 5, parte 1): o Pronto e o JES achados pelo papel e pelo tipo, e não pelo nome. A prova é a da 6.300: a saída de cada leitura, com o serviço do rodízio de nome "Pronto", é a mesma
// com ele renomeado ("Prontidão" e "pronto" minúsculo). Cenário fictício: a seção com o Pronto A e B, duas militares da Alfa, o Pronto de dezembro (que dá a equipe do dia 1) e o de janeiro (que a pré-escala,
// o Zerar e o voluntariado leem). Hoje é 28/12/2026. A outra seção não tem serviço do rodízio: as leituras respondem como sempre responderam sem o Pronto.
fixarHoje('2026-12-28');
const MES = '2027-01';
const ANTERIOR = '2026-12';
const dia = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let sbx: string;
let escala: string;
let escalaSbx: string;
let dosOficiais: string;
const servico: Record<string, string> = {};
const militar: Record<string, string> = {};
const secao = () => api.ids.secao;

let seq = 0;
async function criarMilitar(nome: string, unidade: string, antiguidade: number) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(7900 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: '2026-10-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const novoServico = async (chave: string, unidade: string, nome: string, tipo: string, turnos: [string, string, string][]) => {
  servico[chave] = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
  for (const [letra, inicio, fim] of turnos) await inserir(api.banco, 'turno', { servico_id: servico[chave], letra, inicio, fim });
};
const turnoDe = async (chave: string, letra: string) => (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1 and letra = $2', [servico[chave], letra])).rows[0]!.id;
const alocar = async (nome: string, chave: string, letra: string, data: string, unidade: string, esc: string, origem: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: esc, unidade_id: unidade, servico_id: servico[chave], turno_id: await turnoDe(chave, letra), data, origem });
/** Renomeia pelo banco: o que está em prova é a leitura (renomear pela API é o assunto de servico-pelo-papel). */
const renomear = async (chave: string, nome: string) => {
  await api.banco.query('update servico set nome = $2 where id = $1', [servico[chave], nome]);
};

/** As cinco leituras da seção do rodízio, na forma que se compara. */
async function lerAsDaSecao() {
  const { equipes, tamanho } = await equipesDoCiclo(api.banco, secao(), MES);
  const detectada = await equipeDoDia1(api.banco, secao(), MES);
  const noMes = await equipeJaNoMes(api.banco, secao(), MES, equipes, tamanho);
  const pre = await planejarPreEscala(api.banco, escala, MES, null, secao());
  const zerar = await previaDoZerar(api.banco, escala, secao(), MES);
  return {
    equipeDoDia1: detectada,
    equipeNoMes: noMes?.id ?? null,
    preEscala: pre.novas.map((n) => `${n.data}|${n.militarId}|${n.servicoId}|${n.turnoId}`).sort(),
    avisosDaPreEscala: pre.previa.avisos,
    guarnicoes: (await guarnicoesDoPronto(api.banco, escala, secao(), MES)).map((g) => [g.nome, g.turnos]),
    zerar: { saem: zerar.saem, remocoes: zerar.remocoes },
    folgas: (await voluntariadoDoMilitar(api.banco, secao(), militar.ALFA1!, MES, api.usuarios.escalante)).folgas,
  };
}
/** As mesmas leituras na seção sem serviço do rodízio. */
async function lerAsDaOutra() {
  const pre = await planejarPreEscala(api.banco, escalaSbx, MES, null, sbx);
  return {
    equipeDoDia1: await equipeDoDia1(api.banco, sbx, MES),
    preEscala: pre.novas,
    guarnicoes: await guarnicoesDoPronto(api.banco, escalaSbx, sbx, MES),
    zerar: await previaDoZerar(api.banco, escalaSbx, sbx, MES),
    folgas: (await voluntariadoDoMilitar(api.banco, sbx, militar.BRAVO1!, MES, api.usuarios.admin)).folgas,
  };
}

const saidas: { antes?: Awaited<ReturnType<typeof lerAsDaSecao>> } = {};

beforeAll(async () => {
  api = await montarApi();
  sbx = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª SB de teste', mae_id: api.ids.gb, desde: '2026-11-01' });
  const combatente = await inserir(api.banco, 'funcao', { unidade_id: secao(), nome: 'Combatente' });
  const abt = (await (await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, { nome: 'ABT', vigencia: '2026-10', versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] } })).json()).id as string;
  await novoServico('pronto', secao(), 'Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.pronto] })).status).toBe(200);
  for (const m of [ANTERIOR, MES]) {
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${m}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);
  }
  await criarMilitar('ALFA1', secao(), 1);
  await criarMilitar('ALFA2', secao(), 2);
  // dezembro: a Alfa de serviço nos dias 26 e 30 (de quatro em quatro), o que dá a equipe do dia 1; janeiro: nos dias 3 e 7, já lançado pela pré-escala (o Zerar tem o que levar)
  for (const d of [26, 30]) await alocar('ALFA1', 'pronto', 'A', dia(ANTERIOR, d), secao(), escala, 'manual');
  for (const d of [3, 7]) await alocar('ALFA1', 'pronto', 'A', dia(MES, d), secao(), escala, 'pre_escala');
  // a seção sem serviço do rodízio: o serviço dela chama-se Plantão (nenhum papel o cumpre) e tem o próprio Pronto de dezembro
  await novoServico('plantao', sbx, 'Plantão', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  escalaSbx = (await (await api.pedir('admin', 'POST', `/api/unidades/${sbx}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaSbx}/servicos`, { servicoIds: [servico.plantao] })).status).toBe(200);
  await criarMilitar('BRAVO1', sbx, 3);
  for (const d of [26, 30]) await alocar('BRAVO1', 'plantao', 'A', dia(ANTERIOR, d), sbx, escalaSbx, 'manual');
  // os oficiais: o JES (lançado antes) e o Saldo, com o papel de cada um dito no cadastro da escala (6.313.1)
  await novoServico('jesOficiais', secao(), 'JES', 'pjes', [['A', '08:00', '20:00']]);
  await novoServico('saldoOficiais', secao(), 'Saldo dos oficiais', 'ordinario', [['A', '08:00', '20:00']]);
  dosOficiais = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Oficiais', titulo: 'Oficiais', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
  await api.banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 1, 'saldo'), ($1, $3, 2, 'lancado_antes')", [dosOficiais, servico.saldoOficiais, servico.jesOficiais]);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o Pronto achado pelo papel do rodízio', () => {
  it('com o nome de sempre, as leituras dão o que a Alfa de serviço implica (a prova de que o cenário diz algo)', async () => {
    saidas.antes = await lerAsDaSecao();
    const a = saidas.antes;
    expect(a.equipeDoDia1.equipeId).not.toBeNull();
    expect(a.equipeNoMes).toBe(a.equipeDoDia1.equipeId);
    expect(a.preEscala.length).toBeGreaterThan(0);
    expect(a.guarnicoes).toEqual([['ABT', ['A', 'B']]]);
    expect(a.zerar.saem).toBe(2);
    expect(a.folgas).not.toBeNull();
  });

  it.each([['Prontidão'], ['pronto']])('prontidaoFunciona: o serviço do rodízio renomeado para "%s": a pré-escala, as funções padrão, o Zerar, o ciclo do mês e o voluntariado dão o mesmo', async (nome) => {
    await renomear('pronto', nome);
    expect(await lerAsDaSecao()).toEqual(saidas.antes);
  });

  it('a lista de escalas marca a que tem o serviço do rodízio, com o nome que ele tiver (a Escala do mês abre por ela)', async () => {
    const lista = (await (await api.pedir('escalante', 'GET', `/api/unidades/${secao()}/escalas?mes=${MES}`)).json()) as { id: string; servicos: string[]; comRodizio: boolean }[];
    expect(lista.find((e) => e.id === escala)).toMatchObject({ servicos: ['pronto'], comRodizio: true });
    expect(lista.find((e) => e.id === dosOficiais)?.comRodizio ?? false).toBe(false);
  });

  it('semRodizioNaoQuebra: a seção sem serviço do rodízio responde como sempre sem o Pronto, e sem erro', async () => {
    const r = await lerAsDaOutra();
    expect(r.equipeDoDia1.equipeId).toBeNull();
    expect(r.preEscala).toEqual([]);
    expect(r.guarnicoes).toEqual([]);
    expect(r.zerar.saem).toBe(0);
    expect(r.folgas).toBeNull();
  });
});

describe('o JES dos oficiais achado pelo papel', () => {
  it('jesDosOficiaisPeloPapel: o JES dos oficiais renomeado ("JES Oficiais") continua sendo achado, e o Saldo é o outro', async () => {
    const antes = await servicosDaRodada(api.banco, dosOficiais);
    expect(antes.lancadosAntes.map((s) => s.id)).toEqual([servico.jesOficiais]);
    expect(antes.saldo?.id).toBe(servico.saldoOficiais);
    await renomear('jesOficiais', 'JES Oficiais');
    const depois = await servicosDaRodada(api.banco, dosOficiais);
    expect(depois.lancadosAntes.map((s) => s.id)).toEqual([servico.jesOficiais]);
    expect(depois.lancadosAntes[0]?.nome).toBe('JES Oficiais');
    expect(depois.saldo?.id).toBe(servico.saldoOficiais);
  });
});

describe('o rodízio herdado de cima', () => {
  it('a seção que só tem a escala ligada ao Pronto do grupamento também o acha pelo papel (a lista de escalas e a pré-escala)', async () => {
    // o Pronto do 2º GB assume o papel no grupamento (o gatilho da 0128); a seção nova não tem serviço próprio e herda o papel
    await novoServico('gbPronto', api.ids.gb, 'Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
    const sbh = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª SB de teste', mae_id: api.ids.gb, desde: '2026-11-01' });
    const esc = (await (await api.pedir('admin', 'POST', `/api/unidades/${sbh}/escalas`, { nome: 'Ordinário' })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${esc}/servicos`, { servicoIds: [servico.gbPronto] })).status).toBe(200);
    const lista = (await (await api.pedir('admin', 'GET', `/api/unidades/${sbh}/escalas?mes=${MES}`)).json()) as { id: string; comRodizio: boolean }[];
    expect(lista.find((e) => e.id === esc)?.comRodizio).toBe(true);
    const pre = await planejarPreEscala(api.banco, esc, MES, null, sbh);
    expect(pre.previa.avisos.some((a) => a.includes('não tem o serviço Pronto'))).toBe(false);
  });
});

// 6.310: o rodízio troca na aba Equipes (a rota), e a próxima pré-escala lança as equipes no serviço novo; o que já estava gravado fica no antigo.
describe('preEscalaUsaORodizioNovo: a troca do serviço do rodízio', () => {
  it('trocado o rodízio da seção, a pré-escala do mês lança as equipes no serviço novo, e as alocações antigas ficam onde estavam', async () => {
    await novoServico('rodizioNovo', secao(), 'Rodízio Novo', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
    // o papel do rodízio da seção ainda é o Pronto (por nome, dado pelo cenário): a troca vem pela rota, como na aba Equipes
    const antes = (await api.banco.query<{ id: string; servico_id: string }>('select id, servico_id from alocacao where escala_id = $1', [escala])).rows;
    expect(antes.length).toBeGreaterThan(0);
    const r = await api.pedir('admin', 'PUT', `/api/unidades/${secao()}/servicos-dos-papeis`, { papel: 'rodizio', servicoId: servico.rodizioNovo });
    expect(r.status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.pronto, servico.rodizioNovo] })).status).toBe(200);
    // a equipe do dia 1 sai do que já está no serviço do rodízio: o serviço novo começa com o mês anterior (a Alfa de serviço nos dias 26 e 30), como o Pronto tinha
    for (const d of [26, 30]) await alocar('ALFA1', 'rodizioNovo', 'A', dia(ANTERIOR, d), secao(), escala, 'manual');
    const pre = await planejarPreEscala(api.banco, escala, MES, null, secao());
    const doRodizio = pre.novas.filter((n) => n.escalaId !== null);
    expect(doRodizio.length).toBeGreaterThan(0);
    expect(new Set(doRodizio.map((n) => n.servicoId))).toEqual(new Set([servico.rodizioNovo]));
    // a Escala do mês abre pela escala que tem o rodízio novo, e o Zerar conta o do serviço novo e o do antigo sem erro
    const lista = (await (await api.pedir('escalante', 'GET', `/api/unidades/${secao()}/escalas?mes=${MES}`)).json()) as { id: string; comRodizio: boolean }[];
    expect(lista.find((e) => e.id === escala)?.comRodizio).toBe(true);
    await expect(previaDoZerar(api.banco, escala, secao(), MES)).resolves.toMatchObject({ saem: expect.any(Number) });
    // as alocações de antes seguem no serviço antigo
    expect((await api.banco.query<{ id: string; servico_id: string }>('select id, servico_id from alocacao where escala_id = $1 and id = any($2::uuid[])', [escala, antes.map((a) => a.id)])).rows.sort((a, b) => a.id.localeCompare(b.id))).toEqual([...antes].sort((a, b) => a.id.localeCompare(b.id)));
  });
});

describe('rodizioHerdadoEDepoisProprio: a seção que herdava o rodízio de cima e passa a ter o seu (6.310)', () => {
  it('com os dois serviços na escala, a pré-escala lança só no novo (nunca em dobro); sem o novo na escala, avisa em vez de seguir no de cima; voltando ao de cima, volta o de cima', async () => {
    const s9 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB PP', nome: '9ª SB herdeira de teste', mae_id: api.ids.gb, desde: '2026-11-01' });
    const combatente = await inserir(api.banco, 'funcao', { unidade_id: s9, nome: 'Combatente' });
    const abt = (await (await api.pedir('admin', 'POST', `/api/unidades/${s9}/guarnicoes`, { nome: 'ABT', vigencia: '2026-10', versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] } })).json()).id as string;
    const esc = (await (await api.pedir('admin', 'POST', `/api/unidades/${s9}/escalas`, { nome: 'Ordinário' })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${esc}/servicos`, { servicoIds: [servico.gbPronto] })).status).toBe(200);
    for (const m of [ANTERIOR, MES]) {
      expect((await api.pedir('admin', 'PUT', `/api/escalas/${esc}/vinculos/${m}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);
    }
    await criarMilitar('NONA1', s9, 90);
    const turnoGb = async (letra: string) => (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1 and letra = $2', [servico.gbPronto, letra])).rows[0]!.id;
    for (const d of [26, 30]) await inserir(api.banco, 'alocacao', { militar_id: militar.NONA1, escala_id: esc, unidade_id: s9, servico_id: servico.gbPronto, turno_id: await turnoGb('A'), data: dia(ANTERIOR, d), origem: 'manual' });
    const doServico = async () => (await planejarPreEscala(api.banco, esc, MES, null, s9)).novas.filter((n) => n.escalaId !== null);
    const herdado = await doServico();
    expect(herdado.length).toBeGreaterThan(0);
    expect(new Set(herdado.map((n) => n.servicoId))).toEqual(new Set([servico.gbPronto]));
    // a seção passa a ter o seu rodízio (A e B), e a escala fica com os dois serviços (o de cima já tem alocação e não sai dela)
    await novoServico('proprioDaNona', s9, 'Rodízio da 9ª', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
    expect((await api.pedir('admin', 'PUT', `/api/unidades/${s9}/servicos-dos-papeis`, { papel: 'rodizio', servicoId: servico.proprioDaNona })).status).toBe(200);
    // só o de cima na escala: a pré-escala não segue lançando nele, e diz por quê
    const semNovo = await planejarPreEscala(api.banco, esc, MES, null, s9);
    expect(semNovo.novas.filter((n) => n.escalaId !== null)).toEqual([]);
    expect(semNovo.previa.avisos.some((a) => a.includes('não tem o serviço Pronto'))).toBe(true);
    // os dois na escala: lança só no novo, uma vez por militar e dia
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${esc}/servicos`, { servicoIds: [servico.gbPronto, servico.proprioDaNona] })).status).toBe(200);
    const dois = await doServico();
    expect(new Set(dois.map((n) => n.servicoId))).toEqual(new Set([servico.proprioDaNona]));
    expect(new Set(dois.map((n) => `${n.data}|${n.militarId}|${n.turnoId}`)).size).toBe(dois.length);
    // voltando ao de cima, volta o de cima
    expect((await api.pedir('admin', 'PUT', `/api/unidades/${s9}/servicos-dos-papeis`, { papel: 'rodizio', servicoId: null })).status).toBe(200);
    expect(new Set((await doServico()).map((n) => n.servicoId))).toEqual(new Set([servico.gbPronto]));
  });
});
