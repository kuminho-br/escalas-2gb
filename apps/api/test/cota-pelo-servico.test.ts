import type { Cota } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cotaDoServico, escaladosDosServicos, recusaDaCota } from '../src/cadastros/cota-do-servico.ts';
import { cotasDoMes } from '../src/cadastros/cotas.ts';
import { cotasLancadasAntes } from '../src/oficiais/leitura.ts';

/** A conta da cota de um serviço lançado antes (a conta que a escala dos oficiais mostra), pela chave da cota. */
const contaDoLancadoAntes = async (banco: Parameters<typeof cotasLancadasAntes>[0], unidade: string, servicoId: string, mes: string) =>
  (await cotasLancadasAntes(banco, unidade, { saldo: null, lancadosAntes: [{ id: servicoId, nome: 'JES', cor: '#6E56A8' }] }, mes))[0]!;
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.307.2: a cota pelo id do serviço (antes, 6.211, o serviço fixo era reconhecido pelo nome na cadeia da unidade). O cenário do piloto, fictício, depois das fusões da 6.301: a escala Ordinário é da raiz
// (CBMPE) e usa o JES da raiz, que é o único JES da cadeia da seção do piloto ("9ª SB"); a cota é lançada nele. A 1ª SB tem o JES próprio, com a cota nele, e não conta com o da raiz. O JES da DInter/1,
// de mesmo nome, só existe para provar que o nome não junta serviços. Hoje é 05/12/2026, então janeiro ainda não começou.
fixarHoje('2026-12-05');
const DEZ = '2026-12';
const JAN = '2027-01';
let api: ApiDeTeste;
let dinter: string;
let piloto: string;
let escala: string;
const escalaDe = {} as Record<'dinter' | 'sb1', string>;
const jes = {} as Record<'raiz' | 'dinter' | 'sb1', string>;
const turno = {} as Record<'raiz' | 'dinter' | 'sb1', string>;
const militar: Record<string, string> = {};
const daUnidade = (u: string) => `/api/unidades/${u}`;

async function criarMilitar(nome: string, unidadeId: string, matricula: string) {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidadeId, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const servicoDe = async (unidade: string) => {
  // 6.306: o JES repetido nas unidades da mesma linha (o modelo antigo) não se cria mais pela rota: é semeado direto, como numa base antiga
  const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome: 'JES', tipo: 'pjes', cor: '#6E56A8' });
  const t = await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' });
  return [id, t] as const;
};
const cota = (unidade: string, mes: string, servicoId: string, quantidade: number, extra: Record<string, unknown> = {}) =>
  api.pedir('admin', 'POST', `${daUnidade(unidade)}/cotas`, { mes, servicoId, quantidade, prioridade: 1, ...extra });
const lista = async (unidade: string, mes: string): Promise<Cota[]> => (await api.pedir('admin', 'GET', `${daUnidade(unidade)}/cotas?mes=${mes}`)).json();
/** Escala pela escala da raiz, na unidade do piloto (o que o escalante da seção faz na tela). */
const escalar = (quem: string, dia: number, unidade = piloto) =>
  api.pedir('admin', 'POST', `/api/escalas/${escala}/alocacoes?unidade=${unidade}`, { militarId: militar[quem], data: `${JAN}-${String(dia).padStart(2, '0')}`, turnoId: turno.raiz, guarnicaoId: null, funcaoId: null });
/** Alocações gravadas direto: o serviço, a unidade do mês e o dia. */
async function alocar(quem: string, servico: 'raiz' | 'dinter' | 'sb1', unidade: string, data: string) {
  await inserir(api.banco, 'alocacao', { militar_id: militar[quem], escala_id: servico === 'raiz' ? escala : escalaDe[servico], unidade_id: unidade, servico_id: jes[servico], turno_id: turno[servico], data, origem: 'manual' });
}

