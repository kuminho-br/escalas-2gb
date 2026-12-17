// 6.252: o modo Funções do Painel do mês. Cenário fictício, dezembro de 2026: o Pronto (A 08–20, B 20–08), o JES (PJES) e o Expediente (fora das guarnições), com a ABT (Motorista e Chefe) e a ACO
// (só Motorista). Nada de dado real.
import type { DiaDoPainel, PainelDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { montarPainelDoMes } from '../src/painel-do-mes/painel.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje();

let api: ApiDeTeste;
let outraSecao: string;
let escala: string;
let abt: string;
let aco: string;
let motorista: string;
let chefe: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const DIA = `${MES}-10`;

const ler = async (mes = MES, extra = ''): Promise<PainelDoMes> => {
  const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/painel-do-mes/${mes}${extra}`);
  expect(r.status).toBe(200);
  return r.json();
};
const dia = (p: PainelDoMes, data: string): DiaDoPainel => p.dias.find((d) => d.data === data)!;
const sem = <T extends { quem?: number[] }>(x: T | undefined) => {
  if (!x) return x;
  const { quem: _quem, ...resto } = x;
  return resto;
};
/** A parte do dia de uma função numa guarnição (`null` é "Sem função" / "sem guarnição"). */
const parte = (d: DiaDoPainel, guarnicaoId: string | null, funcaoId: string | null) => sem(d.porFuncao.find((x) => x.guarnicaoId === guarnicaoId && x.funcaoId === funcaoId));

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const criarMilitar = async (nome: string, n: number) => {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula: `10150${n}-${n}`, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [] });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-11-01' });
  militar[nome] = id;
};
type Extra = { escala?: string | null; guarnicao?: string; funcao?: string; letra?: 'a' | 'b'; unidade?: string };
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
  chefe = await inserir(api.banco, 'funcao', { unidade_id: sec, nome: 'Chefe' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Expediente', 'ordinario', [['A', '08:00', '14:00']]);
  const criarGuarnicao = async (nome: string, funcoes: string[]) => {
    const r = await api.pedir('escalante', 'POST', `/api/unidades/${sec}/guarnicoes`, {
      nome, vigencia: MES, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: funcoes.map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 1, cnhExigida: null })) },
    });
    return (await r.json()).id as string;
  };
  abt = await criarGuarnicao('ABT', [motorista, chefe]);
  aco = await criarGuarnicao('ACO', [motorista]);
  const versao = await inserir(api.banco, 'meta_padrao_versao', { unidade_id: sec, desde: '2026-11-01' });
  await inserir(api.banco, 'meta_padrao_item', { versao_id: versao, guarnicao_id: aco, ordem: 1 });
  await inserir(api.banco, 'meta_padrao_item', { versao_id: versao, guarnicao_id: abt, ordem: 2 });
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${sec}/escalas`, { nome: 'Ordinário' })).json()).id;
  let ordem = 0;
  for (const n of ['Pronto', 'JES']) await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico[n]!.id, ordem: ++ordem }, 'escala_id');
  for (const [i, n] of ['ANA', 'BIA', 'CAIO', 'DUDA', 'EDU', 'FABI', 'GIL'].entries()) await criarMilitar(n, i + 1);

  // dia 10: Pronto A: ANA motorista da ABT, BIA chefe da ABT, CAIO motorista da ACO, DUDA na ABT sem função; Pronto B: EDU motorista da ABT (20h–08h); JES: FABI motorista da ACO;
  // FABI no Pronto sem guarnição nem função; Expediente: GIL (fora da conta)
  await alocar('ANA', 'Pronto', DIA, { guarnicao: abt, funcao: motorista });
  await alocar('BIA', 'Pronto', DIA, { guarnicao: abt, funcao: chefe });
  await alocar('CAIO', 'Pronto', DIA, { guarnicao: aco, funcao: motorista });
  await alocar('DUDA', 'Pronto', DIA, { guarnicao: abt });
  await alocar('EDU', 'Pronto', DIA, { letra: 'b', guarnicao: abt, funcao: motorista });
  await alocar('FABI', 'JES', DIA, { guarnicao: aco, funcao: motorista });
  await alocar('FABI', 'Pronto', `${MES}-11`);
  await alocar('GIL', 'Expediente', DIA, { escala: null, unidade: sec });
});
afterAll(async () => {
  await api.fechar();
});

