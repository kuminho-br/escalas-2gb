import type { EscalaDosOficiais } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { gravarSaldoDoMes } from '../src/oficiais/publicacao.ts';
import { escalaDaRodada, type RodadaDeTeste } from './apoio-oficiais.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.313.1: o papel de cada serviço na escala dos oficiais (`escala_servico.papel`): "saldo" (exatamente um) ou "lancado_antes" (um ou mais). O nome e a ordem do serviço não decidem mais nada. Dados fictícios (D7).
let api: ApiDeTeste;
let rodada: RodadaDeTeste;
let cprh: { id: string; a: string; b: string };
const posto: Record<string, string> = {};
const quadro: Record<string, string> = {};
const ids: Record<string, string> = {};
let seq = 0;

async function oficial(nome: string, antiguidade: number) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `1031${String(10 + seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto.CAP, nome_guerra: nome.toUpperCase(), antiguidade, voluntario_pjes: false });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.gb, jornada: 'pronto', desde: '2026-12-01', quadro_id: quadro.QOC });
  ids[nome] = id;
}
const rota = (mes: string, resto = '') => `/api/unidades/${api.ids.gb}/oficiais/${mes}${resto}`;
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await api.pedir('gestorGb', 'GET', rota(mes))).json();
const participantes = async (mes: string) => {
  const e = await ler(mes);
  return api.pedir('gestorGb', 'PUT', rota(mes, '/participantes'), { militarIds: e.oficiais.map((o) => o.militarId) });
};
const abrir = async (mes: string) => {
  await participantes(mes);
  return api.pedir('gestorGb', 'POST', rota(mes, '/abrir'));
};
const lancar = (mes: string, dia: string, letra: string, nome: string, servico: 'jes' | 'saldo', servicoId?: string) =>
  api.pedir('gestorGb', 'POST', rota(mes, '/lancamentos'), { dia, letra, servico, militarId: ids[nome], ...(servicoId ? { servicoId } : {}) });
const cotaDe = (mes: string, servicoId: string, quantidade: number) => inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.gb, servico_id: servicoId, quantidade, prioridade: 1, acumula: false });
const papeis = async () => Object.fromEntries((await api.banco.query<{ nome: string; papel: string }>('select s.nome, es.papel from escala_servico es join servico s on s.id = es.servico_id where es.escala_id = $1', [rodada.escalaId])).rows.map((r) => [r.nome, r.papel]));

beforeAll(async () => {
  api = await montarApi();
  for (const p of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows) posto[p.sigla] = p.id;
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  await oficial('a', 1);
  await oficial('b', 2);
  await oficial('c', 3);
  rodada = await escalaDaRodada(api.banco, api.ids.gb, 'Oficiais de operações', { semCota: true });
  // um segundo serviço PJES lançado antes (o CPRH), com os turnos A e B, na frente do JES na ordem da escala
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'CPRH', tipo: 'pjes', cor: '#B8860B' });
  cprh = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '19:00', fim: '07:00' }) };
  await api.banco.query('update escala_servico set ordem = ordem + 10 where escala_id = $1', [rodada.escalaId]);
  await api.banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 1, 'lancado_antes')", [rodada.escalaId, cprh.id]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o papel manda, e o nome e a ordem não', () => {
  it('doisPjesNaoConfundem: o CPRH e o JES são lançados antes, e o saldo é o marcado; os lugares descontam os dois', async () => {
    expect(await papeis()).toEqual({ CPRH: 'lancado_antes', JES: 'lancado_antes', Saldo: 'saldo' });
    await cotaDe('2027-03', rodada.jes, 5);
    await cotaDe('2027-03', cprh.id, 5);
    expect((await abrir('2027-03')).status).toBe(200);
    let e = await ler('2027-03');
    expect(e.servicos.saldo?.id).toBe(rodada.saldo);
    expect(e.lancadosAntes.map((x) => x.servico.nome)).toEqual(['CPRH', 'JES']);
    expect(e.lugaresDeSaldo).toBe(62);
    expect((await lancar('2027-03', '2027-03-02', 'A', 'a', 'jes', rodada.jes)).status).toBe(200);
    expect((await lancar('2027-03', '2027-03-03', 'A', 'b', 'jes', cprh.id)).status).toBe(200);
    e = await ler('2027-03');
    expect(e.lugaresDeSaldo).toBe(60);
    // o lançamento no CPRH é de lançado antes, não de saldo: o lugar do saldo no mesmo dia continua livre
    expect(e.turnos.find((t) => t.dia === '2027-03-03' && t.letra === 'A')).toMatchObject({ servico: 'jes', militarId: ids.b });
    expect(e.oficiais.find((o) => o.militarId === ids.b)).toMatchObject({ jes: 1, escolhidos: 0 });
  });

  it('nomeNaoDecide: renomear o JES para "Jornada Extra" não muda nada', async () => {
    const antes = await ler('2027-03');
    await api.banco.query("update servico set nome = 'Jornada Extra' where id = $1", [rodada.jes]);
    const depois = await ler('2027-03');
    expect(depois.lugaresDeSaldo).toBe(antes.lugaresDeSaldo);
    expect(depois.servicos.saldo?.id).toBe(antes.servicos.saldo?.id);
    expect(depois.lancadosAntes.map((x) => x.servico.id)).toEqual(antes.lancadosAntes.map((x) => x.servico.id));
    expect(depois.lancadosAntes.find((x) => x.servico.id === rodada.jes)?.servico.nome).toBe('Jornada Extra');
    expect(depois.oficiais.map((o) => [o.militarId, o.cota, o.jes])).toEqual(antes.oficiais.map((o) => [o.militarId, o.cota, o.jes]));
  });

  it('ordemNaoDecide: pôr o Saldo em primeiro na ordem da escala não muda nada', async () => {
    const antes = await ler('2027-03');
    await api.banco.query('update escala_servico set ordem = ordem + 100 where escala_id = $1', [rodada.escalaId]);
    await api.banco.query('update escala_servico set ordem = 1 where escala_id = $1 and servico_id = $2', [rodada.escalaId, rodada.saldo]);
    const depois = await ler('2027-03');
    expect(depois.servicos.saldo?.id).toBe(rodada.saldo);
    expect(depois.lugaresDeSaldo).toBe(antes.lugaresDeSaldo);
    expect(depois.lancadosAntes.map((x) => x.servico.id).sort()).toEqual([cprh.id, rodada.jes].sort());
    expect(depois.oficiais.map((o) => [o.militarId, o.cota])).toEqual(antes.oficiais.map((o) => [o.militarId, o.cota]));
  });
});

describe('a cota dos lançados antes', () => {
  it('cotaDosLancadosAntes: cada lançado antes traz a cota e os usados dele', async () => {
    const e = await ler('2027-03');
    const por = (id: string) => e.lancadosAntes.find((x) => x.servico.id === id)!;
    expect(por(rodada.jes)).toMatchObject({ cota: 5, usados: 1, usadaPeloSeguinte: 0 });
    expect(por(cprh.id)).toMatchObject({ cota: 5, usados: 1, usadaPeloSeguinte: 0 });
  });

  it('o lançado antes sem cota no mês vale cota zero: lançar nele é 409 e a lista traz cota nula', async () => {
    expect((await abrir('2027-04')).status).toBe(200);
    const e = await ler('2027-04');
    expect(e.lancadosAntes.map((x) => x.cota)).toEqual([null, null]);
    // sem escolher qual, com dois lançados antes, o pedido não diz onde lançar
    const sem = await lancar('2027-04', '2027-04-02', 'A', 'a', 'jes');
    expect(sem.status).toBe(400);
    expect((await sem.json()).erro).toBe('Escolha qual serviço lançado antes.');
    const r = await lancar('2027-04', '2027-04-02', 'A', 'a', 'jes', cprh.id);
    expect(r.status).toBe(409);
  });
});

describe('o lançamento num serviço que saiu da escala (o JES de um mês antigo)', () => {
  it('jesAntigoSegueLancadoAntes: depois que o JES Oficiais toma o lugar, o lançamento no JES de um mês antigo continua fora do saldo (conta, calendário e saldo gravado)', async () => {
    const mes = '2027-06';
    await cotaDe(mes, rodada.jes, 5);
    expect((await abrir(mes)).status).toBe(200);
    expect((await lancar(mes, '2027-06-04', 'A', 'a', 'saldo')).status).toBe(200);
    // o JES de antes: um lançamento nele, e depois o serviço sai da escala (outro serviço, o "JES Oficiais", toma o lugar)
    const velho = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'JES velho', tipo: 'pjes', cor: '#6E56A8' });
    const turnoVelho = await inserir(api.banco, 'turno', { servico_id: velho, letra: 'A', inicio: '07:00', fim: '19:00' });
    await api.banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 90, 'lancado_antes')", [rodada.escalaId, velho]);
    await inserir(api.banco, 'alocacao', { militar_id: ids.a, escala_id: rodada.escalaId, unidade_id: api.ids.gb, servico_id: velho, turno_id: turnoVelho, data: '2027-06-05', origem: 'manual' });
    const comLink = await ler(mes);
    await api.banco.query('delete from escala_servico where escala_id = $1 and servico_id = $2', [rodada.escalaId, velho]);
    const semLink = await ler(mes);
    // a conta e o calendário são os mesmos com o serviço na escala e depois de ele sair
    expect(semLink.lugaresDeSaldo).toBe(comLink.lugaresDeSaldo);
    expect(semLink.lugaresDeSaldo).toBe(59);
    expect(semLink.turnos.find((t) => t.dia === '2027-06-05' && t.letra === 'A')).toMatchObject({ servico: 'jes', militarId: ids.a });
    expect(semLink.oficiais.find((o) => o.militarId === ids.a)).toMatchObject({ jes: 1, escolhidos: 1 });
    // o saldo gravado do mês conta só o que ele tirou de saldo (1), e não o JES antigo
    const linha = (await api.banco.query<{ id: string }>("select id from oficiais_mes where escala_id = $1 and mes = '2027-06-01'", [rodada.escalaId])).rows[0]!.id;
    await gravarSaldoDoMes(api.banco, { unidadeId: api.ids.gb, escalaId: rodada.escalaId, mes }, { entrada: false });
    const tirado = (await api.banco.query<{ tirado: number }>("select tirado from oficiais_saldo where mes_id = $1 and militar_id = $2 and tipo = 'mes'", [linha, ids.a])).rows[0]!.tirado;
    expect(tirado).toBe(1);
  });
});

describe('o saldo acumulado só é mostrado', () => {
  it('saldoAcumuladoNaoMudaORateio: com um saldo anterior de +3 para um oficial, as cotas do mês são as mesmas que com 0', async () => {
    expect((await abrir('2027-05')).status).toBe(200);
    const com0 = (await ler('2027-05')).oficiais.map((o) => [o.militarId, o.dias, o.cota, o.sobra, o.saldoAnterior]);
    expect(com0.every((x) => x[4] === 0)).toBe(true);
    await api.banco.query("insert into oficiais_saldo (unidade_id, militar_id, tipo, valor, motivo) values ($1, $2, 'ajuste', 3, 'teste do saldo acumulado')", [api.ids.gb, ids.a]);
    expect((await participantes('2027-05')).status).toBe(200);
    const com3 = (await ler('2027-05')).oficiais;
    expect(com3.find((o) => o.militarId === ids.a)?.saldoAnterior).toBe(3);
    expect(com3.map((o) => [o.militarId, o.dias, o.cota, o.sobra])).toEqual(com0.map((x) => x.slice(0, 4)));
  });
});

// ---------- o cadastro da escala e a importação (Tarefa 2) ----------
const SEM_PAPEL = 'Na escala dos oficiais, escolha o papel de cada serviço: o do saldo ou lançado antes.';
const DOIS_SALDOS = 'Na escala dos oficiais, só um serviço é o do saldo.';
const PELA_TELA = 'Na escala dos oficiais, o papel dos serviços se escolhe na tela.';

async function novaEscala(nome: string, distribuicao: 'pre_escala' | 'rodada_de_cotas') {
  const e = await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome })).json();
  if (distribuicao === 'rodada_de_cotas') {
    const r = await api.pedir('admin', 'PATCH', `/api/escalas/${e.id}`, { nome, titulo: nome.toUpperCase(), militaresDoc: 'escalados', diasDoc: 'todos', distribuicao });
    expect(r.status).toBe(200);
  }
  return e.id as string;
}
const gravarServicos = (escalaId: string, servicoIds: string[], papeis?: Record<string, 'saldo' | 'lancado_antes'>) =>
  api.pedir('admin', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds, ...(papeis ? { papeis } : {}) });
const papeisGravados = async (escalaId: string) =>
  Object.fromEntries((await api.banco.query<{ servico_id: string; papel: string | null }>('select servico_id, papel from escala_servico where escala_id = $1', [escalaId])).rows.map((r) => [r.servico_id, r.papel]));

describe('o cadastro da escala dos oficiais escolhe o papel de cada serviço', () => {
  let escala: string;
  beforeAll(async () => {
    escala = await novaEscala('Oficiais do cadastro', 'rodada_de_cotas');
  });

  it('semPapelRecusa: um serviço sem papel é 400 com a frase exata, e nada é gravado', async () => {
    const r = await gravarServicos(escala, [rodada.jes, rodada.saldo], { [rodada.jes]: 'lancado_antes' });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe(SEM_PAPEL);
    expect(await papeisGravados(escala)).toEqual({});
    const semNenhum = await gravarServicos(escala, [rodada.jes, rodada.saldo]);
    expect(semNenhum.status).toBe(400);
    expect((await semNenhum.json()).erro).toBe(SEM_PAPEL);
  });

  it('doisSaldosRecusa: mais de um serviço do saldo é 400 com a frase exata', async () => {
    const r = await gravarServicos(escala, [rodada.jes, rodada.saldo], { [rodada.jes]: 'saldo', [rodada.saldo]: 'saldo' });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe(DOIS_SALDOS);
    expect(await papeisGravados(escala)).toEqual({});
  });

  it('com o papel de cada um, grava e a escala volta com o papel; uma escala nova pode ser gravada sem o serviço do saldo', async () => {
    const r = await gravarServicos(escala, [rodada.jes, rodada.saldo], { [rodada.jes]: 'lancado_antes', [rodada.saldo]: 'saldo' });
    expect(r.status).toBe(200);
    expect((await r.json()).servicos).toMatchObject([{ id: rodada.jes, papel: 'lancado_antes' }, { id: rodada.saldo, papel: 'saldo' }]);
    expect(await papeisGravados(escala)).toEqual({ [rodada.jes]: 'lancado_antes', [rodada.saldo]: 'saldo' });
    expect((await gravarServicos(escala, [rodada.jes], { [rodada.jes]: 'lancado_antes' })).status).toBe(200);
    expect(await papeisGravados(escala)).toEqual({ [rodada.jes]: 'lancado_antes' });
  });

  it('outraDistribuicaoIgnoraPapel: na escala de pré-escala o campo é ignorado e a coluna fica nula; sair da rodada limpa o papel', async () => {
    const comum = await novaEscala('Comum do cadastro', 'pre_escala');
    const r = await gravarServicos(comum, [rodada.jes, rodada.saldo], { [rodada.jes]: 'saldo', [rodada.saldo]: 'saldo' });
    expect(r.status).toBe(200);
    expect(await papeisGravados(comum)).toEqual({ [rodada.jes]: null, [rodada.saldo]: null });
    expect((await gravarServicos(escala, [rodada.jes, rodada.saldo], { [rodada.jes]: 'lancado_antes', [rodada.saldo]: 'saldo' })).status).toBe(200);
    const volta = await api.pedir('admin', 'PATCH', `/api/escalas/${escala}`, { nome: 'Oficiais do cadastro', titulo: 'OFICIAIS DO CADASTRO', militaresDoc: 'escalados', diasDoc: 'todos', distribuicao: 'pre_escala' });
    expect(volta.status).toBe(200);
    expect(await papeisGravados(escala)).toEqual({ [rodada.jes]: null, [rodada.saldo]: null });
  });
});

describe('a importação não escolhe o papel', () => {
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
  const importar = async (linhas: (string | null)[][]) => {
    const arquivo = await planilha({ TURNOS: [CAB_T], ESCALAS: [CAB_E, ...linhas], 'GUARNIÇÕES POR ESCALA': [['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO']] });
    const r = await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/importacao/servicos-escalas`, formulario(arquivo));
    expect(r.status).toBe(200);
    return r.json() as Promise<{ problemas: { aba: string; mensagem: string }[]; alterados: unknown[] }>;
  };

  it('importacaoRecusaNaRodada: a linha que muda os serviços de uma escala de rodada de cotas é recusada com a frase exata; a mesma lista não é mudança', async () => {
    const nome = async (id: string) => (await api.banco.query<{ nome: string }>('select nome from servico where id = $1', [id])).rows[0]!.nome;
    const [nomeJes, nomeSaldo] = [await nome(rodada.jes), await nome(rodada.saldo)];
    const outra = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Oficiais da planilha', titulo: 'ESCALA OFICIAIS DA PLANILHA', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await api.banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 1, 'lancado_antes'), ($1, $3, 2, 'saldo')", [outra, rodada.jes, rodada.saldo]);
    const muda = await importar([['Oficiais da planilha', nomeSaldo, 'ESCALA OFICIAIS DA PLANILHA', 'ESCALADOS', 'TODOS']]);
    expect(muda.problemas.some((p) => p.aba === 'ESCALAS' && p.mensagem.includes(PELA_TELA))).toBe(true);
    const igual = await importar([['Oficiais da planilha', `${nomeJes}, ${nomeSaldo}`, 'ESCALA OFICIAIS DA PLANILHA', 'ESCALADOS', 'TODOS']]);
    expect(igual.problemas.filter((p) => p.mensagem.includes(PELA_TELA))).toEqual([]);
    expect(await papeisGravados(outra)).toEqual({ [rodada.jes]: 'lancado_antes', [rodada.saldo]: 'saldo' });
  });
});
