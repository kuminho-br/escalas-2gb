import { diasDoMes } from 'dominio';
import type { Cota, EfetivoDoDia, EscalaDoMes } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { datasForaDaCota, type CotaParaEsconder } from '../src/cadastros/dias-fora-da-cota.ts';
import { montarEscalaDoMes } from '../src/escala/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.258 (item 204): os dias fora da cota somem da Escala do mês e do Efetivo do dia. Cenário fictício, dezembro de 2026 (hoje é 05/12/2026), numa seção com:
// - a escala "Só JES", só com o JES (PJES, cota);
// - a escala "Duas diárias", com Bioma e PE Seguro (as duas de cota);
// - a escala "Mista", com o Pronto (ordinário) e o Mutirão (PJES, cota);
// - a escala "Sem cota", com o Cursinho (PJES) que nunca ganha cota.
// O dia fora da cota é o que não tem meta quando as metas fecham a cota toda do mês (a recebida mais a sobra) e ninguém está escalado nele na escala.
fixarHoje('2026-12-05');
const NOV = '2026-11';
const DEZ = '2026-12';
const dia = (n: number) => `${DEZ}-${String(n).padStart(2, '0')}`;
const TODOS = diasDoMes(DEZ);
let api: ApiDeTeste;
const servico: Record<string, { id: string; turno: string }> = {};
const escala: Record<string, string> = {};
const guarnicao: Record<string, string> = {};
const militar: Record<string, string> = {};
let motorista: string;
const secao = () => `/api/unidades/${api.ids.secao}`;

async function criarMilitar(nome: string, seq: number): Promise<void> {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(9100 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const cota = async (mes: string, nome: string, quantidade: number): Promise<Cota & { id: string }> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: servico[nome]!.id, quantidade, prioridade: 1 });
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  return r.json();
};
const metas = async (c: Cota & { id: string }, dias: [number, number][]) =>
  expect((await api.pedir('escalante', 'PUT', `/api/cotas/${c.id}/dias`, { dias: dias.map(([d, minimo]) => ({ data: dia(d), minimo, maximo: null })) })).status).toBe(200);
/** As metas e os dias sem cota (6.296: meta 0 e máximo 0) de uma cota. */
const metasESemCota = async (c: Cota & { id: string }, dias: [number, number][], semCota: number[]) =>
  expect((await api.pedir('escalante', 'PUT', `/api/cotas/${c.id}/dias`, { dias: [...dias.map(([d, minimo]) => ({ data: dia(d), minimo, maximo: null })), ...semCota.map((d) => ({ data: dia(d), minimo: 0, maximo: 0 }))] })).status).toBe(200);
const doMes = async (nomeDaEscala: string): Promise<EscalaDoMes> => (await api.pedir('escalante', 'GET', `/api/escalas/${escala[nomeDaEscala]}/mes/${DEZ}`)).json();
/** Os dias que somem, como números do dia do mês. */
const somem = async (nomeDaEscala: string) => ((await doMes(nomeDaEscala)).diasForaDaCota ?? []).map((d) => Number(d.slice(8)));
const menos = (...mantidos: number[]) => TODOS.map((d) => Number(d.slice(8))).filter((n) => !mantidos.includes(n));
/** Uma alocação gravada direto, no serviço, na escala e no dia. */
const alocar = (quem: string, nomeDaEscala: string, nomeDoServico: string, data: string, guarnicaoId: string | null = null, funcaoId: string | null = null) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[quem], escala_id: escala[nomeDaEscala], servico_id: servico[nomeDoServico]!.id, turno_id: servico[nomeDoServico]!.turno, data, guarnicao_id: guarnicaoId, funcao_id: funcaoId, origem: 'manual' });
const efetivo = async (data: string): Promise<EfetivoDoDia> => (await api.pedir('escalante', 'GET', `${secao()}/efetivo-do-dia/${data}`)).json();
const foraNoEfetivo = async (data: string) => (await efetivo(data)).guarnicoes.filter((g) => g.foraDaCota).map((g) => g.nome).sort();