describe('o Painel do mês por função (6.252)', () => {
  it('traz as horas de cada função dentro de cada guarnição, no dia', async () => {
    const d = dia(await ler(), DIA);
    expect(parte(d, abt, motorista)).toEqual({ guarnicaoId: abt, funcaoId: motorista, horas: 24, militares: 2 }); // ANA (12) e EDU (12, turno B)
    expect(parte(d, abt, chefe)).toEqual({ guarnicaoId: abt, funcaoId: chefe, horas: 12, militares: 1 });
    expect(parte(d, aco, motorista)).toEqual({ guarnicaoId: aco, funcaoId: motorista, horas: 24, militares: 2 }); // CAIO (Pronto) e FABI (JES)
  });

  it('a função em duas guarnições vem uma parte por guarnição, com os mesmos números de militar para somar sem repetir', async () => {
    const p = await ler();
    const d = dia(p, DIA);
    const doMotorista = d.porFuncao.filter((x) => x.funcaoId === motorista);
    expect(doMotorista.map((x) => x.guarnicaoId).sort()).toEqual([abt, aco].sort());
    const todos = doMotorista.flatMap((x) => x.quem);
    expect(new Set(todos).size).toBe(4);
    // a lista das funções diz em que guarnições cada uma existe: o Motorista nas duas, o Chefe só na ABT
    expect(p.funcoes.find((f) => f.id === motorista)!.guarnicaoIds.sort()).toEqual([abt, aco].sort());
    expect(p.funcoes.find((f) => f.id === chefe)!.guarnicaoIds).toEqual([abt]);
  });

  it('quem tem guarnição e não tem função, e quem não tem nenhuma das duas, é "Sem função"', async () => {
    const p = await ler();
    expect(parte(dia(p, DIA), abt, null)).toEqual({ guarnicaoId: abt, funcaoId: null, horas: 12, militares: 1 }); // DUDA
    expect(parte(dia(p, `${MES}-11`), null, null)).toEqual({ guarnicaoId: null, funcaoId: null, horas: 12, militares: 1 }); // FABI no Pronto, sem nada
    expect(p.funcoes.at(-1)).toEqual({ id: null, nome: 'Sem função', ordem: p.funcoes.length - 1, guarnicaoIds: [] });
  });

  it('o Expediente fica de fora; as horas por função fecham com as horas por guarnição', async () => {
    const p = await ler();
    const d = dia(p, DIA);
    const somaDasFuncoes = d.porFuncao.reduce((s, x) => s + x.horas, 0);
    expect(somaDasFuncoes).toBe(d.porGuarnicao.reduce((s, x) => s + x.horas, 0));
    expect(somaDasFuncoes).toBe(72); // 12 + 12 + 12 + 12 + 12 + 12: sem as 6 h do Expediente
    // por guarnição também: a ABT tem as horas das suas funções somadas
    const daAbt = d.porFuncao.filter((x) => x.guarnicaoId === abt).reduce((s, x) => s + x.horas, 0);
    expect(daAbt).toBe(d.porGuarnicao.find((x) => x.id === abt)!.horas);
  });

  it('o turno que passa da meia-noite conta no dia em que começa, como nas guarnições', async () => {
    const d = dia(await ler(), DIA);
    // EDU: Pronto B (20h–08h) no dia 10: 12 h no dia 10, e nada no dia 11
    expect(d.porFuncao.find((x) => x.funcaoId === motorista && x.guarnicaoId === abt)!.horas).toBe(24);
    expect(dia(await ler(), `${MES}-11`).porFuncao.find((x) => x.funcaoId === motorista)).toBeUndefined();
  });

  it('a lista das funções vem em ordem, com "Sem função" no fim, e traz também as da composição que ninguém ocupou', async () => {
    const p = await ler();
    expect(p.funcoes.map((f) => f.nome)).toEqual(['Chefe', 'Motorista', 'Sem função']);
    expect(p.funcoes.map((f) => f.ordem)).toEqual([0, 1, 2]);
    // um mês sem nenhuma escalação: as funções continuam (a composição vale), e nenhum dia tem parte
    const vazio = await ler('2027-01');
    expect(vazio.funcoes.map((f) => f.nome)).toEqual(['Chefe', 'Motorista', 'Sem função']);
    expect(vazio.dias.every((x) => x.porFuncao.length === 0)).toBe(true);
  });

  it('a função de mesmo nome em unidades diferentes soma numa só, com as subordinadas', async () => {
    const motoristaDaOutra = await inserir(api.banco, 'funcao', { unidade_id: outraSecao, nome: 'Motorista' });
    const escalaDaOutra = (await (await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/escalas`, { nome: 'Ordinário da 2ª' })).json()).id as string;
    await inserir(api.banco, 'escala_servico', { escala_id: escalaDaOutra, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    militar.HEITOR = await inserir(api.banco, 'militar', { matricula: '101508-8', posto_grad_id: sd, nome_guerra: 'HEITOR', motorista: false, cnh: [] });
    await inserir(api.banco, 'rastreio', { militar_id: militar.HEITOR, unidade_id: outraSecao, jornada: 'pronto', desde: '2026-11-01' });
    await alocar('HEITOR', 'Pronto', DIA, { escala: escalaDaOutra, guarnicao: aco, funcao: motoristaDaOutra });
    const r = await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/painel-do-mes/${MES}?abaixo=1`);
    const p: PainelDoMes = await r.json();
    expect(p.funcoes.filter((f) => f.nome === 'Motorista')).toHaveLength(1);
    const unico = p.funcoes.find((f) => f.nome === 'Motorista')!;
    const naAco = dia(p, DIA).porFuncao.find((x) => x.funcaoId === unico.id && x.guarnicaoId === p.guarnicoes.find((g) => g.nome === 'ACO')!.id)!;
    expect(naAco.militares).toBe(3); // CAIO, FABI e HEITOR
    await api.banco.query('delete from alocacao where militar_id = $1', [militar.HEITOR]);
  });

  it('o tráfego: o painel por função lê o mesmo número de consultas que o de antes (a composição vem junto do nome das guarnições)', async () => {
    const m = await noPedido(() => montarPainelDoMes(api.banco, api.ids.secao, MES, { abaixo: false, estados: ['rascunho', 'previa', 'publicada', 'retificada'] }, api.usuarios.admin));
    expect(m.resultado.funcoes.length).toBeGreaterThan(0);
    // a medida deste cenário: antes 9 consultas, 15 linhas e 1.838 bytes; agora o nome das guarnições traz a composição na mesma consulta
    expect(m.medida.consultas).toBe(9);
    expect(m.medida.linhas).toBeLessThanOrEqual(30);
    expect(m.medida.bytesLidos).toBeLessThanOrEqual(3500);
  });
});
