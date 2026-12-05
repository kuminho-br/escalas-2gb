// 6.111 (item 119, opção A): a âncora do ciclo. Cenário fictício, dezembro de 2026: a DivOp do 2º GB com a 3ª SB (ciclo padrão de 4), a 4ª SB (ciclo de 3) e a 5ª SB (desligou a Delta);
// a 1ª SB fica fora da DivOp.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MSG_TRAVADO, type AncoraDoCiclo } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { ancoraQueVale } from '../src/escala/ancora-do-ciclo.ts';
import { equipeDoDia1, planejarPreEscala } from '../src/escala/pre-escala.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let divOp: string;
const unidade: Record<string, string> = {};
const equipe: Record<string, string> = {};
let gestorDivOp: Pessoa;
let gestor3: Pessoa;
let auxiliar3: Pessoa;
let escala1: string;

const gravar = (quem: Pessoa, u: string, posicao: number, data = dia(1)) => quem.pedir('PUT', `/api/unidades/${u}/ancora-do-ciclo`, { posicao, data });
const ler = async (quem: Pessoa, u: string) => {
  const r = await quem.pedir('GET', `/api/unidades/${u}/ancora-do-ciclo`);
  expect(r.status).toBe(200);
  return (await r.json()) as AncoraDoCiclo;
};
const vale = (u: string, mes = MES) => ancoraQueVale(api.banco, u, mes);
const erroDe = async (r: Response) => ((await r.json()) as { erro: string }).erro;

