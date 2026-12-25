import type { Cota } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cotaDoServico, escaladosDosServicos, recusaDaCota } from '../src/cadastros/cota-do-servico.ts';
import { cotasDoMes } from '../src/cadastros/cotas.ts';
import { jesDoMes } from '../src/oficiais/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.211: a cota reconhece o serviço fixo pelo nome. O cenário do piloto, fictício: a escala Ordinário é da raiz (CBMPE) e usa o JES da raiz; a seção do piloto ("2ª SB") não tem JES; a tela Cotas
// oferece o JES da DInter/1, e é nele que a cota é lançada. A 1ª SB tem o JES próprio, com a cota nele. Hoje é 05/12/2026, então janeiro ainda não começou.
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
  // 6.306: o JES repetido nas unidades da mesma linha (o modelo antigo, que a cota reconhece pelo nome) não se cria mais pela rota: é semeado direto, como numa base antiga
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

describe('o caso do piloto: a cota no JES da DInter/1 vale para o JES que a escala da raiz usa (Review Focus 1)', () => {
  it('a cota lançada no JES de cima é a do JES da escala: há cota, e o que cabe é o que a cota diz', async () => {
    expect((await cota(piloto, JAN, jes.dinter, 2)).status).toBe(201);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 2 });
    expect(await recusaDaCota(api.banco, { unidadeId: piloto, servicoId: jes.raiz, nomeDoServico: 'JES', data: `${JAN}-10` })).toBeNull();
  });

  it('escalar pelo JES da escala conta na cota; a terceira é recusada porque a cota acabou', async () => {
    await cota(piloto, JAN, jes.dinter, 2);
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

  it('a tela Cotas conta o que foi escalado no JES da escala ("distribuídas") e o "restam" desconta', async () => {
    await cota(piloto, JAN, jes.dinter, 3);
    await escalar('P1', 10);
    await escalar('P2', 11);
    const [doJes] = await lista(piloto, JAN);
    expect(doJes).toMatchObject({ servicoId: jes.dinter, quantidade: 3, distribuidas: 2, disponivel: 3 });
    // as alocações nos dois JES somam (a escala da raiz e, se houver, a que usa o JES de cima)
    await alocar('P3', 'dinter', piloto, `${JAN}-13`);
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 3 });
    expect((await escaladosDosServicos(api.banco, piloto, [jes.raiz], JAN)).get(jes.raiz)?.total).toBe(3);
  });

  it('cadastrar uma segunda cota de JES no mesmo mês é recusado, seja no JES de cima ou no da escala (Review Focus 4)', async () => {
    await cota(piloto, JAN, jes.dinter, 2);
    const outra = await cota(piloto, JAN, jes.raiz, 5);
    expect(outra.status).toBe(409);
    expect((await outra.json()).erro).toBe('Já existe uma cota de JES (DInter/1) em janeiro de 2027, que vale para o mesmo serviço que JES (CBMPE). Aumente a quantidade dela.');
    const mesma = await cota(piloto, JAN, jes.dinter, 5);
    expect(mesma.status).toBe(409);
    expect((await mesma.json()).erro).toBe('Já existe uma cota de JES em janeiro de 2027.');
  });

  it('a lista do mês traz uma linha só de JES (a cota lançada), não uma por JES equivalente', async () => {
    await cota(piloto, JAN, jes.dinter, 2);
    expect((await cotasDoMes(api.banco, piloto, JAN)).map((c) => [c.servicoId, c.quantidade])).toEqual([[jes.dinter, 2]]);
  });
});

describe('a 1ª SB e a cota de uma unidade nunca valem para outra fora da cadeia (Review Focus 2 e 3)', () => {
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
    await cota(piloto, JAN, jes.dinter, 3);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('P2', 'raiz', piloto, `${JAN}-11`);
    await alocar('S1', 'sb1', api.ids.secao, `${JAN}-10`);
    expect((await lista(api.ids.secao, JAN))[0]).toMatchObject({ distribuidas: 1 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 2 });
    // a cota de uma não aparece para a outra, nem para o serviço dela
    expect(await cotaDoServico(api.banco, piloto, jes.sb1, JAN)).toBeNull();
    // o JES de cima e o próprio são o mesmo serviço da 1ª SB: a cota dela vale para os dois
    expect(await cotaDoServico(api.banco, api.ids.secao, jes.dinter, JAN)).toMatchObject({ quantidade: 3 });
  });

  it('a 1ª SB não enxerga a cota do piloto no JES da DInter/1: cada unidade conta as suas', async () => {
    await cota(piloto, JAN, jes.dinter, 4);
    expect(await cotaDoServico(api.banco, api.ids.secao, jes.sb1, JAN)).toBeNull();
    expect(await lista(api.ids.secao, JAN)).toEqual([]);
  });
});