beforeAll(async () => {
  api = await montarApi();
  dinter = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DInter/1'")).rows[0]!.id;
  piloto = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção fictícia (a 2ª SB do piloto)', mae_id: api.ids.gb, desde: '2026-01-01' });
  [jes.raiz, turno.raiz] = await servicoDe(api.ids.raiz);
  [jes.dinter, turno.dinter] = await servicoDe(dinter);
  [jes.sb1, turno.sb1] = await servicoDe(api.ids.secao);
  escala = ((await (await api.pedir('admin', 'POST', `${daUnidade(api.ids.raiz)}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [jes.raiz] })).status).toBe(200);
  // as escalas dos outros dois JES, só para gravar alocações nelas (a escala exige que o serviço seja dela)
  for (const [chave, unidade] of [['dinter', dinter], ['sb1', api.ids.secao]] as const) {
    escalaDe[chave] = ((await (await api.pedir('admin', 'POST', `${daUnidade(unidade)}/escalas`, { nome: `Escala do ${chave}` })).json()) as { id: string }).id;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaDe[chave]}/servicos`, { servicoIds: [jes[chave]] })).status).toBe(200);
  }
  for (const [i, nome] of ['P1', 'P2', 'P3', 'P4', 'P5'].entries()) await criarMilitar(nome, piloto, `10${String(8400 + i)}-${i}`);
  for (const [i, nome] of ['S1', 'S2'].entries()) await criarMilitar(nome, api.ids.secao, `10${String(8410 + i)}-${i}`);
});
beforeEach(async () => {
  await api.banco.query('delete from alocacao');
  await api.banco.query('delete from cota');
});
afterAll(async () => {
  await api.fechar();
});

describe('o caso do piloto: a cota lançada no JES da raiz é a do JES que a escala usa', () => {
  it('há cota, e o que cabe é o que a cota diz', async () => {
    expect((await cota(piloto, JAN, jes.raiz, 2)).status).toBe(201);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 2 });
    expect(await recusaDaCota(api.banco, { unidadeId: piloto, servicoId: jes.raiz, nomeDoServico: 'JES', data: `${JAN}-10` })).toBeNull();
  });

  it('escalar pelo JES da escala conta na cota; a terceira é recusada porque a cota acabou', async () => {
    await cota(piloto, JAN, jes.raiz, 2);
    expect((await escalar('P1', 10)).status).toBe(201);
    expect((await escalar('P2', 11)).status).toBe(201);
    const terceira = await escalar('P3', 12);
    expect(terceira.status).toBe(409);
    expect((await terceira.json()).erro).toBe('A cota de JES em janeiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas.');
  });

  it('sem cota nenhuma, a recusa de sempre', async () => {
    expect((await escalar('P1', 10)).status).toBe(409);
    expect(await recusaDaCota(api.banco, { unidadeId: piloto, servicoId: jes.raiz, nomeDoServico: 'JES', data: `${JAN}-10` })).toBe('Não há cota de JES em janeiro de 2027. Cadastre na tela Cotas.');
  });

  it('a tela Cotas conta o que foi escalado no JES ("distribuídas") e o "restam" desconta', async () => {
    await cota(piloto, JAN, jes.raiz, 3);
    await escalar('P1', 10);
    await escalar('P2', 11);
    const [doJes] = await lista(piloto, JAN);
    expect(doJes).toMatchObject({ servicoId: jes.raiz, quantidade: 3, distribuidas: 2, disponivel: 3 });
    await alocar('P3', 'raiz', piloto, `${JAN}-13`);
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 3 });
    expect((await escaladosDosServicos(api.banco, piloto, [jes.raiz], JAN)).get(jes.raiz)?.total).toBe(3);
  });

  it('cadastrar uma segunda cota do mesmo JES no mesmo mês é recusado', async () => {
    await cota(piloto, JAN, jes.raiz, 2);
    const outra = await cota(piloto, JAN, jes.raiz, 5);
    expect(outra.status).toBe(409);
    expect((await outra.json()).erro).toBe('Já existe uma cota de JES em janeiro de 2027.');
  });

  it('a lista do mês traz uma linha só de JES (a cota lançada)', async () => {
    await cota(piloto, JAN, jes.raiz, 2);
    expect((await cotasDoMes(api.banco, piloto, JAN)).map((c) => [c.servicoId, c.quantidade])).toEqual([[jes.raiz, 2]]);
  });
});

