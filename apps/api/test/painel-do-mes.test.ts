// 6.139: a consulta do Painel do mês. Cenário fictício (D7), dezembro de 2026 (31 dias). Pronto (A 08–20, B 20–08), JES (PJES, 08–20), a diária Bioma (08–16), Expediente (sem escala) e
// Sobreaviso (marcado "Não usa escala nem guarnição"), com a guarnição ABT e a ACO da meta padrão. Nada de dado real.
import type { PainelDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarPainelDoMes } from '../src/painel-do-mes/painel.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje();

let api: ApiDeTeste;
let outraSecao: string;
let escala: string;
let escalaDaOutra: string;
let abt: string;
let aco: string;
let ficha: string;
let motorista: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const DIA = `${MES}-10`;
const ESTADOS = ['rascunho', 'previa', 'publicada', 'retificada'] as const;

const url = (extra = '', unidade = api.ids.secao, mes = MES) => `/api/unidades/${unidade}/painel-do-mes/${mes}${extra}`;
const ler = async (extra = '', unidade = api.ids.secao): Promise<PainelDoMes> => {
  // o escalante lê a seção dele; as outras unidades, o administrador
  const r = await api.pedir(unidade === api.ids.secao ? 'escalante' : 'admin', 'GET', url(extra, unidade));
  expect(r.status).toBe(200);
  return r.json();
};
const dia = (p: PainelDoMes, data: string) => p.dias.find((d) => d.data === data)!;
/** Os números do item sem a lista `quem` (conferida à parte). */
const sem = <T extends { quem?: number[] }>(x: T | undefined) => {
  if (!x) return x;
  const { quem: _quem, ...resto } = x;
  return resto;
};
const doServico = (p: PainelDoMes, data: string, nome: string) => sem(dia(p, data).porServico.find((x) => x.id === servico[nome]!.id));

// os serviços são do 2º GB: as duas seções os usam
const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const criarMilitar = async (nome: string, n: number, unidadeId = api.ids.secao) => {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula: `10140${n}-${n}`, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [] });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidadeId, jornada: 'pronto', desde: '2026-11-01' });
  militar[nome] = id;
  return id;
};
type Extra = { escala?: string | null; guarnicao?: string; funcao?: string; unidade?: string; letra?: 'a' | 'b' };
const alocar = (nome: string, servicoNome: string, data: string, extra: Extra = {}) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: extra.escala === undefined ? escala : extra.escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![extra.letra ?? 'a']!, data,
    guarnicao_id: extra.guarnicao ?? null, funcao_id: extra.funcao ?? null, origem: 'manual', ...(extra.unidade ? { unidade_id: extra.unidade } : {}),
  });