describe('a sobra (6.178, 6.200) com o JES equivalente (Review Focus 5)', () => {
  it('a sobra de dezembro, da cota no JES da DInter/1, passa a janeiro e vale para o JES da escala; o "usada pelo seguinte" conta as escaladas nele', async () => {
    await cota(piloto, DEZ, jes.dinter, 3);
    // uma escalada em dezembro, no JES da escala: sobram 2
    await alocar('P1', 'raiz', piloto, '2026-12-10');
    await cota(piloto, JAN, jes.dinter, 2);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 4 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ quantidade: 2, sobra: { quantidade: 2, mes: DEZ }, disponivel: 4 });
    // três em janeiro, pelo JES da escala: a cota (2) e mais uma da sobra; dezembro passa a ter uma usada pelo seguinte
    await alocar('P2', 'raiz', piloto, `${JAN}-10`);
    await alocar('P3', 'raiz', piloto, `${JAN}-11`);
    await alocar('P4', 'raiz', piloto, `${JAN}-12`);
    expect((await lista(piloto, DEZ))[0]).toMatchObject({ distribuidas: 1, usadaPeloSeguinte: 1 });
    expect((await lista(piloto, JAN))[0]).toMatchObject({ distribuidas: 3, disponivel: 4 });
  });
});

// a revisão final (6.211): a planilha de pagamento, o que a Escala do mês lê, duas cotas na mesma chave e o JES dos oficiais.
describe('a planilha das cotas (a de pagamento) traz o serviço que a escala usa', () => {
  it('a cota lançada no JES da DInter/1, com os escalados no JES da raiz: uma linha por escalado (Critical da revisão)', async () => {
    await cota(piloto, JAN, jes.dinter, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('P2', 'raiz', piloto, `${JAN}-11`);
    await alocar('P3', 'dinter', piloto, `${JAN}-12`);
    const r = await api.pedir('admin', 'POST', `${daUnidade(piloto)}/cotas/exportar`, { mes: JAN, forma: 'servico', servicoIds: [jes.dinter], colunas: ['NOME COMPLETO', 'SERVIÇO'] });
    expect(r.status, await r.clone().text()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    const ws = wb.getWorksheet('COTAS')!;
    expect(ws.rowCount - 1).toBe(3);
  });

  it('o que outra unidade escalou no mesmo JES de cima não entra na planilha do piloto', async () => {
    await cota(piloto, JAN, jes.dinter, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('S1', 'raiz', api.ids.secao, `${JAN}-10`);
    const r = await api.pedir('admin', 'POST', `${daUnidade(piloto)}/cotas/exportar`, { mes: JAN, forma: 'servico', servicoIds: [jes.dinter], colunas: ['NOME COMPLETO', 'SERVIÇO'] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    expect(wb.getWorksheet('COTAS')!.rowCount - 1).toBe(1);
  });
});

describe('a Escala do mês casa a cota com os serviços da escala', () => {
  it('a cota do JES da DInter/1 traz o JES da raiz entre os equivalentes, e a da 1ª SB não traz o do piloto', async () => {
    await cota(piloto, JAN, jes.dinter, 5);
    await cota(api.ids.secao, JAN, jes.sb1, 5);
    const doPiloto = (await lista(piloto, JAN))[0]!;
    expect(doPiloto.equivalentes).toEqual(expect.arrayContaining([jes.dinter, jes.raiz]));
    expect(doPiloto.equivalentes).not.toContain(jes.sb1);
    const daSb1 = (await lista(api.ids.secao, JAN))[0]!;
    expect(daSb1.equivalentes).toEqual(expect.arrayContaining([jes.sb1, jes.dinter, jes.raiz]));
  });
});

describe('duas cotas do mesmo mês na mesma chave (dado de antes, que a regra nova recusa)', () => {
  it('a quantidade recebida soma as duas, e a lista não conta o que foi escalado duas vezes', async () => {
    // gravadas direto: a API recusa a segunda, mas o banco de antes da 6.211 pode ter as duas
    await inserir(api.banco, 'cota', { mes: `${JAN}-01`, unidade_id: piloto, servico_id: jes.dinter, quantidade: 3, prioridade: 1, acumula: false });
    await inserir(api.banco, 'cota', { mes: `${JAN}-01`, unidade_id: piloto, servico_id: jes.raiz, quantidade: 2, prioridade: 2, acumula: false });
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('P2', 'dinter', piloto, `${JAN}-11`);
    expect(await cotaDoServico(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ quantidade: 5 });
    const linhas = await lista(piloto, JAN);
    expect(linhas.reduce((t, c) => t + c.distribuidas, 0)).toBe(2);
    expect(linhas.reduce((t, c) => t + c.disponivel, 0)).toBe(5);
  });
});

describe('a linha só da sobra também traz os equivalentes', () => {
  it('janeiro sem cota e com sobra de dezembro: a linha da sobra casa com o JES da escala', async () => {
    await cota(piloto, DEZ, jes.dinter, 3);
    const linha = (await lista(piloto, JAN)).find((c) => c.id === null)!;
    expect(linha).toMatchObject({ quantidade: 0, disponivel: 3 });
    expect(linha.equivalentes).toEqual(expect.arrayContaining([jes.dinter, jes.raiz]));
  });
});

describe('o JES dos oficiais conta só o que é da unidade', () => {
  it('o que outra unidade escalou no JES da raiz não desconta do "restam" do piloto; o que o piloto escalou, sim', async () => {
    await cota(piloto, JAN, jes.dinter, 5);
    await alocar('P1', 'raiz', piloto, `${JAN}-10`);
    await alocar('S1', 'raiz', api.ids.secao, `${JAN}-10`);
    expect(await jesDoMes(api.banco, piloto, jes.raiz, JAN)).toMatchObject({ cota: 5, usados: 1 });
  });
});
