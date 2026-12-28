import { somarMeses } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { servicosNoAfastamento } from '../src/cadastros/afastamento-e-escala.ts';
import { hojeRecife } from '../src/datas.ts';
import { cotasDeSaldo } from '../src/escala/cota-de-saldo.ts';
import { horariosDaUnidade } from '../src/escala/horarios.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.300: o comportamento IGUAL antes e depois de trocar o nome pelo papel. A carga tem uma unidade com a CÓPIA PRÓPRIA do Expediente, do Saldo e do Pronto (a 1ª SB) e outra que herda os do 2º GB (a 2ª SB irmã).
// Cada leitura trocada tem aqui a saída inteira conferida (o primeiro bloco passa igual com o código do nome e com o do papel); o segundo bloco renomeia os serviços e prova o ganho da etapa: a saída não muda.
let api: ApiDeTeste;
let alfa: string;
let sb2: string;
const s: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const escala: Record<string, string> = {};
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const uteis = diasDoMes(mes).filter((d) => diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5);
const saidas: Record<string, unknown> = {};

const servico = async (unidade: string, nome: string, inicio: string, fim: string, extra: Record<string, unknown> = {}) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo: 'ordinario', cor: '#2F8F5B', ...extra });
  return { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
};
const criarMilitar = async (nome: string, unidade: string, seq: number) => {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(8200 + seq).padStart(4, "0")}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade: seq, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'adm', desde: `${hojeRecife().slice(0, 7)}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
};
const novaEscala = async (unidade: string, servicos: string[]) => {
  const id = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: servicos.map((n) => s[n]!.id) })).status).toBe(200);
  return id;
};
/** Renomeia pelo banco. */
const renomear = async (ids: string[], nome: string) => {
  await api.banco.query('update servico set nome = $2 where id = any($1::uuid[])', [ids, nome]);
};

// as leituras, na forma que se compara
const preEscala = async (quem: 'sb1' | 'sb2') => {
  const { novas } = await planejarPreEscala(api.banco, escala[quem]!, mes, alfa, quem === 'sb1' ? api.ids.secao : sb2);
  return novas.filter((n) => n.escalaId === null).map((n) => `${n.data}|${n.militarId === militar.ADM1 ? 'ADM1' : 'ADM2'}|${n.servicoId}`).sort();
};
const aSair = async (nome: 'ADM1' | 'ADM2') =>
  (await servicosNoAfastamento(api.banco, militar[nome]!, `${mes}-01`, `${mes}-28`, { dia: '2000-01-01', minutos: 0 })).map((x) => `${x.data}|${x.servico}|${x.administrativo}`).sort();
const saldos = async () => [...(await cotasDeSaldo(api.banco, api.ids.secao, [militar.ADM1!, militar.ADM2!], mes)).entries()].map(([id, v]) => `${id === militar.ADM1 ? 'ADM1' : 'ADM2'}:${v.feitos}`).sort();
const descanso = async (unidade: string) => (await horariosDaUnidade(api.banco, unidade, mes)).descansoDoPjes.ordinarios.sort();

beforeAll(async () => {
  api = await montarApi();
  alfa = await equipePadrao(api.banco, 'Alfa');
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  // o 2º GB tem os três; a 1ª SB tem cópia própria dos três; a 2ª SB herda os do 2º GB
  s.gbPronto = await servico(api.ids.gb, 'Pronto', '08:00', '20:00');
  s.gbExpediente = await servico(api.ids.gb, 'Expediente', '08:00', '16:00');
  s.gbSaldo = await servico(api.ids.gb, 'Saldo', '08:00', '20:00', { tira_do_expediente: true });
  s.sbPronto = await servico(api.ids.secao, 'Pronto', '08:00', '20:00');
  s.sbExpediente = await servico(api.ids.secao, 'Expediente', '08:00', '16:00');
  s.sbSaldo = await servico(api.ids.secao, 'Saldo', '08:00', '20:00', { tira_do_expediente: true });
  // a escala da 1ª SB, que tem cópia própria, também liga o Saldo do 2º GB (a escala pode ligar qualquer serviço da árvore, e a alocação de antes da cópia guarda o id de cima)
  escala.sb1 = await novaEscala(api.ids.secao, ['sbPronto', 'sbSaldo', 'gbSaldo']);
  escala.sb2 = await novaEscala(sb2, ['gbPronto', 'gbSaldo']);
  await criarMilitar('ADM1', api.ids.secao, 1);
  await criarMilitar('ADM2', sb2, 2);
  // os expedientes já lançados (sem escala) e um Saldo de cada um, na unidade dele, num dia útil
  for (const [nome, unidade, exp, sal, esc] of [['ADM1', api.ids.secao, 'sbExpediente', 'sbSaldo', 'sb1'], ['ADM2', sb2, 'gbExpediente', 'gbSaldo', 'sb2']] as const) {
    await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, unidade_id: unidade, servico_id: s[exp]!.id, turno_id: s[exp]!.turno, data: uteis[2]!, origem: 'pre_escala' });
    await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[esc], unidade_id: unidade, servico_id: s[sal]!.id, turno_id: s[sal]!.turno, data: uteis[6]!, origem: 'manual' });
  }
  // o ADM1 tem ainda o Expediente do 2º GB lançado na 1ª SB (a que tem cópia própria), sem escala, e um Saldo do 2º GB lançado na escala da 1ª SB
  await inserir(api.banco, 'alocacao', { militar_id: militar.ADM1, escala_id: null, unidade_id: api.ids.secao, servico_id: s.gbExpediente!.id, turno_id: s.gbExpediente!.turno, data: uteis[4]!, origem: 'pre_escala' });
  await inserir(api.banco, 'alocacao', { militar_id: militar.ADM1, escala_id: escala.sb1, unidade_id: api.ids.secao, servico_id: s.gbSaldo!.id, turno_id: s.gbSaldo!.turno, data: uteis[10]!, origem: 'manual' });
  // um feriado do 2º GB (vale para as duas seções) e um afastamento do ADM1
  await inserir(api.banco, 'feriado', { unidade_id: api.ids.gb, data: uteis[3]!, descricao: 'Feriado do grupamento' });
  await inserir(api.banco, 'afastamento', { militar_id: militar.ADM1, tipo_afastamento_id: (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id, inicio: uteis[5]!, fim: uteis[5]! });
  // o ADM2 ainda tem um Saldo do 2º GB lançado pela 1ª SB (a cota de saldo conta em qualquer unidade): vale pela unidade da alocação, e o Saldo de lá é o dela
  await inserir(api.banco, 'alocacao', { militar_id: militar.ADM1, escala_id: escala.sb2, unidade_id: sb2, servico_id: s.gbSaldo!.id, turno_id: s.gbSaldo!.turno, data: uteis[8]!, origem: 'manual' });
});
afterAll(async () => {
  await api.fechar();
});

describe('o comportamento é o mesmo (a cópia própria numa unidade, a herança na outra)', () => {
  it('pré-escala do Adm: o expediente de cada unidade é o dela (a cópia na 1ª SB, o do 2º GB na 2ª SB), em todo dia útil, e o dia do Saldo no horário não recebe', async () => {
    saidas.preEscala1 = await preEscala('sb1');
    saidas.preEscala2 = await preEscala('sb2');
    const esperado = (id: string, quem: string, sem: string[]) => uteis.filter((d) => !sem.includes(d)).map((d) => `${d}|${quem}|${id}`).sort();
    // o dia útil que já tem expediente lançado (uteis[2]) e o do Saldo (uteis[6]) ficam de fora
    // fora: o expediente já lançado (uteis[2] e, do 2º GB na 1ª SB, uteis[4]), o Saldo que tira do expediente (uteis[6], uteis[8] lançado na 2ª SB e uteis[10] lançado na 1ª SB), o feriado do 2º GB (uteis[3]) e o afastamento (uteis[5])
    expect(saidas.preEscala1).toEqual(esperado(s.sbExpediente!.id, 'ADM1', [uteis[2]!, uteis[3]!, uteis[4]!, uteis[5]!, uteis[6]!, uteis[8]!, uteis[10]!]));
    expect(saidas.preEscala2).toEqual(esperado(s.gbExpediente!.id, 'ADM2', [uteis[2]!, uteis[3]!, uteis[6]!]));
  });

  it('afastamento: o expediente sem escala é o que sai à parte, na cópia e no herdado; o Saldo com escala não', async () => {
    saidas.sair1 = await aSair('ADM1');
    saidas.sair2 = await aSair('ADM2');
    // o Expediente do 2º GB lançado na 1ª SB (uteis[4]) é o expediente também, e o Saldo do 2º GB lançado lá (uteis[10]) segue sendo Saldo
    expect(saidas.sair1).toEqual([`${uteis[2]}|Expediente|true`, `${uteis[4]}|Expediente|true`, `${uteis[6]}|Saldo|false`, `${uteis[8]}|Saldo|false`, `${uteis[10]}|Saldo|false`].sort());
    expect(saidas.sair2).toEqual([`${uteis[2]}|Expediente|true`, `${uteis[6]}|Saldo|false`].sort());
  });

  it('cota de saldo: conta os Saldos de cada unidade (a cópia e o do 2º GB), cada um pela unidade da alocação', async () => {
    saidas.saldos = await saldos();
    // o ADM1: o Saldo da cópia, o do 2º GB lançado na 2ª SB e o do 2º GB lançado na 1ª SB (que tem cópia própria): os três são Saldo
    expect(saidas.saldos).toEqual(['ADM1:3', 'ADM2:1']);
  });

  it('descanso do PJES: o expediente não conta como ordinário, na unidade com cópia e na que herda; o Pronto e o Saldo contam', async () => {
    saidas.descanso1 = await descanso(api.ids.secao);
    saidas.descanso2 = await descanso(sb2);
    expect(saidas.descanso1).toEqual(['Pronto', 'Saldo']);
    expect(saidas.descanso2).toEqual(['Pronto', 'Saldo']);
  });
});

describe('o serviço renomeado depois da migração: tudo continua igual, porque o papel aponta para o id (Review Focus 2)', () => {
  beforeAll(async () => {
    await renomear([s.gbExpediente!.id, s.sbExpediente!.id], 'Expediente Adm');
    await renomear([s.gbSaldo!.id, s.sbSaldo!.id], 'Saldo Adm');
  });

  it('a pré-escala lança o mesmo expediente, nos mesmos dias', async () => {
    expect(await preEscala('sb1')).toEqual(saidas.preEscala1);
    expect(await preEscala('sb2')).toEqual(saidas.preEscala2);
  });

  it('o afastamento ainda reconhece o expediente sem escala (só o nome na saída mudou)', async () => {
    const igual = (x: unknown) => (x as string[]).map((l) => l.replace('Expediente Adm', 'Expediente').replace('Saldo Adm', 'Saldo')).sort();
    expect(igual(await aSair('ADM1'))).toEqual(saidas.sair1);
    expect(igual(await aSair('ADM2'))).toEqual(saidas.sair2);
  });

  it('a cota de saldo conta os mesmos Saldos', async () => {
    expect(await saldos()).toEqual(saidas.saldos);
  });

  it('o descanso do PJES continua sem o expediente (e com o Saldo, agora com o nome novo)', async () => {
    expect(await descanso(api.ids.secao)).toEqual(['Pronto', 'Saldo Adm']);
    expect(await descanso(sb2)).toEqual(['Pronto', 'Saldo Adm']);
  });
});

// 6.310: o Operacional troca na aba Equipes (a rota), e a cota de saldo passa a contar também pelo serviço novo, e nada gravado se move.
describe('trocaOOperacional: a cota de saldo conta pelo serviço novo', () => {
  it('na 2ª SB (que herdava o Saldo do 2º GB): trocado o Operacional, a alocação no serviço novo passa a contar, e nada gravado se move', async () => {
    const contar = async () => [...(await cotasDeSaldo(api.banco, sb2, [militar.ADM1!, militar.ADM2!], mes)).entries()].map(([id, v]) => `${id === militar.ADM1 ? 'ADM1' : 'ADM2'}:${v.feitos}`).sort();
    const antes = await contar();
    // a cota de saldo conta em qualquer unidade, cada Saldo pelo Operacional da unidade da alocação: o ADM1 tem três (a cópia da 1ª SB, o do 2º GB lançado na 1ª SB e o lançado na 2ª SB) e o ADM2, um
    expect(antes).toEqual(['ADM1:3', 'ADM2:1']);
    s.saldoNovo = await servico(sb2, 'Saldo Reforçado', '08:00', '20:00', { tira_do_expediente: true });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 3)', [escala.sb2, s.saldoNovo.id]);
    await inserir(api.banco, 'alocacao', { militar_id: militar.ADM2, escala_id: escala.sb2, unidade_id: sb2, servico_id: s.saldoNovo.id, turno_id: s.saldoNovo.turno, data: uteis[12]!, origem: 'manual' });
    // antes da troca o serviço novo não é Operacional: não conta
    expect(await contar()).toEqual(antes);
    const r = await api.pedir('admin', 'PUT', `/api/unidades/${sb2}/servicos-dos-papeis`, { papel: 'operacional', servicoId: s.saldoNovo.id });
    expect(r.status).toBe(200);
    // o serviço novo passa a contar (o ADM2 ganha um); o Saldo do 2º GB segue contando, porque o papel vale também pelo serviço das unidades de cima (a escala da 2ª SB pode ligá-lo): a troca acrescenta, não tira
    expect(await contar()).toEqual(['ADM1:3', 'ADM2:2']);
    // nada gravado se moveu: as alocações do Saldo antigo seguem nele
    expect((await api.banco.query('select 1 from alocacao where servico_id = $1', [s.gbSaldo!.id])).rows.length).toBeGreaterThan(0);
  });
});