beforeAll(async () => {
  api = await montarApi();
  divOp = (await divisoesDoGb(api)).divOp;
  for (const sigla of ['3ª SB', '4ª SB', '5ª SB']) unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: divOp, desde: '2026-11-01' });
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  gestorDivOp = await entrarComo(api, { matricula: '101501-1', nome: 'GDIVOP', nivel: { papel: 'gestor', unidadeId: divOp } });
  gestor3 = await entrarComo(api, { matricula: '101502-2', nome: 'GTRES', nivel: { papel: 'gestor', unidadeId: unidade['3ª SB']! } });
  auxiliar3 = await entrarComo(api, { matricula: '101503-3', nome: 'AUXTRES', nivel: { papel: 'escalante', unidadeId: unidade['3ª SB']! } });
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade['4ª SB']}/parametros`, { chave: 'CICLO_DO_PRONTO_EQUIPES', valor: '3', vigencia: '2026-11' })).status).toBeLessThan(300);
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade['5ª SB']}/equipes/${equipe.Delta}/desligar`, { aPartirDe: '2026-11' })).status).toBe(200);

  // a 1ª SB, fora da DivOp: uma escala com o Pronto e um mês anterior gravado, para a pré-escala "como hoje"
  const pronto = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const a = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', inicio: '08:00', fim: '20:00' });
  escala1 = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala1}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['Alfa', 'Bravo', 'Charlie', 'Delta'].entries()) {
    const m = await inserir(api.banco, 'militar', { matricula: `10151${i}-${i}`, posto_grad_id: sd, nome_guerra: `PRONTO${nome.toUpperCase()}`, antiguidade: i + 1 });
    await inserir(api.banco, 'rastreio', { militar_id: m, unidade_id: api.ids.secao, equipe_id: equipe[nome], jornada: 'pronto', desde: '2026-10-01' });
    // novembro: o dia 27 é da Alfa, 28 da Bravo, 29 da Charlie, 30 da Delta
    await inserir(api.banco, 'alocacao', { militar_id: m, escala_id: escala1, servico_id: pronto, turno_id: a, data: `2026-11-${27 + i}`, origem: 'pre_escala' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('a âncora do ciclo desce da unidade de cima', () => {
  it('sem âncora nenhuma, nada vale e a pré-escala faz como hoje (pelo mês anterior)', async () => {
    expect(await vale(api.ids.secao)).toBeNull();
    expect(await vale(unidade['3ª SB']!)).toBeNull();
    expect(await equipeDoDia1(api.banco, api.ids.secao, MES)).toEqual({ equipeId: equipe.Alfa, motivo: '' });
    expect(await ler(gestor3, unidade['3ª SB']!)).toMatchObject({ propria: null, vale: null, cicloDiferente: false });
  });

  it('o gestor da DivOp marca "Alfa trabalha em 01/12" e a 3ª SB passa a segui-la', async () => {
    const antes = await planejarPreEscala(api.banco, escala1, MES, null, api.ids.secao);
    expect((await gravar(gestorDivOp, divOp, 1)).status).toBe(200);
    expect(await vale(unidade['3ª SB']!)).toEqual({ posicao: 1, data: dia(1), deUnidade: divOp });
    expect(await ler(gestor3, unidade['3ª SB']!)).toMatchObject({ propria: null, cicloDiferente: false, vale: { posicao: 1, data: dia(1), unidadeId: divOp, unidade: 'DivOp', equipe: 'Alfa' } });
    expect(await equipeDoDia1(api.banco, unidade['3ª SB']!, MES)).toEqual({ equipeId: equipe.Alfa, motivo: '' });
    // quem está fora da DivOp não sente: a prévia da 1ª SB é a mesma de antes
    expect(await vale(api.ids.secao)).toBeNull();
    expect(await planejarPreEscala(api.banco, escala1, MES, null, api.ids.secao)).toEqual(antes);
  });

  it('a seção com ciclo de 3 não usa a âncora de cima e pede a sua; a que desligou uma equipe também (Review Focus 3)', async () => {
    for (const u of ['4ª SB', '5ª SB']) {
      expect(await vale(unidade[u]!), u).toEqual({ cicloDiferente: true });
      expect(await ler(gestorDivOp, unidade[u]!), u).toMatchObject({ vale: null, cicloDiferente: true });
    }
    expect(await equipeDoDia1(api.banco, unidade['4ª SB']!, MES)).toMatchObject({ equipeId: null });
  });

  it('a âncora própria vence a de cima, e a mais nova é a que vale', async () => {
    expect((await gravar(gestor3, unidade['3ª SB']!, 4)).status).toBe(200);
    expect((await gravar(gestor3, unidade['3ª SB']!, 2)).status).toBe(200);
    expect(await vale(unidade['3ª SB']!)).toEqual({ posicao: 2, data: dia(1), deUnidade: unidade['3ª SB'] });
    expect(await ler(gestor3, unidade['3ª SB']!)).toMatchObject({ propria: { posicao: 2, data: dia(1) }, vale: { unidadeId: unidade['3ª SB'], equipe: 'Bravo' } });
    expect(await equipeDoDia1(api.banco, unidade['3ª SB']!, MES)).toEqual({ equipeId: equipe.Bravo, motivo: '' });
    // a 4ª SB marca a dela, no ciclo de 3
    expect((await gravar(gestorDivOp, unidade['4ª SB']!, 3, '2026-11-30')).status).toBe(200);
    expect(await equipeDoDia1(api.banco, unidade['4ª SB']!, MES)).toEqual({ equipeId: equipe.Alfa, motivo: '' });
  });

  it('com a trava de equipes da DivOp, a seção não grava a sua, e a guardada não vale enquanto a trava estiver', async () => {
    expect((await gestorDivOp.pedir('POST', `/api/unidades/${divOp}/travas`, { assunto: 'equipes' })).status).toBe(201);
    const r = await gravar(gestor3, unidade['3ª SB']!, 4);
    expect(r.status).toBe(409);
    expect(await erroDe(r)).toBe(MSG_TRAVADO('DivOp'));
    expect(await vale(unidade['3ª SB']!)).toEqual({ posicao: 1, data: dia(1), deUnidade: divOp });
    // a 4ª SB, de ciclo diferente, fica com a dela: a de cima não serve para ela
    expect(await vale(unidade['4ª SB']!)).toMatchObject({ posicao: 3, deUnidade: unidade['4ª SB'] });
    expect((await gestorDivOp.pedir('DELETE', `/api/unidades/${divOp}/travas/equipes`)).status).toBe(200);
    expect(await vale(unidade['3ª SB']!)).toMatchObject({ posicao: 2, deUnidade: unidade['3ª SB'] });
  });

  it('só o gestor marca; a posição precisa ter equipe no ciclo da unidade', async () => {
    expect((await gravar(auxiliar3, unidade['3ª SB']!, 1)).status).toBe(403);
    for (const [u, p] of [['4ª SB', 4], ['5ª SB', 4]] as const) {
      const r = await gravar(gestorDivOp, unidade[u]!, p);
      expect(r.status, u).toBe(400);
      expect(await erroDe(r)).toBe('Não há equipe nesta posição do ciclo.');
    }
    expect((await gestor3.pedir('PUT', `/api/unidades/${unidade['3ª SB']}/ancora-do-ciclo`, { posicao: 1, data: '1/12' })).status).toBe(400);
  });

  it('a âncora marcada num ciclo de outro tamanho deixa de valer quando o ciclo muda', async () => {
    expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade['4ª SB']}/parametros`, { chave: 'CICLO_DO_PRONTO_EQUIPES', valor: '4', vigencia: '2027-01' })).status).toBeLessThan(300);
    expect(await vale(unidade['4ª SB']!, '2026-12')).toMatchObject({ posicao: 3 });
    // em janeiro o ciclo volta a ser o da DivOp: a antiga da 4ª SB (de 3) não serve, e a de cima passa a valer
    expect(await vale(unidade['4ª SB']!, '2027-01')).toEqual({ posicao: 1, data: dia(1), deUnidade: divOp });
  });

  // o CI do #442: com o relógio parado dos testes, duas âncoras saem com a mesma `definida_em`, e o desempate pelo id (aleatório) escolhia qualquer uma
  it('com a mesma hora, a mais nova é a gravada por último, e não a de maior id', async () => {
    const hora = '2026-12-01T12:00:00Z';
    for (const [id, posicao] of [['ffffffff-ffff-4fff-8fff-ffffffffffff', 1], ['00000000-0000-4000-8000-000000000000', 3]] as const) {
      await inserir(api.banco, 'ancora_do_ciclo', { id, unidade_id: unidade['5ª SB'], posicao, data: dia(1), definida_em: hora });
    }
    expect(await vale(unidade['5ª SB']!)).toEqual({ posicao: 3, data: dia(1), deUnidade: unidade['5ª SB'] });
    expect((await ler(gestorDivOp, unidade['5ª SB']!)).propria).toEqual({ posicao: 3, data: dia(1) });
  });

  it('a migração roda de novo sem erro', async () => {
    await api.banco.exec(readFileSync(join(PASTA_MIGRACOES, '0077_ancora_do_ciclo.sql'), 'utf8'));
  });
});
