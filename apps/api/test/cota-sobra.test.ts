import { diasDoMes } from 'dominio';
import type { Cota } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cotaDoServico } from '../src/cadastros/cota-do-servico.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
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

  it('Review Focus 2: não encadeia — dezembro com 46 disponíveis e 44 escaladas não passa 2 para janeiro, porque a sobra de janeiro é a da cota recebida em dezembro (40 − 44 < 0)', async () => {
    await cota(NOV, 40);
    await alocar(NOV, 34);
    await cota(DEZ, 40);
    expect((await doJes(DEZ)).disponivel).toBe(46);
    await alocar(DEZ, 44);
    await cota(JAN, 40);
    expect(await doJes(JAN)).toMatchObject({ quantidade: 40, sobra: null, disponivel: 40 });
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

describe('as metas dos dias continuam medidas pela quantidade recebida (decisão I)', () => {
  it('com 40 recebidas e 6 de sobra, a soma das metas de dezembro continua limitada a 40, e não a 46', async () => {
    await cota(NOV, 40);
    await alocar(NOV, 34);
    const dezembro = await cota(DEZ, 40);
    const dias = (soma: number) => [{ data: `${DEZ}-10`, minimo: soma - 1, maximo: null }, { data: `${DEZ}-11`, minimo: 1, maximo: null }];
    const acima = await api.pedir('escalante', 'PUT', `/api/cotas/${dezembro.id}/dias`, { dias: dias(41) });
    expect(acima.status).toBe(400);
    expect(((await acima.json()) as { erro: string }).erro).toBe('A soma das metas dos dias passa da cota do mês.');
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${dezembro.id}/dias`, { dias: dias(40) })).status).toBe(200);
    // e baixar a quantidade abaixo da soma das metas continua recusado
    expect((await api.pedir('escalante', 'PATCH', `/api/cotas/${dezembro.id}`, { quantidade: 39 })).status).toBe(400);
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
      expect(await cotaDoServico(api.banco, api.ids.secao, jes, DEZ)).toEqual({ id: null, quantidade: 6, dias: [] });
      expect(await cotaDoServico(api.banco, api.ids.secao, y, DEZ)).toEqual({ id: null, quantidade: 6, dias: [] });
      void t;
    } finally {
      await desfazer(y);
    }
  });
});