beforeAll(async () => {
  api = await montarApi();
  const sec = api.ids.secao;
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  motorista = await inserir(api.banco, 'funcao', { unidade_id: sec, nome: 'Motorista' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  await servicoComTurnos('Expediente', 'ordinario', [['A', '08:00', '14:00']]);
  await servicoComTurnos('Sobreaviso', 'ordinario', [['A', '08:00', '08:00']]);
  await api.banco.query('update servico set sem_escala = true where id = $1', [servico.Sobreaviso!.id]);

  const criarGuarnicao = async (nome: string) => {
    const r = await api.pedir('escalante', 'POST', `/api/unidades/${sec}/guarnicoes`, {
      nome, vigencia: MES, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }] },
    });
    return (await r.json()).id as string;
  };
  abt = await criarGuarnicao('ABT');
  aco = await criarGuarnicao('ACO');
  ficha = await criarGuarnicao('Fora da meta');
  // meta padrão: ACO primeiro, depois ABT (a ordem dá a cor; a de fora vem depois, pelo nome)
  const versao = await inserir(api.banco, 'meta_padrao_versao', { unidade_id: sec, desde: '2026-11-01' });
  await inserir(api.banco, 'meta_padrao_item', { versao_id: versao, guarnicao_id: aco, ordem: 1 });
  await inserir(api.banco, 'meta_padrao_item', { versao_id: versao, guarnicao_id: abt, ordem: 2 });

  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${sec}/escalas`, { nome: 'Ordinário' })).json()).id;
  escalaDaOutra = (await (await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/escalas`, { nome: 'Ordinário da 2ª' })).json()).id;
  let ordem = 0;
  for (const e of [escala, escalaDaOutra]) for (const n of ['Pronto', 'JES', 'Bioma']) await inserir(api.banco, 'escala_servico', { escala_id: e, servico_id: servico[n]!.id, ordem: ++ordem }, 'escala_id');

  for (const [i, n] of ['ANA', 'BIA', 'CAIO', 'DUDA', 'EDU', 'FABI', 'GIL'].entries()) await criarMilitar(n, i + 1);
  await criarMilitar('HEITOR', 8, outraSecao);

  const cotaJes = await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: sec, servico_id: servico.JES!.id, quantidade: 62, prioridade: 2 });
  await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: sec, servico_id: servico.Bioma!.id, quantidade: 31, prioridade: 1 });
  await inserir(api.banco, 'cota_dia', { cota_id: cotaJes, data: DIA, minimo: 3 }, 'id');

  // dia 10: Pronto A (ANA, BIA na ABT; CAIO sem função), Pronto B (DUDA), JES (EDU), Bioma (FABI), Expediente (GIL) e Sobreaviso (GIL)
  await alocar('ANA', 'Pronto', DIA, { guarnicao: abt, funcao: motorista });
  await alocar('BIA', 'Pronto', DIA, { guarnicao: aco, funcao: motorista });
  await alocar('CAIO', 'Pronto', DIA);
  await alocar('DUDA', 'Pronto', DIA, { letra: 'b', guarnicao: abt, funcao: motorista });
  await alocar('EDU', 'JES', DIA, { guarnicao: abt, funcao: motorista });
  await alocar('FABI', 'Bioma', DIA);
  // sem escala, a unidade vem do pedido (sem ela, o banco põe a dona do serviço)
  await alocar('GIL', 'Expediente', DIA, { escala: null, unidade: sec });
  await alocar('GIL', 'Sobreaviso', DIA, { escala: null, unidade: sec });
});
afterAll(async () => {
  await api.fechar();
});