describe('o nome não junta serviços (6.307.2)', () => {
  it('dois JES de mesmo nome na cadeia (o da raiz e o da DInter/1) são serviços diferentes: a cota num não vale para o outro, e cada um conta as próprias alocações', async () => {
    expect((await cota(piloto, JAN, jes.dinter, 2)).status).toBe(201);
    // o JES da escala (o da raiz) não tem cota: a recusa é a de sem cota, mesmo com a cota no de mesmo nome
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toBeNull();
    expect((await escalar('P1', 10)).status).toBe(409);
    // e a cota do outro JES pode ser lançada ao lado: são duas cotas, sem a recusa de "já existe"
    expect((await cota(piloto, JAN, jes.raiz, 3)).status).toBe(201);
    await alocar('P2', 'raiz', piloto, `${JAN}-11`);
    await alocar('P3', 'dinter', piloto, `${JAN}-12`);
    await alocar('P4', 'dinter', piloto, `${JAN}-13`);
    const linhas = await lista(piloto, JAN);
    expect(linhas.find((c) => c.servicoId === jes.raiz)).toMatchObject({ quantidade: 3, distribuidas: 1 });
    expect(linhas.find((c) => c.servicoId === jes.dinter)).toMatchObject({ quantidade: 2, distribuidas: 2 });
    expect(linhas.every((c) => !c.equivalentes?.length)).toBe(true);
  });
});

describe('a 1ª SB e a cota de uma unidade nunca valem para outra (Review Focus 2 e 3)', () => {
  it('a 1ª SB, com o JES próprio e a cota nele, segue com os mesmos números de antes', async () => {
    await cota(api.ids.secao, JAN, jes.sb1, 3);
    await alocar('S1', 'sb1', api.ids.secao, `${JAN}-10`);
    await alocar('S2', 'sb1', api.ids.secao, `${JAN}-11`);
    expect(await cotaDoServico(api.banco, api.ids.secao, jes.sb1, JAN)).toMatchObject({ quantidade: 3 });
    expect((await lista(api.ids.secao, JAN))[0]).toMatchObject({ servicoId: jes.sb1, quantidade: 3, distribuidas: 2, disponivel: 3 });
    expect((await escaladosDosServicos(api.banco, api.ids.secao, [jes.sb1], JAN)).get(jes.sb1)?.total).toBe(2);
  });

  it('o que o piloto escala no JES da raiz não conta para a 1ª SB, e o que a 1ª SB escala não conta para o piloto', async () => {
    await cota(api.ids.secao, JAN, jes.sb1, 3);
    await cota(piloto, JAN, jes.raiz, 3);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('P2', 'raiz', piloto, `${JAN}-11`);
    await alocar('S1', 'sb1', api.ids.secao, `${JAN}-10`);
    expect((await lista(api.ids.secao, JAN))[0]).toMatchObject({ distribuidas: 1 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 2 });
    expect(await cotaDoServico(api.banco, piloto, jes.sb1, JAN)).toBeNull();
  });

  it('a 1ª SB não enxerga a cota do piloto no JES da raiz: cada unidade conta as suas', async () => {
    await cota(piloto, JAN, jes.raiz, 4);
    expect(await cotaDoServico(api.banco, api.ids.secao, jes.sb1, JAN)).toBeNull();
    expect(await lista(api.ids.secao, JAN)).toEqual([]);
  });
});

