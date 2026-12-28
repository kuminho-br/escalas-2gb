import { diasDoMes } from 'dominio';
import type { Cota } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cotaDoServico, sobrasDoMesAnterior } from '../src/cadastros/cota-do-servico.ts';
import { mapaDoLote } from '../src/escala/lote.ts';
import { cotasLancadasAntes } from '../src/oficiais/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.178: a sobra da cota passa para o mês seguinte. Cenário fictício: uma seção com o serviço JES (PJES) e o Bioma (diária), numa escala só. Novembro e dezembro de 2026 e janeiro de 2027;
// hoje é 05/12/2026, então janeiro ainda não começou e escalar nele passa pela cota. As alocações dos meses anteriores são gravadas direto no banco; as de janeiro, pela API.
fixarHoje('2026-12-05');
const NOV = '2026-11';
const DEZ = '2026-12';
const JAN = '2027-01';
let api: ApiDeTeste;
let escalaId: string;
let jes: string;
let turnoJes: string;
let bioma: string;
let turnoBioma: string;
const militar: Record<string, string> = {};
let seq = 0;
const secao = () => `/api/unidades/${api.ids.secao}`;

async function criarMilitar(nome: string): Promise<string> {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(8300 + seq).padStart(4, "0")}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return militar[nome];
}
/** `n` alocações do serviço no mês, gravadas direto: cada militar ocupa no máximo um serviço por dia, e dois militares dão até 56 alocações. */
async function alocar(mes: string, n: number, servicoId = jes, turnoId = turnoJes) {
  const dias = diasDoMes(mes);
  for (let k = 0; k < n; k++) {
    const quem = militar[k < dias.length ? 'D1' : 'D2']!;
    await inserir(api.banco, 'alocacao', { militar_id: quem, escala_id: escalaId, servico_id: servicoId, turno_id: turnoId, data: dias[k % dias.length], origem: 'manual' });
  }
}
async function cota(mes: string, quantidade: number, extra: Record<string, unknown> = {}, servicoId = jes): Promise<Cota> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId, quantidade, prioridade: 1, ...extra });
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  return r.json();
}
const lista = async (mes: string): Promise<Cota[]> => (await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${mes}`)).json();
const doJes = async (mes: string) => (await lista(mes)).find((c) => c.servicoId === jes)!;
const escalarJan = (quem: string, dia: number, turno = turnoJes) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${JAN}-${String(dia).padStart(2, '0')}`, turnoId: turno, guarnicaoId: null, funcaoId: null });