describe('o Painel do mês', () => {
  it('traz um dia para cada dia do mês, em ordem, mesmo sem nada lançado', async () => {
    const p = await ler();
    expect(p.mes).toBe(MES);
    expect(p.dias).toHaveLength(31);
    expect(p.dias[0]!.data).toBe(`${MES}-01`);
    expect(p.dias[30]!.data).toBe(`${MES}-31`);
    expect(dia(p, `${MES}-02`).porServico).toEqual([]);
  });

  it('6.307.2: os serviços saem na ordem em que a escala os tem (o Pronto, depois o JES, depois a diária), e não pelo nome', async () => {
    const nomes = async () => (await ler()).servicos.map((s) => s.nome).slice(0, 3);
    expect(await nomes()).toEqual(['Pronto', 'JES', 'Bioma']);
    // o Pronto e o JES renomeados seguem a mesma ordem (o gatilho dos fixos proíbe renomear pela API; some na 6.307.3)
    await api.banco.query('alter table servico disable trigger servico_fixo');
    await api.banco.query("update servico set nome = 'Zeta' where id = $1", [servico.Pronto!.id]);
    await api.banco.query("update servico set nome = 'Alfa' where id = $1", [servico.JES!.id]);
    await api.banco.query('alter table servico enable trigger servico_fixo');
    try {
      expect(await nomes()).toEqual(['Zeta', 'Alfa', 'Bioma']);
    } finally {
      await api.banco.query('alter table servico disable trigger servico_fixo');
      await api.banco.query("update servico set nome = 'Pronto' where id = $1", [servico.Pronto!.id]);
      await api.banco.query("update servico set nome = 'JES' where id = $1", [servico.JES!.id]);
      await api.banco.query('alter table servico enable trigger servico_fixo');
    }
  });

  it('soma as horas por serviço em cada dia de serviço, das 08h às 08h, com os militares distintos', async () => {
    const p = await ler();
    // três do Pronto A (12 h) e um do B (12 h, 20h–08h) no mesmo dia de serviço
    expect(doServico(p, DIA, 'Pronto')).toEqual({ id: servico.Pronto!.id, horas: 48, militares: 4 });
    expect(doServico(p, DIA, 'JES')).toEqual({ id: servico.JES!.id, horas: 12, militares: 1 });
    expect(doServico(p, DIA, 'Bioma')).toEqual({ id: servico.Bioma!.id, horas: 8, militares: 1 });
    expect(dia(p, `${MES}-11`).porServico).toEqual([]);
  });

  it('cada item diz quem são, por números sem nome, para contar os distintos de vários itens juntos', async () => {
    const d = dia(await ler(), DIA);
    const de = (nome: string) => d.porServico.find((x) => x.id === servico[nome]!.id)!;
    expect(de('Pronto').quem).toHaveLength(de('Pronto').militares);
    // GIL está no Expediente e no Sobreaviso: o mesmo número nos dois
    expect(de('Expediente').quem).toEqual(de('Sobreaviso').quem);
    // e ninguém se repete entre o Pronto, o JES e o Bioma, que são pessoas diferentes
    expect(new Set([...de('Pronto').quem, ...de('JES').quem, ...de('Bioma').quem]).size).toBe(6);
    const todos = [...d.porServico.flatMap((x) => x.quem), ...d.porGuarnicao.flatMap((x) => x.quem)];
    expect(todos.every((n) => Number.isInteger(n))).toBe(true);
  });

  it('o expediente e os sem_escala vêm marcados, com a cor do cadastro', async () => {
    const p = await ler();
    const de = (nome: string) => p.servicos.find((s) => s.nome === nome)!;
    expect(de('Expediente')).toMatchObject({ expediente: true, cor: '#2F8F5B' });
    expect(de('Sobreaviso')).toMatchObject({ expediente: false, semEscala: true });
    expect(de('Pronto')).toMatchObject({ expediente: false, semEscala: false });
    expect(doServico(p, DIA, 'Expediente')!.horas).toBe(6);
    expect(doServico(p, DIA, 'Sobreaviso')!.horas).toBe(24);
  });

  it('6.300: o expediente do painel é o Serviço Administrativo, e não o nome: renomeado, segue marcado e sem hora na conta', async () => {
    const id = (await api.banco.query<{ id: string }>("select id from servico where nome = 'Expediente'")).rows[0]!.id;
    const renomear = async (nome: string) => {
      await api.banco.query('alter table servico disable trigger servico_fixo');
      await api.banco.query('update servico set nome = $2 where id = $1', [id, nome]);
      await api.banco.query('alter table servico enable trigger servico_fixo');
    };
    await renomear('Expediente Adm');
    try {
      const p = await ler();
      expect(p.servicos.find((s) => s.nome === 'Expediente Adm')).toMatchObject({ expediente: true, cor: '#2F8F5B' });
      expect(p.servicos.filter((s) => s.expediente).map((s) => s.nome)).toEqual(['Expediente Adm']);
    } finally {
      await renomear('Expediente');
    }
  });

  it('o alocado sem guarnição entra em "Sem função"; o Expediente e os sem_escala ficam fora das guarnições', async () => {
    const p = await ler();
    const g = dia(p, DIA).porGuarnicao;
    const de = (id: string | null) => sem(g.find((x) => x.id === id));
    expect(de(abt)).toEqual({ id: abt, horas: 36, militares: 3 }); // ANA, DUDA e EDU
    expect(de(aco)).toEqual({ id: aco, horas: 12, militares: 1 }); // BIA
    expect(de(null)).toEqual({ id: null, horas: 20, militares: 2 }); // CAIO (12) e FABI (8)
    // o Expediente e o Sobreaviso (sem guarnição) não entram em "Sem função": ficam de fora
    expect(g.reduce((s, x) => s + x.horas, 0)).toBe(68);
  });

  it('as guarnições vêm na ordem da meta padrão, depois pelo nome', async () => {
    const p = await ler();
    expect(p.guarnicoes.map((x) => x.nome)).toEqual(['ACO', 'ABT']);
    expect(p.guarnicoes.map((x) => x.ordem)).toEqual([0, 1]);
    // uma guarnição de fora da meta com gente no mês entra depois
    await alocar('ANA', 'JES', `${MES}-20`, { guarnicao: ficha, funcao: motorista });
    expect((await ler()).guarnicoes.map((x) => x.nome)).toEqual(['ACO', 'ABT', 'Fora da meta']);
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2', [militar.ANA, `${MES}-20`]);
  });

  it('a cota conta as horas e as vagas, com as metas do cota_dia, na ordem da prioridade', async () => {
    const p = await ler();
    expect(p.cotas.map((c) => [c.nome, c.quantidade, c.prioridade])).toEqual([['Bioma', 31, 1], ['JES', 62, 2]]);
    const jes = p.cotas.find((c) => c.nome === 'JES')!;
    expect(jes.metas).toEqual([{ data: DIA, minimo: 3 }]);
    expect(jes.servicoId).toBe(servico.JES!.id);
    const dias10 = dia(p, DIA).porCota;
    expect(dias10.find((x) => x.id === jes.id)).toEqual({ id: jes.id, horas: 12, vagas: 1 });
    expect(dias10.find((x) => x.id === p.cotas[0]!.id)).toEqual({ id: p.cotas[0]!.id, horas: 8, vagas: 1 });
    expect(dia(p, `${MES}-11`).porCota).toEqual([]);
  });

  it('o dia sem cota (meta 0 e máximo 0, 6.296) não é meta: fica fora das metas e das vagas do dia', async () => {
    const cotaJes = (await api.banco.query<{ id: string }>('select id from cota where unidade_id = $1 and servico_id = $2 and mes = $3::date', [api.ids.secao, servico.JES!.id, `${MES}-01`])).rows[0]!.id;
    await api.banco.query('insert into cota_dia (cota_id, data, minimo, maximo) values ($1, $2::date, 0, 0)', [cotaJes, `${MES}-12`]);
    try {
      const p = await ler();
      expect(p.cotas.find((c) => c.nome === 'JES')!.metas).toEqual([{ data: DIA, minimo: 3 }]);
      expect(dia(p, `${MES}-12`).porCota).toEqual([]);
    } finally {
      await api.banco.query('delete from cota_dia where cota_id = $1 and data = $2::date', [cotaJes, `${MES}-12`]);
    }
  });

  it('a cota diz as horas de uma cota (a duração do turno)', async () => {
    const p = await ler();
    expect(p.cotas.map((c) => [c.nome, c.horasPorCota])).toEqual([['Bioma', 8], ['JES', 12]]);
  });

  it('com "abaixo=1", as cotas do mesmo serviço somam, e o uso das unidades de baixo entra', async () => {
    const outra = await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: outraSecao, servico_id: servico.JES!.id, quantidade: 10, prioridade: 3 });
    await alocar('HEITOR', 'JES', DIA, { escala: escalaDaOutra });
    const p: PainelDoMes = await (await api.pedir('gestorGb', 'GET', url('?abaixo=1', api.ids.gb))).json();
    const jes = p.cotas.find((c) => c.nome === 'JES')!;
    expect(jes.quantidade).toBe(72);
    expect(dia(p, DIA).porCota.find((x) => x.id === jes.id)).toEqual({ id: jes.id, horas: 24, vagas: 2 });
    await api.banco.query('delete from alocacao where militar_id = $1', [militar.HEITOR]);
    await api.banco.query('delete from cota where id = $1', [outra]);
  });

  it('a cota conta também o que a rodada dos oficiais lançou, como a tela Cotas', async () => {
    await api.banco.query("update escala set distribuicao = 'rodada_de_cotas' where id = $1", [escalaDaOutra]);
    await api.banco.query('insert into cota (mes, unidade_id, servico_id, quantidade, prioridade) values ($1::date, $2, $3, 5, 1)', [`${MES}-01`, outraSecao, servico.JES!.id]);
    await alocar('HEITOR', 'JES', DIA, { escala: escalaDaOutra });
    const p = await ler('', outraSecao);
    expect(dia(p, DIA).porCota).toEqual([{ id: p.cotas[0]!.id, horas: 12, vagas: 1 }]);
    expect(dia(p, DIA).porServico).toEqual([]);
    await api.banco.query('delete from alocacao where militar_id = $1', [militar.HEITOR]);
    await api.banco.query('delete from cota where unidade_id = $1', [outraSecao]);
    await api.banco.query("update escala set distribuicao = 'pre_escala' where id = $1", [escalaDaOutra]);
  });

  it('o acúmulo não dobra as horas nem as vagas', async () => {
    const antes = await ler();
    const id = (await api.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2', [militar.EDU, DIA])).rows[0]!.id;
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: id, guarnicao_id: aco, funcao_id: motorista });
    const depois = await ler();
    expect(dia(depois, DIA)).toEqual(dia(antes, DIA));
    await api.banco.query('delete from alocacao_acumulo where alocacao_id = $1', [id]);
  });

  it('Review Focus 1: o turno das 20h às 08h do último dia conta inteiro nele; o do último dia do mês anterior não entra no dia 1', async () => {
    await alocar('ANA', 'Pronto', '2026-12-31', { letra: 'b' });
    await alocar('BIA', 'Pronto', '2026-11-30', { letra: 'b' });
    const p = await ler();
    expect(doServico(p, `${MES}-31`, 'Pronto')).toEqual({ id: servico.Pronto!.id, horas: 12, militares: 1 });
    expect(doServico(p, `${MES}-01`, 'Pronto')).toBeUndefined();
    await api.banco.query("delete from alocacao where data in ('2026-12-31', '2026-11-30')");
  });

  it('Review Focus 2: na permuta autorizada as horas contam uma vez e os militares são os que fazem', async () => {
    const id = await alocar('ANA', 'Pronto', `${MES}-12`);
    // a autorização da permuta troca o militar da alocação (permutas.ts)
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [id, militar.CAIO]);
    // CAIO (quem faz) e ANA (quem saiu) têm outro serviço no dia: os números dizem qual dos dois o Pronto conta
    await alocar('CAIO', 'JES', `${MES}-12`);
    await alocar('ANA', 'Bioma', `${MES}-12`);
    const p = await ler();
    expect(doServico(p, `${MES}-12`, 'Pronto')).toEqual({ id: servico.Pronto!.id, horas: 12, militares: 1 });
    const quem = (nome: string) => dia(p, `${MES}-12`).porServico.find((x) => x.id === servico[nome]!.id)!.quem;
    expect(quem('Pronto')).toEqual(quem('JES'));
    expect(quem('Pronto')).not.toEqual(quem('Bioma'));
    await api.banco.query('delete from alocacao where data = $1', [`${MES}-12`]);
  });

  it('a alocação removida não conta', async () => {
    const id = await alocar('ANA', 'Pronto', `${MES}-13`);
    expect(doServico(await ler(), `${MES}-13`, 'Pronto')).toBeDefined();
    await api.banco.query('delete from alocacao where id = $1', [id]);
    expect(doServico(await ler(), `${MES}-13`, 'Pronto')).toBeUndefined();
  });

  it('o serviço de um militar da unidade na escala de outra unidade não conta', async () => {
    await alocar('ANA', 'Pronto', `${MES}-14`, { escala: escalaDaOutra });
    const p = await ler();
    expect(dia(p, `${MES}-14`).porServico).toEqual([]);
    // e o de fora da unidade lançado na escala dela conta
    await alocar('HEITOR', 'Pronto', `${MES}-15`);
    expect(doServico(await ler(), `${MES}-15`, 'Pronto')).toEqual({ id: servico.Pronto!.id, horas: 12, militares: 1 });
    await api.banco.query('delete from alocacao where data in ($1, $2)', [`${MES}-14`, `${MES}-15`]);
  });

  it('a escala da rodada dos oficiais fica de fora, como na Grade', async () => {
    await api.banco.query("update escala set distribuicao = 'rodada_de_cotas' where id = $1", [escalaDaOutra]);
    await alocar('HEITOR', 'Pronto', `${MES}-16`, { escala: escalaDaOutra });
    expect(dia(await ler('', outraSecao), `${MES}-16`).porServico).toEqual([]);
    await api.banco.query('delete from alocacao where data = $1', [`${MES}-16`]);
    await api.banco.query("update escala set distribuicao = 'pre_escala' where id = $1", [escalaDaOutra]);
  });

  it('"abaixo=1" soma as unidades de baixo; sem ele, só a unidade', async () => {
    await alocar('HEITOR', 'Pronto', `${MES}-17`, { escala: escalaDaOutra });
    const gb = api.ids.gb;
    const semBaixo: PainelDoMes = await (await api.pedir('gestorGb', 'GET', url('', gb))).json();
    expect(dia(semBaixo, `${MES}-17`).porServico).toEqual([]);
    const comBaixo: PainelDoMes = await (await api.pedir('gestorGb', 'GET', url('?abaixo=1', gb))).json();
    const nomes = (data: string) => dia(comBaixo, data).porServico.map((x) => comBaixo.servicos.find((s) => s.id === x.id)!.nome).sort();
    expect(nomes(DIA)).toEqual(['Bioma', 'Expediente', 'JES', 'Pronto', 'Sobreaviso']);
    expect(dia(comBaixo, `${MES}-17`).porServico).toHaveLength(1);
    await api.banco.query('delete from alocacao where data = $1', [`${MES}-17`]);
  });

  it('o filtro de estado tira as escalas dos outros estados; sem escala (o Expediente) sempre conta', async () => {
    const so = (estados: string) => ler(`?estados=${estados}`);
    expect(doServico(await so('publicada'), DIA, 'Pronto')).toBeUndefined();
    expect(doServico(await so('publicada'), DIA, 'Expediente')!.horas).toBe(6);
    expect(doServico(await so('rascunho'), DIA, 'Pronto')!.horas).toBe(48);
    await inserir(api.banco, 'escala_estado', { escala_id: escala, unidade_id: api.ids.secao, mes: `${MES}-01`, estado: 'publicada' }, 'id');
    expect(doServico(await so('publicada'), DIA, 'Pronto')!.horas).toBe(48);
    expect(doServico(await so('rascunho'), DIA, 'Pronto')).toBeUndefined();
    // a remessada entra junto com a publicada
    await api.banco.query("update escala_estado set estado = 'remessada' where escala_id = $1", [escala]);
    expect(doServico(await so('publicada'), DIA, 'Pronto')!.horas).toBe(48);
    await api.banco.query('delete from escala_estado where escala_id = $1', [escala]);
  });

  it('sem "estados" vêm todos os que a pessoa pode ver, e a resposta diz quais são', async () => {
    const p = await ler();
    expect(p.estadosVisiveis).toEqual([...ESTADOS]);
    expect(doServico(p, DIA, 'Pronto')!.horas).toBe(48);
  });

  it('Review Focus 3: quem não vê o rascunho na Grade não recebe as horas das escalas em rascunho', async () => {
    // o militar comum não passa o guarda da rota; a regra vale também na consulta
    const p = await montarPainelDoMes(api.banco, api.ids.secao, MES, { abaixo: false, estados: ['rascunho'] }, api.usuarios.semPapel);
    expect(p.estadosVisiveis).not.toContain('rascunho');
    expect(doServico(p, DIA, 'Pronto')).toBeUndefined();
    expect(doServico(p, DIA, 'Expediente')!.horas).toBe(6);
  });

  it('quem não lê a Grade recebe 403', async () => {
    expect((await api.pedir('semPapel', 'GET', url())).status).toBe(403);
  });

  it('mês inválido: 400; unidade que não existe: 404', async () => {
    expect((await api.pedir('escalante', 'GET', url('', api.ids.secao, '2026-13'))).status).toBe(400);
    expect((await api.pedir('admin', 'GET', url('', '00000000-0000-0000-0000-000000000000'))).status).toBe(404);
  });

  it('o estado desconhecido no filtro é ignorado', async () => {
    const p = await ler('?estados=publicada,qualquer');
    expect(doServico(p, DIA, 'Pronto')).toBeUndefined();
  });

  it('os feriados do mês vêm da unidade e das de cima', async () => {
    await inserir(api.banco, 'feriado', { unidade_id: api.ids.raiz, data: `${MES}-08`, descricao: 'Fictício' }, 'id');
    await inserir(api.banco, 'feriado', { unidade_id: api.ids.secao, data: `${MES}-24`, descricao: 'Fictício também' }, 'id');
    await inserir(api.banco, 'feriado', { unidade_id: api.ids.secao, data: '2027-01-01', descricao: 'Fora do mês' }, 'id');
    expect((await ler()).feriados).toEqual([{ data: `${MES}-08`, descricao: 'Fictício' }, { data: `${MES}-24`, descricao: 'Fictício também' }]);
  });
});
