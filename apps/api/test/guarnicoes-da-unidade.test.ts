import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { guarnicaoDaVaga, guarnicaoPadrao, guarnicoesDaUnidade, MSG_ESCOLHA_A_GUARNICAO } from '../src/cadastros/guarnicoes-da-unidade.ts';
import { Recusa } from '../src/escala/recusa.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 9.1.2: o cadastro das guarnições de um modelo numa unidade: a padrão (a única ativa, ou a criada com o nome do modelo), a escolhida, a conferência e o renomear do modelo. Dados fictícios.
let banco: Banco;
let gb: string;
let sb1: string;
let sb2: string;
let abs: string;
let absAdaptada: string;
let abt: string;

beforeAll(async () => {
  banco = await bancoDeTeste();
  gb = (await banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
  sb1 = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  const tipo = (await banco.query<{ tipo: string }>('select tipo from unidade where id = $1', [sb1])).rows[0]!.tipo;
  sb2 = await inserir(banco, 'unidade', { tipo, sigla: '2ª SB GU', nome: 'Seção fictícia GU', mae_id: gb, desde: '2026-11-01' });
  abs = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABS GU' });
  absAdaptada = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABS GU adaptada', adapta_id: abs, adaptacao_desde: '2027-01-01' });
  abt = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABT GU' });
});
afterAll(async () => {
  await banco.fechar();
});

const nome = async (id: string) => (await banco.query<{ nome: string }>('select nome from guarnicao where id = $1', [id])).rows[0]!.nome;

describe('a guarnição padrão do modelo na unidade', () => {
  it('sem nenhuma, cria a do nome do modelo; com uma só, devolve sempre a mesma; a adaptação cai na guarnição do modelo de origem', async () => {
    const primeira = await guarnicaoPadrao(banco, abs, sb1);
    expect(await nome(primeira)).toBe('ABS GU');
    expect(await guarnicaoPadrao(banco, abs, sb1)).toBe(primeira);
    expect(await guarnicaoPadrao(banco, absAdaptada, sb1)).toBe(primeira);
    // é da unidade que a põe na rua, e não da unidade do modelo
    expect((await banco.query<{ unidade_id: string; modelo_id: string }>('select unidade_id, modelo_id from guarnicao where id = $1', [primeira])).rows[0]).toEqual({ unidade_id: sb1, modelo_id: abs });
    // outra unidade, outra guarnição
    const daSb2 = await guarnicaoPadrao(banco, abs, sb2);
    expect(daSb2).not.toBe(primeira);
  });

  it('com mais de uma ativa, recusa com a frase de escolher; a escolhida vale; desativando uma, a outra volta a ser a padrão', async () => {
    const sede = await guarnicaoPadrao(banco, abt, sb1);
    const qcg = await inserir(banco, 'guarnicao', { modelo_id: abt, unidade_id: sb1, nome: 'ABT - QCG' });
    await expect(guarnicaoPadrao(banco, abt, sb1)).rejects.toThrow(MSG_ESCOLHA_A_GUARNICAO);
    await expect(guarnicaoPadrao(banco, abt, sb1)).rejects.toBeInstanceOf(Recusa);
    expect(await guarnicaoDaVaga(banco, abt, sb1, qcg)).toBe(qcg);
    await banco.query('update guarnicao set ativa = false where id = $1', [sede]);
    expect(await guarnicaoPadrao(banco, abt, sb1)).toBe(qcg);
    await banco.query('update guarnicao set ativa = true where id = $1', [sede]);
    await banco.query('delete from guarnicao where id = $1', [qcg]);
  });

  it('o nome do modelo tomado por uma guarnição desativada: a nova leva o próximo número, e a seguinte o outro', async () => {
    const modelo = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'APH GU' });
    const primeira = await guarnicaoPadrao(banco, modelo, sb1);
    await banco.query('update guarnicao set ativa = false where id = $1', [primeira]);
    const segunda = await guarnicaoPadrao(banco, modelo, sb1);
    expect(await nome(segunda)).toBe('APH GU 2');
    await banco.query('update guarnicao set ativa = false where id = $1', [segunda]);
    expect(await nome(await guarnicaoPadrao(banco, modelo, sb1))).toBe('APH GU 3');
  });
});