beforeAll(async () => {
  api = await montarApi();
  for (const [nome, tipo] of [['JES', 'pjes'], ['Bioma', 'diaria']] as const) {
    const id = ((await (await api.pedir('admin', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
    const turno = (await (await api.pedir('admin', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id as string;
    if (nome === 'JES') [jes, turnoJes] = [id, turno];
    else [bioma, turnoBioma] = [id, turno];
  }
  escalaId = ((await (await api.pedir('admin', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [jes, bioma] })).status).toBe(200);
  for (const nome of ['D1', 'D2', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']) await criarMilitar(nome);
});
beforeEach(async () => {
  // cada teste parte de um banco sem cotas nem alocações
  await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from cota');
});
afterAll(async () => {
  await api.fechar();
});

describe('a sobra passa para o mês seguinte', () => {
  it('novembro com 40 recebidas e 34 escaladas deixa 6 para dezembro: a cota de dezembro (40) vem com a sobra e 46 disponíveis, e a de novembro, sem sobra', async () => {
    await cota(NOV, 40);
    await alocar(NOV, 34);
    await cota(DEZ, 40);
    expect(await doJes(DEZ)).toMatchObject({ quantidade: 40, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 46, distribuidas: 0, acumula: true });
    expect(await doJes(NOV)).toMatchObject({ quantidade: 40, sobra: null, disponivel: 40, distribuidas: 34, acumula: true });
  });

  it('Review Focus 1: a cota estourada em novembro (44 escaladas de 40) não desconta de dezembro: a sobra é nula, e não −4', async () => {
    await cota(NOV, 40);
    await alocar(NOV, 44);
    await cota(DEZ, 40);
    expect(await doJes(DEZ)).toMatchObject({ quantidade: 40, sobra: null, disponivel: 40 });
  });

  it('Review Focus 2: não encadeia — a sobra recebida não passa adiante; dezembro gasta primeiro as 6 de novembro, e só a própria que resta vai a janeiro (6.200)', async () => {
    await cota(NOV, 40);
    await alocar(NOV, 34);
    await cota(DEZ, 40);
    expect((await doJes(DEZ)).disponivel).toBe(46);
    await cota(JAN, 40);
    // sem gastar nada em dezembro, passam as 40 da própria, e não 46
    expect(await doJes(JAN)).toMatchObject({ sobra: { quantidade: 40, mes: '2026-12' }, disponivel: 80 });
    await alocar(DEZ, 44); // 6 de novembro e 38 da própria: passam 2
    expect(await doJes(JAN)).toMatchObject({ quantidade: 40, sobra: { quantidade: 2, mes: '2026-12' }, disponivel: 42 });
  });

  it('Review Focus 3: a virada do ano — a sobra de dezembro de 2026 entra em janeiro de 2027', async () => {
    await cota(DEZ, 40);
    await alocar(DEZ, 37);
    await cota(JAN, 40);
    expect(await doJes(JAN)).toMatchObject({ quantidade: 40, sobra: { quantidade: 3, mes: '2026-12' }, disponivel: 43 });
  });

  it('Review Focus 5: a cota de novembro com a opção desligada não passa sobra, mesmo com cota sobrando', async () => {
    await cota(NOV, 40, { acumula: false });
    await alocar(NOV, 10);
    await cota(DEZ, 40);
    expect(await doJes(NOV)).toMatchObject({ acumula: false });
    expect(await doJes(DEZ)).toMatchObject({ sobra: null, disponivel: 40 });
  });

  it('a cota do serviço desativado não passa sobra: o serviço desativado não ganha linha em dezembro (o JES é fixo e não se desativa: aqui, o Bioma)', async () => {
    await cota(NOV, 40, {}, bioma);
    await alocar(NOV, 34, bioma, turnoBioma);
    expect((await lista(DEZ)).map((c) => c.servicoId)).toEqual([bioma]);
    await api.banco.query('update servico set ativo = false where id = $1', [bioma]);
    try {
      expect(await lista(DEZ)).toEqual([]);
    } finally {
      await api.banco.query('update servico set ativo = true where id = $1', [bioma]);
    }
  });
});

describe('o mês sem cota com sobra (Review Focus 4)', () => {
  it('janeiro sem cota de JES e com sobra de 6 de dezembro tem a linha só da sobra, sem id e com quantidade 0', async () => {
    await cota(DEZ, 40);
    await alocar(DEZ, 34);
    const linha = await doJes(JAN);
    expect(linha).toMatchObject({ id: null, mes: JAN, servicoId: jes, servico: 'JES', quantidade: 0, prioridade: 1, sobra: { quantidade: 6, mes: '2026-12' }, disponivel: 6, acumula: false, distribuidas: 0, dias: [] });
    expect((await lista(JAN)).filter((c) => c.servicoId === jes)).toHaveLength(1);
  });

  it('escalar o JES em janeiro passa 6 vezes (a sobra) e a 7ª recusa com a frase da cota acabada; sem cota e sem sobra, o Bioma continua recusando com "Não há cota"', async () => {
    await cota(DEZ, 7);
    await alocar(DEZ, 1);
    for (let k = 1; k <= 6; k++) expect((await escalarJan(`A${k}`, 3 + k)).status, `escalada ${k}`).toBe(201);
    const sétima = await escalarJan('A7', 10);
    expect(sétima.status).toBe(409);
    expect(((await sétima.json()) as { erro: string }).erro).toBe('A cota de JES em janeiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas.');
    expect(await doJes(JAN)).toMatchObject({ id: null, distribuidas: 6, disponivel: 6 });
    const bioma1 = await escalarJan('A8', 4, turnoBioma);
    expect(bioma1.status).toBe(409);
    expect(((await bioma1.json()) as { erro: string }).erro).toBe('Não há cota de Bioma em janeiro de 2027. Cadastre na tela Cotas.');
  });

  it('com cota no mês, a trava usa o total: 4 recebidas e 1 de sobra deixam escalar 5, e a 6ª recusa', async () => {
    await cota(DEZ, 4);
    await alocar(DEZ, 3);
    await cota(JAN, 4);
    expect((await doJes(JAN)).disponivel).toBe(5);
    for (let k = 1; k <= 5; k++) expect((await escalarJan(`A${k}`, 3 + k)).status, `escalada ${k}`).toBe(201);
    const sexta = await escalarJan('A6', 10);
    expect(sexta.status).toBe(409);
    expect(((await sexta.json()) as { erro: string }).erro).toBe('A cota de JES em janeiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas.');
  });
});

describe('o cadastro da opção', () => {
  it('POST sem acumula grava ligada, e com acumula false grava desligada; a resposta traz a opção', async () => {
    const ligada = await cota(DEZ, 10);
    expect(ligada.acumula).toBe(true);
    const desligada = await cota(DEZ, 5, { acumula: false }, bioma);
    expect(desligada.acumula).toBe(false);
    const gravadas = (await api.banco.query<{ servico_id: string; acumula: boolean }>('select servico_id, acumula from cota order by quantidade desc')).rows;
    expect(gravadas.map((g) => g.acumula)).toEqual([true, false]);
  });

  it('PATCH { acumula: false } muda só a opção, e PATCH { acumula: true } a religa', async () => {
    const c = await cota(DEZ, 10, { prioridade: 3 });
    const r = await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { acumula: false });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ id: c.id, quantidade: 10, prioridade: 3, servicoId: jes, acumula: false });
    expect(((await (await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { acumula: true })).json()) as Cota).acumula).toBe(true);
  });

  it('"Copiar do mês anterior" leva a opção de cada cota (de dezembro de 2026 em diante, a escolha é do usuário)', async () => {
    await cota(DEZ, 10);
    await cota(DEZ, 5, { acumula: false }, bioma);
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: DEZ, para: JAN })).status).toBe(200);
    const de = (await lista(JAN)).filter((c) => c.id !== null).map((c) => [c.servicoId, c.acumula]).sort();
    expect(de).toEqual([[jes, true], [bioma, false]].sort());
  });

  it('copiar de um mês anterior a dezembro de 2026 não leva o "desligado" da migração (esses meses não foram escalados no sistema): a cota copiada nasce ligada, para a sobra do primeiro mês do sistema não se perder em silêncio', async () => {
    await cota(NOV, 10);
    // a migração deixa as cotas de novembro desligadas
    await api.banco.query('update cota set acumula = false');
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: NOV, para: DEZ })).status).toBe(200);
    expect((await doJes(DEZ)).acumula).toBe(true);
    expect((await doJes(NOV)).acumula).toBe(false);
  });
});