beforeAll(async () => {
  api = await montarApi();
  for (const [nome, tipo] of [['JES', 'pjes'], ['Bioma', 'diaria'], ['PE Seguro', 'diaria'], ['Pronto', 'ordinario'], ['Mutirão', 'pjes'], ['Cursinho', 'pjes']] as const) {
    const id = ((await (await api.pedir('admin', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
    const turno = (await (await api.pedir('admin', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id as string;
    servico[nome] = { id, turno };
  }
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  for (const nome of ['Resgate', 'Praia', 'Mergulho']) {
    const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
      nome, vigencia: DEZ, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }] },
    });
    expect(r.status).toBe(201);
    guarnicao[nome] = (await r.json()).id;
  }
  const criarEscala = async (nome: string, servicos: string[], guarnicaoDela: string | null) => {
    escala[nome] = ((await (await api.pedir('admin', 'POST', `${secao()}/escalas`, { nome })).json()) as { id: string }).id;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[nome]}/servicos`, { servicoIds: servicos.map((s) => servico[s]!.id) })).status).toBe(200);
    if (guarnicaoDela) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala[nome]}/vinculos/${DEZ}`, { itens: [{ guarnicaoId: guarnicao[guarnicaoDela]!, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  };
  await criarEscala('Só JES', ['JES'], 'Resgate');
  await criarEscala('Duas diárias', ['Bioma', 'PE Seguro'], 'Mergulho');
  await criarEscala('Mista', ['Pronto', 'Mutirão'], 'Praia');
  await criarEscala('Sem cota', ['Cursinho'], null);
  for (const [k, nome] of ['D1', 'D2', 'M1'].entries()) await criarMilitar(nome, k + 1);
});
beforeEach(async () => {
  await api.banco.query('delete from alocacao');
  await api.banco.query('delete from cota');
});
afterAll(async () => {
  await api.fechar();
});

// 6.296: a regra pura, sem banco
describe('datasForaDaCota: o dia sem cota (meta 0 e máximo 0)', () => {
  const D10 = '2026-12-10';
  const D11 = '2026-12-11';
  const D12 = '2026-12-12';
  const datas = [D10, D11, D12];
  const jes = { id: 'jes', tipo: 'pjes' };
  const bioma = { id: 'bioma', tipo: 'diaria' };
  /** Uma cota aberta (as metas não fecham): só o dia sem cota sabe esconder. */
  const aberta = (servicoIds: string[], datasSemCota: string[]): CotaParaEsconder => ({ servicoIds, disponivel: 6, datasComMeta: [D11], somaDasMetas: 2, datasSemCota });
  const nenhum = new Set<string>();

  it('com as metas sem fechar, o dia sem cota some e os outros ficam', () => {
    expect([...datasForaDaCota([jes], [aberta(['jes'], [D10])], datas, nenhum)]).toEqual([D10]);
  });

  it('o dia sem cota com alguém escalado nesta escala não some: o escalante precisa ver e tirar', () => {
    expect([...datasForaDaCota([jes], [aberta(['jes'], [D10])], datas, new Set([D10]))]).toEqual([]);
  });

  it('escala de duas cotas: o dia só some se está sem cota nas duas; sem cota só numa, fica', () => {
    const duas = (a: string[], b: string[]) => [aberta(['jes'], a), aberta(['bioma'], b)];
    expect([...datasForaDaCota([jes, bioma], duas([D10], [D10]), datas, nenhum)]).toEqual([D10]);
    expect([...datasForaDaCota([jes, bioma], duas([D10], []), datas, nenhum)]).toEqual([]);
  });

  it('a linha só da sobra (sem dias) segura o dia: o serviço dela ainda pode receber gente nele', () => {
    const soSobra: CotaParaEsconder = { servicoIds: ['bioma'], disponivel: 3, datasComMeta: [], somaDasMetas: 0, datasSemCota: [] };
    expect([...datasForaDaCota([jes, bioma], [aberta(['jes'], [D10]), soSobra], datas, nenhum)]).toEqual([]);
  });

  it('a cota de quantidade 0 sem sobra não fecha o mês nem impede: sozinha, nenhum dia some; ao lado de uma cota fechada, vale cota zero', () => {
    const zero: CotaParaEsconder = { servicoIds: ['jes'], disponivel: 0, datasComMeta: [], somaDasMetas: 0, datasSemCota: [] };
    expect([...datasForaDaCota([jes], [zero], datas, nenhum)]).toEqual([]);
    const fechada: CotaParaEsconder = { servicoIds: ['bioma'], disponivel: 2, datasComMeta: [D11], somaDasMetas: 2, datasSemCota: [] };
    expect([...datasForaDaCota([jes, bioma], [zero, fechada], datas, nenhum)].sort()).toEqual([D10, D12]);
  });

  it('escala com Pronto (serviço que não é de cota): nada some', () => {
    expect([...datasForaDaCota([jes, { id: 'pronto', tipo: 'ordinario' }], [aberta(['jes'], [D10])], datas, nenhum)]).toEqual([]);
  });

  it('o dia sem cota não é dia com meta: com as metas fechando a cota em outros dias, ele some pela regra da 6.258 do mesmo jeito', () => {
    const fechada: CotaParaEsconder = { servicoIds: ['jes'], disponivel: 3, datasComMeta: [D11], somaDasMetas: 3, datasSemCota: [D10] };
    expect([...datasForaDaCota([jes], [fechada], datas, nenhum)].sort()).toEqual([D10, D12]);
  });
});

describe('a Escala do mês e o Efetivo do dia: o dia sem cota (6.296)', () => {
  const dados = async (nome = 'Só JES') => doMes(nome);

  it('o dia sem cota some da Escala do mês mesmo com as metas sem fechar, e não conta como meta abaixo; os outros dias ficam', async () => {
    const jes = await cota(DEZ, 'JES', 10);
    await metasESemCota(jes, [[11, 2]], [10]);
    expect(await somem('Só JES')).toEqual([10]);
    const mes = await dados();
    expect(mes.dias.find((d) => d.data === dia(10))!.metasAbaixo).toEqual([]);
    // a meta de 2 no dia 11 ainda está abaixo; a do dia sem cota nunca aparece
    expect(mes.dias.find((d) => d.data === dia(11))!.metasAbaixo).toEqual([{ servico: 'JES', minimo: 2, escalados: 0 }]);
  });

  it('o dia sem cota some do resumo: as vagas dele não contam', async () => {
    const jes = await cota(DEZ, 'JES', 10);
    await metasESemCota(jes, [], [10]);
    expect((await dados()).resumo.obrigatorias).toBe(TODOS.length - 1);
  });

  it('o dia sem cota com alguém escalado antes da regra (a alocação veio antes) não some e a conta dele não quebra', async () => {
    const jes = await cota(DEZ, 'JES', 10);
    await alocar('D1', 'Só JES', 'JES', dia(10));
    // o escalante marcou o dia sem cota depois: o PUT confere quem está escalado (Task 3), então o dia vai direto no banco, como numa importação antiga
    await api.banco.query('insert into cota_dia (cota_id, data, minimo, maximo) values ($1, $2::date, 0, 0)', [jes.id, dia(10)]);
    expect(await somem('Só JES')).toEqual([]);
    const lida = (await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${DEZ}`).then((r) => r.json() as Promise<Cota[]>)).find((c) => c.id === jes.id)!;
    expect(lida).toMatchObject({ distribuidas: 1, dias: [{ data: dia(10), minimo: 0, maximo: 0 }] });
  });

  it('escala de dois serviços de cota: sem cota num só, o dia fica; sem cota nos dois, some', async () => {
    const bioma = await cota(DEZ, 'Bioma', 10);
    const pe = await cota(DEZ, 'PE Seguro', 10);
    await metasESemCota(bioma, [], [10]);
    expect(await somem('Duas diárias')).toEqual([]);
    await metasESemCota(pe, [], [10]);
    expect(await somem('Duas diárias')).toEqual([10]);
  });

  it('o dia sem cota não é dia com meta: com as duas cotas fechadas em outros dias, ele some pela regra das metas, mesmo sem cota só numa delas', async () => {
    const bioma = await cota(DEZ, 'Bioma', 4);
    const pe = await cota(DEZ, 'PE Seguro', 4);
    await metasESemCota(bioma, [[11, 2], [12, 2]], [10]);
    await metas(pe, [[11, 2], [12, 2]]);
    expect(await somem('Duas diárias')).toEqual(menos(11, 12));
  });

  it('a cota de quantidade 0 sem sobra não esconde o mês: os dias aparecem, e escalar é recusado pela cota', async () => {
    const jes = await cota(DEZ, 'JES', 0);
    expect(await somem('Só JES')).toEqual([]);
    // com o dia sem cota marcado nela, esse dia some, e só ele
    await metasESemCota(jes, [], [10]);
    expect(await somem('Só JES')).toEqual([10]);
  });

  it('a linha só da sobra do outro serviço segura o dia: o PE Seguro sem cota em dezembro e com sobra de novembro ainda pode receber gente no dia 10', async () => {
    await cota(NOV, 'PE Seguro', 3);
    const bioma = await cota(DEZ, 'Bioma', 10);
    await metasESemCota(bioma, [], [10]);
    expect(await somem('Duas diárias')).toEqual([]);
  });

  it('escala com Pronto: o dia sem cota do PJES não esconde nada', async () => {
    const mutirao = await cota(DEZ, 'Mutirão', 4);
    await metasESemCota(mutirao, [], [10]);
    expect(await somem('Mista')).toEqual([]);
  });

  it('o Efetivo do dia: a guarnição da escala de cota leva a marca no dia sem cota, e a das outras escalas fica', async () => {
    const jes = await cota(DEZ, 'JES', 10);
    await metasESemCota(jes, [], [14]);
    expect((await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${dia(14)}`, { guarnicoes: [guarnicao.Resgate!, guarnicao.Praia!] })).status).toBe(200);
    expect(await foraNoEfetivo(dia(14))).toEqual(['Resgate']);
    expect(await foraNoEfetivo(dia(15))).toEqual([]);
  });
});

describe('a Escala do mês: os dias fora da cota', () => {
  it('cota de 6 com metas 3 + 3 fecha: só os dois dias de meta ficam; com metas 3 + 2 não fecha, e todos ficam', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    expect(await somem('Só JES')).toEqual(menos(10, 11));
    await metas(jes, [[10, 3], [11, 2]]);
    expect(await somem('Só JES')).toEqual([]);
  });

  it('a cota que ficou menor que as metas (reduzida direto no banco) continua fechada e escondendo', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 4], [11, 2]]);
    await api.banco.query('update cota set quantidade = 5 where id = $1', [jes.id]);
    expect(await somem('Só JES')).toEqual(menos(10, 11));
  });

  it('cota de 6 com sobra de 2 e metas 3 + 3: o disponível é 8, não fecha e todos ficam; com metas 3 + 3 + 2 fecha', async () => {
    // novembro: cota de 8 e 6 escalados deixa 2 para dezembro
    await cota(NOV, 'JES', 8);
    for (let k = 1; k <= 6; k++) await alocar('D1', 'Só JES', 'JES', `${NOV}-${String(k).padStart(2, '0')}`);
    const jes = await cota(DEZ, 'JES', 6);
    expect(await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${DEZ}`).then((r) => r.json() as Promise<Cota[]>)).toEqual(expect.arrayContaining([expect.objectContaining({ servicoId: servico.JES!.id, disponivel: 8 })]));
    await metas(jes, [[10, 3], [11, 3]]);
    expect(await somem('Só JES')).toEqual([]);
    // a tela só aceita metas acima da cota recebida a partir da 6.259: aqui o dia 12 entra direto no banco, e a conta vale em qualquer ordem das duas entregas
    await api.banco.query('insert into cota_dia (cota_id, data, minimo, maximo) values ($1, $2::date, 2, null)', [jes.id, dia(12)]);
    expect(await somem('Só JES')).toEqual(menos(10, 11, 12));
  });

  it('escala com PJES e Pronto: nada some, mesmo com as metas fechando a cota', async () => {
    const mutirao = await cota(DEZ, 'Mutirão', 4);
    await metas(mutirao, [[10, 2], [11, 2]]);
    expect(await somem('Mista')).toEqual([]);
  });

  it('dia sem meta com alguém escalado (lançado antes das metas) aparece; os outros somem', async () => {
    await alocar('D1', 'Só JES', 'JES', dia(20));
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    expect(await somem('Só JES')).toEqual(menos(10, 11, 20));
  });

  it('o escalado em outra escala não segura o dia: só o escalado nesta escala conta', async () => {
    await alocar('D1', 'Mista', 'Pronto', dia(21));
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    expect(await somem('Só JES')).toEqual(menos(10, 11));
  });

  it('duas cotas: some só se as duas fecham e o dia não tem meta em nenhuma; o dia com meta numa delas aparece', async () => {
    const bioma = await cota(DEZ, 'Bioma', 4);
    const pe = await cota(DEZ, 'PE Seguro', 4);
    await metas(bioma, [[10, 2], [11, 2]]);
    await metas(pe, [[10, 2], [12, 2]]);
    expect(await somem('Duas diárias')).toEqual(menos(10, 11, 12));
    // a segunda deixa de fechar: nada some
    await metas(pe, [[10, 2], [12, 1]]);
    expect(await somem('Duas diárias')).toEqual([]);
  });

  it('o serviço de cota sem cota no mês vale cota zero e não impede de esconder', async () => {
    const bioma = await cota(DEZ, 'Bioma', 4);
    await metas(bioma, [[10, 2], [11, 2]]);
    expect(await somem('Duas diárias')).toEqual(menos(10, 11));
  });

  it('a escala sem nenhuma cota no mês não esconde dia nenhum', async () => {
    expect(await somem('Sem cota')).toEqual([]);
    expect(await somem('Só JES')).toEqual([]);
  });

  it('o resumo não conta as vagas dos dias que somem: com a guarnição de 1 motorista, são 2 vagas (os dias 10 e 11), e não as do mês todo', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 2]]);
    const aberta = (await doMes('Só JES')).resumo.obrigatorias;
    expect(aberta).toBe(TODOS.length);
    await metas(jes, [[10, 3], [11, 3]]);
    const fechada = await doMes('Só JES');
    expect(fechada.diasForaDaCota).toHaveLength(TODOS.length - 2);
    expect(fechada.resumo).toMatchObject({ obrigatorias: 2, obrigatoriasVazias: 2, preenchidas: 0 });
  });

  it('a conta é pelas metas e não pelo gasto: cota toda escalada, sem metas, não esconde nada', async () => {
    await cota(DEZ, 'JES', 2);
    await alocar('D1', 'Só JES', 'JES', dia(3));
    await alocar('D1', 'Só JES', 'JES', dia(4));
    expect(await somem('Só JES')).toEqual([]);
  });
});

describe('o Efetivo do dia: a guarnição fora da cota', () => {
  const meta = async (data: string, nomes: string[]) => expect((await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${data}`, { guarnicoes: nomes.map((n) => guarnicao[n]!) })).status).toBe(200);

  it('no dia sem meta com a cota fechada, a guarnição da escala de cota leva a marca; a da escala Mista e a sem vínculo de cota ficam', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    await meta(dia(15), ['Resgate', 'Praia']);
    expect(await foraNoEfetivo(dia(15))).toEqual(['Resgate']);
    // o dia com meta mostra a guarnição
    await meta(dia(10), ['Resgate', 'Praia']);
    expect(await foraNoEfetivo(dia(10))).toEqual([]);
  });

  it('com as duas escalas de cota fechadas, as duas guarnições levam a marca; a navegação continua passando por todos os dias', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    const bioma = await cota(DEZ, 'Bioma', 4);
    await metas(bioma, [[10, 2], [11, 2]]);
    await meta(dia(16), ['Resgate', 'Mergulho']);
    expect(await foraNoEfetivo(dia(16))).toEqual(['Mergulho', 'Resgate']);
    // o efetivo de qualquer dia segue respondendo, com a meta própria dele
    expect((await efetivo(dia(17))).data).toBe(dia(17));
  });

  it('a guarnição com alguém alocado nela no dia nunca some', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    await meta(dia(18), ['Resgate']);
    await alocar('D2', 'Só JES', 'JES', dia(18), guarnicao.Resgate!, motorista);
    expect(await foraNoEfetivo(dia(18))).toEqual([]);
  });

  it('quem está na escala no dia sem função segura as guarnições dela (é para onde ele é arrastado)', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    await meta(dia(19), ['Resgate']);
    expect(await foraNoEfetivo(dia(19))).toEqual(['Resgate']);
    await alocar('D1', 'Só JES', 'JES', dia(19));
    expect(await foraNoEfetivo(dia(19))).toEqual([]);
  });

  it('a guarnição vinculada a duas escalas some só se as duas estão fora da cota', async () => {
    const bioma = await cota(DEZ, 'Bioma', 4);
    await metas(bioma, [[10, 2], [11, 2]]);
    await meta(dia(22), ['Mergulho']);
    expect(await foraNoEfetivo(dia(22))).toEqual(['Mergulho']);
    // a Mergulho também na escala Mista (que não tem cota fechada): não some mais
    const vinculo = (g: string) => ({ guarnicaoId: guarnicao[g]!, inicio: '08:00', fim: '20:00' });
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala.Mista}/vinculos/${DEZ}`, { itens: [vinculo('Praia'), vinculo('Mergulho')] })).status).toBe(200);
    try {
      expect(await foraNoEfetivo(dia(22))).toEqual([]);
    } finally {
      expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala.Mista}/vinculos/${DEZ}`, { itens: [vinculo('Praia')] })).status).toBe(200);
    }
  });

  it('a cota que não fecha não esconde guarnição nenhuma', async () => {
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 2]]);
    await meta(dia(15), ['Resgate', 'Praia']);
    expect(await foraNoEfetivo(dia(15))).toEqual([]);
  });
});

describe('o tráfego da conta dos dias fora da cota', () => {
  const consultas = async () => (await noPedido(() => montarEscalaDoMes(api.banco, escala['Só JES']!, DEZ, undefined, api.ids.secao))).medida.consultas;

  it('a Escala do mês com a cota fechada lê no máximo duas consultas a mais que sem cota nenhuma (a leitura da sobra), e não uma por dia', async () => {
    const semCota = await consultas();
    const jes = await cota(DEZ, 'JES', 6);
    await metas(jes, [[10, 3], [11, 3]]);
    const fechada = await consultas();
    // a cota com metas lê também os dias da cota e os escalados (já eram lidos com cota aberta): o que a conta nova soma é a sobra
    await metas(jes, [[10, 3], [11, 2]]);
    const aberta = await consultas();
    expect(fechada - aberta).toBeLessThanOrEqual(2);
    expect(fechada - semCota).toBeLessThanOrEqual(5);
  });
});