describe('a sobra (6.178, 6.200) pelo id', () => {
  it('a sobra de dezembro passa a janeiro; o "usada pelo seguinte" conta as escaladas no JES', async () => {
    await cota(piloto, DEZ, jes.raiz, 3);
    // uma escalada em dezembro: sobram 2
    await alocar('P1', 'raiz', piloto, '2026-12-10');
    await cota(piloto, JAN, jes.raiz, 2);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 4 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ quantidade: 2, sobra: { quantidade: 2, mes: DEZ }, disponivel: 4 });
    // três em janeiro: a cota (2) e mais uma da sobra; dezembro passa a ter uma usada pelo seguinte
    await alocar('P2', 'raiz', piloto, `${JAN}-10`);
    await alocar('P3', 'raiz', piloto, `${JAN}-11`);
    await alocar('P4', 'raiz', piloto, `${JAN}-12`);
    expect((await lista(piloto, DEZ))[0]).toMatchObject({ distribuidas: 1, usadaPeloSeguinte: 1 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 3, disponivel: 4 });
  });

  it('janeiro sem cota e com sobra de dezembro: a linha só da sobra é do JES da escala', async () => {
    await cota(piloto, DEZ, jes.raiz, 3);
    const linha = (await lista(piloto, JAN)).find((c) => c.id === null)!;
    expect(linha).toMatchObject({ servicoId: jes.raiz, quantidade: 0, disponivel: 3 });
  });
});

describe('a planilha das cotas (a de pagamento) traz o serviço da cota', () => {
  const exportar = async (servicoId: string) => {
    const r = await api.pedir('admin', 'POST', `${daUnidade(piloto)}/cotas/exportar`, { mes: JAN, forma: 'servico', servicoIds: [servicoId], colunas: ['NOME COMPLETO', 'SERVIÇO'] });
    expect(r.status, await r.clone().text()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    return wb.getWorksheet('COTAS')!.rowCount - 1;
  };

  it('uma linha por escalado no JES da cota', async () => {
    await cota(piloto, JAN, jes.raiz, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('P2', 'raiz', piloto, `${JAN}-11`);
    await alocar('P3', 'raiz', piloto, `${JAN}-12`);
    expect(await exportar(jes.raiz)).toBe(3);
  });

  it('o que outra unidade escalou no mesmo JES não entra na planilha do piloto', async () => {
    await cota(piloto, JAN, jes.raiz, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('S1', 'raiz', api.ids.secao, `${JAN}-10`);
    expect(await exportar(jes.raiz)).toBe(1);
  });
});

describe('o JES dos oficiais conta só o que é da unidade', () => {
  it('o que outra unidade escalou no JES da raiz não desconta do "restam" do piloto; o que o piloto escalou, sim', async () => {
    await cota(piloto, JAN, jes.raiz, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('S1', 'raiz', api.ids.secao, `${JAN}-10`);
    expect(await contaDoLancadoAntes(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ cota: 5, usados: 1 });
  });
});

describe('cotaDoFixoRenomeado: o JES do CBMPE renomeado continua com a cota (o id vale, não o nome)', () => {
  beforeAll(async () => {
    await api.banco.query("update servico set nome = 'JES Geral' where id = $1", [jes.raiz]);
  });

  it('a cota, o "restam" e a recusa de cota acabada são os de antes, com o nome novo', async () => {
    expect((await cota(piloto, JAN, jes.raiz, 2)).status).toBe(201);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 2 });
    expect((await escalar('P1', 10)).status).toBe(201);
    expect((await escalar('P2', 11)).status).toBe(201);
    const terceira = await escalar('P3', 12);
    expect(terceira.status).toBe(409);
    expect((await terceira.json()).erro).toBe('A cota de JES Geral em janeiro de 2027 acabou. Para escalar mais, aumente a cota na tela Cotas.');
    expect((await lista(piloto, JAN))[0]).toMatchObject({ servico: 'JES Geral', distribuidas: 2, disponivel: 2 });
    expect(await contaDoLancadoAntes(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ cota: 2, usados: 2 });
  });
});