// 6.259 (item 208, opção B): as metas dos dias cabem na cota disponível, a recebida mais a sobra; a sobra pode virar meta de um dia (RN-143).
describe('as metas dos dias cabem na cota com a sobra (6.259)', () => {
  const MSG = 'A soma das reservas dos dias passa da cota do mês (com a sobra).';
  const dias = (soma: number) => [{ data: `${DEZ}-10`, minimo: soma - 1, maximo: null }, { data: `${DEZ}-11`, minimo: 1, maximo: null }];
  const gravar = (id: string, soma: number) => api.pedir('escalante', 'PUT', `/api/cotas/${id}/dias`, { dias: dias(soma) });
  const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
  /** Novembro com 40 e 34 escalados deixa 6 para dezembro, que recebe 40: 46 disponíveis. */
  async function comSobra() {
    await cota(NOV, 40);
    await alocar(NOV, 34);
    return cota(DEZ, 40);
  }

  it('com 40 recebidas e 6 de sobra, as metas vão até 46: o servidor aceita 46 e recusa 47', async () => {
    const dezembro = await comSobra();
    const acima = await gravar(dezembro.id!, 47);
    expect(acima.status).toBe(400);
    expect(await erro(acima)).toBe(MSG);
    expect((await gravar(dezembro.id!, 46)).status).toBe(200);
    expect((await doJes(DEZ)).dias.reduce((soma, x) => soma + x.minimo, 0)).toBe(46);
  });

  it('sem sobra, fica como antes: as metas vão até a quantidade recebida', async () => {
    const dezembro = await cota(DEZ, 10);
    const acima = await gravar(dezembro.id!, 11);
    expect(acima.status).toBe(400);
    expect(await erro(acima)).toBe(MSG);
    expect((await gravar(dezembro.id!, 10)).status).toBe(200);
  });

  it('baixar a quantidade: com metas de 44 e sobra de 6, baixar de 40 para 38 passa, e para 37 é recusado', async () => {
    const dezembro = await comSobra();
    expect((await gravar(dezembro.id!, 44)).status).toBe(200);
    const baixa = await api.pedir('escalante', 'PATCH', `/api/cotas/${dezembro.id}`, { quantidade: 37 });
    expect(baixa.status).toBe(400);
    expect(await erro(baixa)).toBe(MSG);
    expect((await api.pedir('escalante', 'PATCH', `/api/cotas/${dezembro.id}`, { quantidade: 38 })).status).toBe(200);
  });

  it('a importação da planilha mede as metas como a tela: 40 recebidas com sobra de 6 e metas de 46 passam; 39 é recusado na linha, com a sobra dita', async () => {
    const dezembro = await comSobra();
    expect((await gravar(dezembro.id!, 46)).status).toBe(200);
    const importar = async (quantidade: number) =>
      (await api.pedir('admin', 'POST', `${secao()}/importacao/cotas`, formulario(await planilha({ COTAS: [['MÊS', 'SB', 'OPERAÇÃO', 'SERVIÇO', 'QUANTIDADE', 'PRIORIDADE'], [DEZ, '', '', 'JES', quantidade, 1]] })))).json();
    expect((await importar(40)).problemas).toEqual([]);
    const recusada = await importar(33);
    expect(recusada.problemas).toHaveLength(1);
    expect(recusada.problemas[0].mensagem).toContain('fica abaixo da soma das reservas dos dias (46) com a sobra de 6');
  });

  it('a sobra que encolhe depois não apaga as metas: a soma segue lá, e gravar de novo exige caber', async () => {
    const dezembro = await comSobra();
    expect((await gravar(dezembro.id!, 46)).status).toBe(200);
    // novembro escala mais 4 (D2 nos dias 5 a 8; nos dias 1 a 4 ele já tem as outras): a sobra cai de 6 para 2
    const diasNov = diasDoMes(NOV);
    for (let k = 4; k < 8; k++) await inserir(api.banco, 'alocacao', { militar_id: militar['D2'], escala_id: escalaId, servico_id: jes, turno_id: turnoJes, data: diasNov[k], origem: 'manual' });
    const agora = await doJes(DEZ);
    expect(agora).toMatchObject({ sobra: { quantidade: 2, mes: '2026-11' }, disponivel: 42 });
    expect(agora.dias.reduce((soma, x) => soma + x.minimo, 0)).toBe(46);
    const outra = await gravar(dezembro.id!, 46);
    expect(outra.status).toBe(400);
    expect(await erro(outra)).toBe(MSG);
    expect((await gravar(dezembro.id!, 42)).status).toBe(200);
  });

  it('o motor reserva a sobra nas metas: com 10 recebidas, 3 de sobra e metas de 13, o dia sem meta é recusado como reservado e o dia da meta passa', async () => {
    await cota(NOV, 10);
    await alocar(NOV, 7);
    const dezembro = await cota(DEZ, 10);
    const gravada = await api.pedir('escalante', 'PUT', `/api/cotas/${dezembro.id}/dias`, { dias: [{ data: `${DEZ}-20`, minimo: 7, maximo: null }, { data: `${DEZ}-21`, minimo: 6, maximo: null }] });
    expect(gravada.status).toBe(200);
    const escalar = (quem: string, dia: number) =>
      api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${DEZ}-${String(dia).padStart(2, '0')}`, turnoId: turnoJes, guarnicaoId: null, funcaoId: null });
    const reservada = await escalar('A1', 22);
    expect(reservada.status).toBe(409);
    expect(await erro(reservada)).toBe('O que resta da cota de JES está guardado para as reservas dos dias. Para escalar mais, aumente a cota na tela Cotas.');
    expect((await escalar('A1', 20)).status).toBe(201);
  });
});

// Decisão G: o serviço casa pelo serviço em vigor de cada mês (6.98.6). A sobra de novembro conta as alocações de novembro pelo serviço que valia em novembro e entra em dezembro no serviço que vale em dezembro.
describe('o serviço adaptado (decisão G, revisão final)', () => {
  /** O JES adaptado na própria unidade a partir de `desde` (o serviço em vigor passa a ser ele). */
  async function adaptar(desde: string) {
    const y = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES adaptado', tipo: 'pjes', cor: '#6E56A8', adapta_id: jes, adaptacao_desde: desde });
    const t = await inserir(api.banco, 'turno', { servico_id: y, letra: 'A', inicio: '08:00', fim: '20:00' });
    return { y, t };
  }
  const desfazer = async (y: string) => {
    await api.banco.query('delete from alocacao where servico_id = $1', [y]);
    await api.banco.query('delete from turno where servico_id = $1', [y]);
    await api.banco.query('delete from servico where id = $1', [y]);
  };

  it('a adaptação que já valia em novembro: as alocações de novembro no adaptado contam na sobra, que entra em dezembro no adaptado', async () => {
    const { y, t } = await adaptar('2026-10-01');
    try {
      await cota(NOV, 40);
      await alocar(NOV, 34, y, t);
      const dezembro = (await lista(DEZ)).filter((c) => c.sobra);
      expect(dezembro).toHaveLength(1);
      expect(dezembro[0]).toMatchObject({ id: null, servicoId: y, quantidade: 0, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 6 });
    } finally {
      await desfazer(y);
    }
  });

  it('a adaptação que começa em dezembro: a sobra de novembro (no serviço de antes) entra em dezembro no adaptado, e a trava vê a sobra pelos dois serviços', async () => {
    const { y, t } = await adaptar('2026-12-01');
    try {
      await cota(NOV, 40);
      await alocar(NOV, 34);
      const dezembro = (await lista(DEZ)).filter((c) => c.sobra);
      expect(dezembro).toHaveLength(1);
      expect(dezembro[0]).toMatchObject({ id: null, servicoId: y, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 6 });
      // pedir a cota pelo serviço de antes ou pelo adaptado dá a mesma sobra
      expect(await cotaDoServico(api.banco, api.ids.secao, jes, DEZ)).toEqual({ id: null, quantidade: 6, dias: [], limiteDoSeguinte: null, usadaPeloSeguinte: 0 });
      expect(await cotaDoServico(api.banco, api.ids.secao, y, DEZ)).toEqual({ id: null, quantidade: 6, dias: [], limiteDoSeguinte: null, usadaPeloSeguinte: 0 });
      void t;
    } finally {
      await desfazer(y);
    }
  });
});

// 6.178.1, decisão 2: o mês cuja sobra o mês seguinte já usou não escala mais. O cenário fica em dezembro (M) e janeiro de 2027 (M+1): novembro já é passado em 05/12/2026 e escalar nele pede justificativa.
// Dezembro tem 10 recebidas, "Acumula" ligado e 7 escalados, e por isso passa 3 a janeiro. Janeiro tem 10 recebidas e 12 escalados, e por isso usou 2 da sobra: dezembro escala até 8 e no 9º recusa.
describe('o mês cuja sobra o seguinte já usou não escala mais (6.178.1)', () => {
  const escalarDez = (quem: string, dia: number, turno = turnoJes) =>
    api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${DEZ}-${String(dia).padStart(2, '0')}`, turnoId: turno, guarnicaoId: null, funcaoId: null });
  const FRASE_ESCALAR = 'O que sobrou de JES em dezembro de 2026 já foi escalado em janeiro de 2027. Para escalar mais, aumente a cota de dezembro de 2026 na tela Cotas.';
  const FRASE_DESFAZER = 'Não dá para desfazer: o que sobrou de JES em dezembro de 2026 já foi escalado em janeiro de 2027. Aumente a cota de dezembro de 2026 na tela Cotas.';
  const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
  /** Dezembro com 10 e 7 escalados (a sobra é 3) e janeiro com 10 e `emJaneiro` escalados. */
  async function cenario(emJaneiro = 12) {
    await cota(DEZ, 10);
    await alocar(DEZ, 7);
    await cota(JAN, 10);
    await alocar(JAN, emJaneiro);
  }
  const alocacaoDe = async (nome: string, mes: string, dia: number) =>
    (await api.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date', [militar[nome], `${mes}-${String(dia).padStart(2, '0')}`])).rows[0]!.id;

  it('dezembro escala até deixar a janeiro o que ele usou: o 8º passa e deixa a sobra em 2, e o 9º é recusado com a frase de escalar', async () => {
    await cenario();
    expect((await doJes(JAN))).toMatchObject({ distribuidas: 12, sobra: { quantidade: 3, mes: '2026-12' }, disponivel: 13 });
    expect((await cotaDoServico(api.banco, api.ids.secao, jes, DEZ))!.limiteDoSeguinte).toBe(8);
    expect((await escalarDez('A1', 20)).status).toBe(201);
    expect((await doJes(JAN)).sobra).toEqual({ quantidade: 2, mes: '2026-12' });
    const nono = await escalarDez('A2', 21);
    expect(nono.status).toBe(409);
    expect(await erro(nono)).toBe(FRASE_ESCALAR);
    // os contadores não mudam (decisão E): dezembro ainda mostra o disponível dele, 10, com 8 escalados
    expect(await doJes(DEZ)).toMatchObject({ distribuidas: 8, disponivel: 10 });
  });

  it('remover em janeiro libera dezembro: com 2 serviços a menos em janeiro, o 9º de dezembro passa', async () => {
    await cenario();
    expect((await escalarDez('A1', 20)).status).toBe(201);
    expect((await escalarDez('A2', 21)).status).toBe(409);
    await api.banco.query(`delete from alocacao where id in (select id from alocacao where escala_id = $1 and data >= $2::date order by data desc limit 2)`, [escalaId, `${JAN}-01`]);
    expect((await doJes(JAN)).distribuidas).toBe(10);
    expect((await escalarDez('A2', 21)).status).toBe(201);
  });

  it('sem uso da sobra em janeiro, dezembro escala até o disponível dele: 10, e a 11ª recusa pela cota acabada, e não pela sobra', async () => {
    await cenario(10);
    for (const [k, nome] of ['A1', 'A2', 'A3'].entries()) expect((await escalarDez(nome, 20 + k)).status, nome).toBe(201);
    const onze = await escalarDez('A4', 24);
    expect(onze.status).toBe(409);
    expect(await erro(onze)).toBe('A cota de JES em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.');
  });

  it('janeiro que ainda não usou a sobra (7 escalados de 10) não trava dezembro, com a sobra de novembro inclusive: dezembro vai até os 16 disponíveis', async () => {
    await cota(NOV, 10);
    await alocar(NOV, 4); // novembro deixa 6 para dezembro
    await cota(DEZ, 10);
    await alocar(DEZ, 7); // dezembro: 16 disponíveis e 7 escalados, deixa 3
    await cota(JAN, 10);
    await alocar(JAN, 7);
    // o limite é calculado só quando janeiro usou a sobra: aqui ele ficou abaixo da cota dele, e usou zero (nunca negativo)
    expect((await cotaDoServico(api.banco, api.ids.secao, jes, DEZ))!.limiteDoSeguinte).toBeNull();
    for (const [k, nome] of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'].entries()) expect((await escalarDez(nome, 20 + k)).status, nome).toBe(201);
    expect((await doJes(DEZ)).distribuidas).toBe(15);
  });

  it('o motivo do motor vale primeiro: com o dia no máximo, a recusa é a do máximo do dia, e não a da sobra usada', async () => {
    await cota(DEZ, 10);
    await alocar(DEZ, 8); // D1 nos dias 1 a 8; dezembro deixa 2
    await cota(JAN, 10);
    await alocar(JAN, 12); // janeiro usou os 2: dezembro está no limite
    const dezembro = await doJes(DEZ);
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${dezembro.id}/dias`, { dias: [{ data: `${DEZ}-07`, minimo: 1, maximo: 1 }] })).status).toBe(200);
    const r = await escalarDez('A1', 7);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('JES já tem o máximo da cota em 07/12.');
    expect(await erro(await escalarDez('A1', 8))).toBe(FRASE_ESCALAR);
  });

  it('com "Acumula" desligado em dezembro, não há limite do seguinte: desligar a opção é aceito mesmo com janeiro passando do total, e o 9º passa', async () => {
    await cenario();
    expect((await escalarDez('A1', 20)).status).toBe(201);
    expect((await escalarDez('A2', 21)).status).toBe(409);
    const dezembro = await doJes(DEZ);
    const r = await api.pedir('escalante', 'PATCH', `/api/cotas/${dezembro.id}`, { acumula: false });
    expect(r.status).toBe(200);
    expect((await doJes(JAN)).sobra).toBeNull();
    expect((await escalarDez('A2', 21)).status).toBe(201);
  });

  it('baixar a quantidade e remover a cota de dezembro não são bloqueados', async () => {
    await cenario();
    const dezembro = await doJes(DEZ);
    expect((await api.pedir('escalante', 'PATCH', `/api/cotas/${dezembro.id}`, { quantidade: 8 })).status).toBe(200);
    expect((await api.pedir('escalante', 'DELETE', `/api/cotas/${dezembro.id}`)).status).toBe(204);
  });

  it('o lote para no limite: o mapa trava as células quando o limite chega, e de 3 serviços entra 1 e a recusa vem nos outros 2, com a frase', async () => {
    await cenario();
    const livre = async () => (await mapaDoLote(api.banco, escalaId, DEZ, turnoJes, api.ids.secao))!.celulas.find((c) => c.militarId === militar.A4 && c.data === `${DEZ}-25`)!.motivo;
    expect(await livre()).toBeNull();
    const resultados = [];
    for (const [k, nome] of ['A1', 'A2', 'A3'].entries()) resultados.push(await escalarDez(nome, 20 + k));
    expect(resultados.map((r) => r.status)).toEqual([201, 409, 409]);
    expect(await erro(resultados[1]!)).toBe(FRASE_ESCALAR);
    expect(await erro(resultados[2]!)).toBe(FRASE_ESCALAR);
    expect(await livre()).toBe(FRASE_ESCALAR);
  });

  it('desfazer a remoção recusa com a frase do desfazer: dezembro volta ao limite, janeiro usa a sobra liberada e o militar removido não cabe mais', async () => {
    await cenario();
    expect((await escalarDez('A1', 20)).status).toBe(201);
    const removida = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${await alocacaoDe('A1', DEZ, 20)}`);
    expect(removida.status).toBe(200);
    const { remocaoId } = (await removida.json()) as { remocaoId: string };
    // dezembro voltou a 7 escalados e a sobra a 3; janeiro, com mais um, usa os 3
    await inserir(api.banco, 'alocacao', { militar_id: militar.D2, escala_id: escalaId, servico_id: jes, turno_id: turnoJes, data: `${JAN}-01`, origem: 'manual' });
    const r = await api.pedir('escalante', 'POST', `/api/remocoes/${remocaoId}/desfazer`);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(FRASE_DESFAZER);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.A1, `${DEZ}-20`])).rows).toHaveLength(0);
  });
});