describe('a guarnição de uma vaga que se grava', () => {
  it('sem modelo não há guarnição; sem guarnição dada, vale a padrão', async () => {
    expect(await guarnicaoDaVaga(banco, null, sb1)).toBeNull();
    expect(await guarnicaoDaVaga(banco, null, sb1, null)).toBeNull();
    expect(await guarnicaoDaVaga(banco, abs, sb1)).toBe(await guarnicaoPadrao(banco, abs, sb1));
  });

  it('a dada é conferida: tem de ser do modelo (ou de uma adaptação dele), da unidade e estar ativa', async () => {
    const daAbs = await guarnicaoPadrao(banco, abs, sb1);
    expect(await guarnicaoDaVaga(banco, absAdaptada, sb1, daAbs)).toBe(daAbs);
    await expect(guarnicaoDaVaga(banco, abt, sb1, daAbs)).rejects.toThrow('Esta guarnição não é deste modelo.');
    await expect(guarnicaoDaVaga(banco, abs, sb1, '00000000-0000-4000-8000-000000000000')).rejects.toThrow('Esta guarnição não é deste modelo.');
    await expect(guarnicaoDaVaga(banco, abs, sb2, daAbs)).rejects.toThrow('Esta guarnição é de outra unidade.');
    const outra = await inserir(banco, 'guarnicao', { modelo_id: abs, unidade_id: sb1, nome: 'ABS GU desativada', ativa: false });
    await expect(guarnicaoDaVaga(banco, abs, sb1, outra)).rejects.toThrow('Esta guarnição está desativada.');
    await banco.query('delete from guarnicao where id = $1', [outra]);
  });
});

describe('as guarnições da unidade', () => {
  it('lista as da unidade, na ordem em que nasceram, com a situação; o filtro por modelo é pelo modelo de origem', async () => {
    const modelo = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ACO GU' });
    const sede = await guarnicaoPadrao(banco, modelo, sb2);
    const qcg = await inserir(banco, 'guarnicao', { modelo_id: modelo, unidade_id: sb2, nome: 'ACO - QCG', ativa: false });
    expect(await guarnicoesDaUnidade(banco, sb2, [modelo])).toEqual([
      { id: sede, modeloId: modelo, nome: 'ACO GU', ativa: true },
      { id: qcg, modeloId: modelo, nome: 'ACO - QCG', ativa: false },
    ]);
    const todas = await guarnicoesDaUnidade(banco, sb2);
    expect(todas.map((g) => g.id)).toEqual(expect.arrayContaining([sede, qcg]));
    expect(await guarnicoesDaUnidade(banco, sb2, [abt])).toEqual([]);
  });
});

describe('renomear o modelo (G8)', () => {
  it('as guarnições de nome automático mudam junto; a que o usuário nomeou fica', async () => {
    const modelo = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABSL GU' });
    const primeira = await guarnicaoPadrao(banco, modelo, sb1);
    const segunda = await inserir(banco, 'guarnicao', { modelo_id: modelo, unidade_id: sb1, nome: 'ABSL GU 2' });
    const doUsuario = await inserir(banco, 'guarnicao', { modelo_id: modelo, unidade_id: sb1, nome: 'ABSL - SEDE' });
    await banco.query("update modelo_guarnicao set nome = 'ABSL GU novo' where id = $1", [modelo]);
    expect([await nome(primeira), await nome(segunda), await nome(doUsuario)]).toEqual(['ABSL GU novo', 'ABSL GU novo 2', 'ABSL - SEDE']);
  });
});