// 6.178.1, decisão F e G: a sobra soma as cotas do mês anterior que passam para o mesmo serviço, e a linha só da sobra mostra o serviço em vigor no mês.
describe('o serviço adaptado na sobra (6.178.1, decisões F e G)', () => {
  async function adaptarEmDezembro(cor = '#112233') {
    const y = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES adaptado', tipo: 'pjes', cor, adapta_id: jes, adaptacao_desde: '2026-12-01' });
    await inserir(api.banco, 'turno', { servico_id: y, letra: 'A', inicio: '08:00', fim: '20:00' });
    return y;
  }
  const desfazer = async (y: string) => {
    await api.banco.query('delete from alocacao where servico_id = $1', [y]);
    await api.banco.query('delete from cota where servico_id = $1', [y]);
    await api.banco.query('delete from turno where servico_id = $1', [y]);
    await api.banco.query('delete from servico where id = $1', [y]);
  };

  it('duas cotas de novembro que dão no mesmo serviço em dezembro somam as sobras: 5 do serviço de antes e 3 do adaptado dão quantidade 8', async () => {
    const y = await adaptarEmDezembro();
    try {
      await cota(NOV, 5, { prioridade: 1 });
      await cota(NOV, 3, { prioridade: 2 }, y); // em novembro são dois serviços, e a adaptação só vale a partir de dezembro
      expect((await sobrasDoMesAnterior(api.banco, api.ids.secao, DEZ)).get(y)).toMatchObject({ quantidade: 8, mes: '2026-11', servicoId: jes, prioridade: 1 });
      const linha = (await lista(DEZ)).find((c) => c.servicoId === y)!;
      expect(linha).toMatchObject({ id: null, quantidade: 0, sobra: { quantidade: 8, mes: '2026-11' }, disponivel: 8 });
      expect(await cotaDoServico(api.banco, api.ids.secao, y, DEZ)).toMatchObject({ id: null, quantidade: 8 });
    } finally {
      await desfazer(y);
    }
  });

  // revisão final da 6.178.1: o limite é só do serviço que tira da sobra. Dezembro tem o JES e a adaptação (que só vale em janeiro) com uma cota cada; a sobra que janeiro usou é a soma das duas (decisão F),
  // mas escalar o JES só mexe na do JES: se ela não acumula ou não tem sobra própria, o JES não é travado pela sobra da adaptação.
  describe('o par de cotas de dezembro que passa para o mesmo serviço em janeiro', () => {
    const escalarDez = (quem: string, dia: number) =>
      api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${DEZ}-${String(dia).padStart(2, '0')}`, turnoId: turnoJes, guarnicaoId: null, funcaoId: null });
    async function adaptarEmJaneiro() {
      const y = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES adaptado', tipo: 'pjes', cor: '#112233', adapta_id: jes, adaptacao_desde: '2027-01-01' });
      const t = await inserir(api.banco, 'turno', { servico_id: y, letra: 'A', inicio: '08:00', fim: '20:00' });
      return { y, t };
    }
    /** Janeiro usou os 3 de sobra da adaptação: 10 recebidas e 13 escalados no serviço adaptado. */
    async function janeiroUsouAsTres(y: string, t: string) {
      await cota(JAN, 10, {}, y);
      await alocar(JAN, 13, y, t);
    }

    it('o JES que não acumula não é travado pela sobra da adaptação: o limite é nulo e o 5º passa', async () => {
      const { y, t } = await adaptarEmJaneiro();
      try {
        await cota(DEZ, 10, { acumula: false });
        await alocar(DEZ, 4);
        await cota(DEZ, 3, { prioridade: 2 }, y); // a sobra de 3, que acumula e ninguém escalou em dezembro
        await janeiroUsouAsTres(y, t);
        expect((await cotaDoServico(api.banco, api.ids.secao, jes, DEZ))!.limiteDoSeguinte).toBeNull();
        expect((await escalarDez('A1', 20)).status).toBe(201);
      } finally {
        await api.banco.query('delete from alocacao where servico_id = $1', [y]);
        await api.banco.query('delete from cota where servico_id = $1', [y]);
        await api.banco.query('delete from turno where servico_id = $1', [y]);
        await api.banco.query('delete from servico where id = $1', [y]);
      }
    });

    it('o JES que acumula mas já escalou a cota toda não tem sobra própria: o limite é nulo', async () => {
      const { y, t } = await adaptarEmJaneiro();
      try {
        await cota(DEZ, 10);
        await alocar(DEZ, 10);
        await cota(DEZ, 3, { prioridade: 2 }, y);
        await janeiroUsouAsTres(y, t);
        expect((await cotaDoServico(api.banco, api.ids.secao, jes, DEZ))!.limiteDoSeguinte).toBeNull();
        // o serviço que tem a sobra continua protegido: a adaptação, com 3 de sobra e 3 usados, não passa de 0 escalados em dezembro
        expect((await cotaDoServico(api.banco, api.ids.secao, y, DEZ))!.limiteDoSeguinte).toBe(0);
      } finally {
        await api.banco.query('delete from alocacao where servico_id = $1', [y]);
        await api.banco.query('delete from cota where servico_id = $1', [y]);
        await api.banco.query('delete from turno where servico_id = $1', [y]);
        await api.banco.query('delete from servico where id = $1', [y]);
      }
    });
  });

  it('a linha só da sobra de um serviço adaptado mostra o nome e a cor do serviço em vigor, e não os da cota do mês anterior', async () => {
    const y = await adaptarEmDezembro('#112233');
    try {
      await cota(NOV, 40);
      const linha = (await lista(DEZ)).find((c) => c.servicoId === y)!;
      expect(linha).toMatchObject({ id: null, servico: 'JES adaptado', cor: '#112233', sobra: { quantidade: 40, mes: '2026-11' } });
    } finally {
      await desfazer(y);
    }
  });
});

// 6.200: o "restam" de um mês desconta a sobra que o mês seguinte já usou (decisão do usuário de 14/12, opção A)
describe('o restam do mês desconta a sobra que o seguinte já usou (6.200)', () => {
  const restamNoDia = async (servicoId = jes) => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/efetivo-do-dia/${DEZ}-21`);
    expect(r.status).toBe(200);
    const c = ((await r.json()) as { cotas: { servicoId: string; quantidade: number; usadas: number }[] }).cotas.find((x) => x.servicoId === servicoId)!;
    return [c.quantidade - c.usadas, c.quantidade];
  };
  const escalar = async (quem: string, mes: string, dia: number) => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${mes}-${String(dia).padStart(2, '0')}`, turnoId: turnoJes, guarnicaoId: null, funcaoId: null });
    return r.status;
  };

  it('janeiro sem cota própria usou 1: dezembro mostra restam 0 de 3, na leitura da cota, no Efetivo do dia, no lote e nos oficiais', async () => {
    await cota(DEZ, 3);
    await alocar(DEZ, 2);
    expect(await doJes(DEZ)).toMatchObject({ distribuidas: 2, disponivel: 3, usadaPeloSeguinte: 0 });
    expect(await restamNoDia()).toEqual([1, 3]);
    expect(await escalar('A1', JAN, 5)).toBe(201);
    // as distribuídas e o disponível são os do próprio mês; o que janeiro usou vem à parte
    expect(await doJes(DEZ)).toMatchObject({ distribuidas: 2, disponivel: 3, usadaPeloSeguinte: 1 });
    expect(await restamNoDia()).toEqual([0, 3]);
    expect((await mapaDoLote(api.banco, escalaId, DEZ, turnoJes, api.ids.secao))!.cota).toMatchObject({ quantidade: 3, usadas: 3 });
    expect((await cotasLancadasAntes(api.banco, api.ids.secao, { saldo: null, lancadosAntes: [{ id: jes, nome: 'JES', cor: '#6E56A8' }] }, DEZ))[0]).toMatchObject({ cota: 3, usados: 2, usadaPeloSeguinte: 1 });
    // e a trava concorda: dezembro não escala mais
    expect(await escalar('A2', DEZ, 22)).toBe(409);
  });

  it('janeiro com cota própria ainda não esgotada gasta a dele: dezembro continua restam 1 de 3', async () => {
    await cota(DEZ, 3);
    await alocar(DEZ, 2);
    await cota(JAN, 2);
    expect(await escalar('A1', JAN, 5)).toBe(201);
    expect(await doJes(DEZ)).toMatchObject({ usadaPeloSeguinte: 0 });
    expect(await restamNoDia()).toEqual([1, 3]);
  });

  it('com "Acumula" desligado, nada muda', async () => {
    await cota(DEZ, 3, { acumula: false });
    await alocar(DEZ, 2);
    await cota(JAN, 2);
    for (const [quem, dia] of [['A1', 5], ['A2', 6]] as const) expect(await escalar(quem, JAN, dia)).toBe(201);
    expect(await doJes(DEZ)).toMatchObject({ usadaPeloSeguinte: 0 });
    expect(await restamNoDia()).toEqual([1, 3]);
  });

  it('duas cotas de dezembro que passam para o mesmo serviço: o que janeiro usou só desconta quando a outra sobra não cobre (a conta da trava)', async () => {
    const y = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'JES adaptado', tipo: 'pjes', cor: '#112233', adapta_id: jes, adaptacao_desde: '2027-01-01' });
    const t = await inserir(api.banco, 'turno', { servico_id: y, letra: 'A', inicio: '08:00', fim: '20:00' });
    try {
      await cota(DEZ, 10);
      await alocar(DEZ, 4); // sobra 6
      await cota(DEZ, 3, { prioridade: 2 }, y); // sobra 3
      await alocar(JAN, 3, y, t); // usou 3 das 9: cada cota ainda tem onde escalar tudo o que é dela
      expect((await lista(DEZ)).map((c) => c.usadaPeloSeguinte)).toEqual([0, 0]);
      // passa a 7 usadas (o `alocar` recomeça do dia 1: sai o que ele tinha posto)
      await api.banco.query('delete from alocacao where servico_id = $1', [y]);
      await alocar(JAN, 7, y, t);
      // agora só restam 2 das 9 para janeiro: cada cota de dezembro mostra o que a trava ainda deixa nela
      const linhas = await lista(DEZ);
      expect(linhas.map((c) => [c.servicoId === jes, c.usadaPeloSeguinte])).toEqual([[true, 4], [false, 1]]);
      expect((await cotaDoServico(api.banco, api.ids.secao, jes, DEZ))!.limiteDoSeguinte).toBe(6);
    } finally {
      await api.banco.query('delete from alocacao where servico_id = $1', [y]);
      await api.banco.query('delete from cota where servico_id = $1', [y]);
      await api.banco.query('delete from turno where servico_id = $1', [y]);
      await api.banco.query('delete from servico where id = $1', [y]);
    }
  });

  it('a linha só da sobra não desconta nada; com sobra recebida, o mês gasta ela primeiro e o que o seguinte usa sai do que resta da própria', async () => {
    await cota(NOV, 10);
    await alocar(NOV, 4);
    expect(await doJes(DEZ)).toMatchObject({ id: null, usadaPeloSeguinte: 0 });
    await cota(DEZ, 10);
    await alocar(DEZ, 10); // as 6 de novembro e 4 da própria: sobram 6
    await alocar(JAN, 1);
    expect(await doJes(DEZ)).toMatchObject({ disponivel: 16, usadaPeloSeguinte: 1 });
    expect(await restamNoDia()).toEqual([5, 16]);
  });
});

// Decisão do usuário de 14/12 (opção c): o que se escala num mês conta primeiro contra a sobra recebida do anterior (que vence no fim do mês), e só depois contra a cota própria; passa adiante o que
// resta da própria.
describe('o mês gasta primeiro a sobra recebida (6.200, RN-143)', () => {
  const OUT = '2026-10';
  const escalarDez = async (quem: string, dia: number) =>
    (await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[quem], data: `${DEZ}-${String(dia).padStart(2, '0')}`, turnoId: turnoJes, guarnicaoId: null, funcaoId: null })).status;
  const restam = async () => {
    const d = await doJes(DEZ);
    return [d.disponivel - d.distribuidas - d.usadaPeloSeguinte, d.disponivel];
  };

  it('novembro deixa 6; dezembro tem 10 e 7 escalados; janeiro usou 2 da sobra: restam 7 de 16, entram 7 e o oitavo é recusado', async () => {
    await cota(NOV, 10);
    await alocar(NOV, 4);
    await cota(DEZ, 10);
    await alocar(DEZ, 7); // gastam as 6 de novembro e 1 da própria: sobram 9
    await cota(JAN, 10);
    await alocar(JAN, 12); // 2 além da cota de janeiro
    expect((await doJes(JAN)).sobra).toEqual({ quantidade: 9, mes: '2026-12' });
    expect(await restam()).toEqual([7, 16]);
    for (const [k, quem] of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'].entries()) expect(await escalarDez(quem, 20 + k), quem).toBe(201);
    expect(await escalarDez('A8', 28)).toBe(409);
    expect(await restam()).toEqual([0, 16]);
    expect((await doJes(JAN)).sobra).toEqual({ quantidade: 2, mes: '2026-12' });
  });

  it('sem sobra recebida, nada muda: a própria menos os escalados passa adiante', async () => {
    await cota(DEZ, 10);
    await alocar(DEZ, 7);
    await cota(JAN, 10);
    expect((await doJes(JAN)).sobra).toEqual({ quantidade: 3, mes: '2026-12' });
    expect(await restam()).toEqual([3, 10]);
  });

  it('com "Acumula" desligado em dezembro, nada passa a janeiro, gaste o que gastar', async () => {
    await cota(NOV, 10);
    await alocar(NOV, 4);
    await cota(DEZ, 10, { acumula: false });
    await alocar(DEZ, 7);
    await cota(JAN, 10);
    expect((await doJes(JAN)).sobra).toBeNull();
    expect(await restam()).toEqual([9, 16]);
  });

  it('três meses em cadeia: o que cada um recebeu é gasto antes da própria, e só a própria passa adiante', async () => {
    await cota(OUT, 10);
    await alocar(OUT, 4); // outubro deixa 6
    await cota(NOV, 10);
    await alocar(NOV, 7); // novembro gasta 6 de outubro e 1 da própria: deixa 9 (pela conta antiga, 3)
    await cota(DEZ, 10);
    await alocar(DEZ, 12); // gasta as 9 de novembro e 3 da própria: deixa 7
    await cota(JAN, 10);
    expect((await doJes(NOV)).sobra).toEqual({ quantidade: 6, mes: '2026-10' });
    expect(await doJes(DEZ)).toMatchObject({ sobra: { quantidade: 9, mes: '2026-11' }, disponivel: 19 });
    expect((await doJes(JAN)).sobra).toEqual({ quantidade: 7, mes: '2026-12' });
  });

  it('o serviço desativado não passa sobra, e por isso nada dele aparece como usado nem trava o mês (revisão final)', async () => {
    await cota(DEZ, 10, {}, bioma);
    await alocar(DEZ, 6, bioma, turnoBioma);
    await alocar(JAN, 2, bioma, turnoBioma);
    await api.banco.query('update servico set ativo = false where id = $1', [bioma]);
    try {
      expect((await lista(DEZ)).find((c) => c.servicoId === bioma)).toMatchObject({ distribuidas: 6, usadaPeloSeguinte: 0 });
      expect((await cotaDoServico(api.banco, api.ids.secao, bioma, DEZ))!.limiteDoSeguinte).toBeNull();
    } finally {
      await api.banco.query('update servico set ativo = true where id = $1', [bioma]);
    }
  });

  it('dezembro não quebra fevereiro através de janeiro: o que fevereiro já usou da sobra de janeiro também fica protegido', async () => {
    const FEV = '2027-02';
    await cota(DEZ, 10);
    await alocar(DEZ, 7); // deixa 3 a janeiro
    await cota(JAN, 10);
    await alocar(JAN, 2); // gasta 2 das 3: deixa as 10 a fevereiro
    await cota(FEV, 1);
    await alocar(FEV, 11); // usa as 10 de janeiro
    // se dezembro escalar os 3, janeiro passa a gastar os 2 da própria e deixa 8: fevereiro, que precisa de 10, quebraria
    expect(await restam()).toEqual([1, 10]);
    expect(await escalarDez('A1', 20)).toBe(201);
    expect(await escalarDez('A2', 21)).toBe(409);
  });
});
