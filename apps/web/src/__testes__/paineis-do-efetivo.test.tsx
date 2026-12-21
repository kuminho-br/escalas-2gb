import type { GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { describe, expect, it } from 'vitest';
import { arrumarPaineis, colunasDaGrade, larguraQuePrecisa } from '@/lib/paineis-do-efetivo';

// 6.281 (item 242): a arrumação dos painéis do Efetivo do dia pela largura. Janela das 00h às 08h do dia seguinte (1920 min). Nomes fictícios.
const J = { inicio: 0, fim: 1920 };
const aloc = (extra: object = {}) => ({ alocacaoId: 'a', escalaId: 'e1', acumuloId: null, inicio: '00:00', fim: '00:00', acumulaCom: [], ...extra });
const ocupado = (inicio: number, fim: number, alocacoes = [aloc()]): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${inicio}`, posto: 'Sd', nomeGuerra: 'ALFA', matricula: '100001-1', servico: { id: 's', nome: 'Pronto', cor: '#456789' }, motorista: false, cnh: [], acumulo: false, alocacoes },
});
const apagadoDeAmanha = (inicio: number, fim: number) => ocupado(inicio, fim, [aloc({ vaiParaODia: '2026-12-20' })]);
const vaga = (inicio: number, fim: number, opcional?: 'vaga' | 'linha'): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes: [], ...(opcional ? { opcional } : {}) });
const g = (trechos: TrechoNoEfetivo[], guarnicaoId = 'g'): GuarnicaoNoEfetivo => ({
  guarnicaoId, nome: guarnicaoId, viatura: null, ordem: 1, ativada: true, horarios: [], faltas: [], alocados: 0,
  funcoes: [{ funcaoId: 'f', funcao: 'Motorista', minimo: 1, cnhExigida: null, linhas: [trechos] }],
});

describe('colunasDaGrade', () => {
  it('quantas colunas de 420 px (com vão de 16) cabem; uma só na tela estreita ou sem espaço', () => {
    expect(colunasDaGrade(1408, false)).toBe(3);
    expect(colunasDaGrade(1888, false)).toBe(4);
    expect(colunasDaGrade(900, false)).toBe(2);
    expect(colunasDaGrade(600, true)).toBe(1);
    expect(colunasDaGrade(300, false)).toBe(1);
  });
});

describe('larguraQuePrecisa', () => {
  it('a placa de 118 px no trecho mais curto, em proporção à janela, mais o rótulo e a moldura', () => {
    // ocupado das 04h às 08h (1440 a 1680 = 240 min): 118 × 1920 / 240 = 944; + 108 + 30
    expect(larguraQuePrecisa(g([ocupado(1440, 1680)]), J, false)).toBe(1082);
    // na tela estreita o rótulo vai em cima da barra: fora da conta
    expect(larguraQuePrecisa(g([ocupado(1440, 1680)]), J, true)).toBe(974);
  });
  it('a placa apagada usa 80 px e a vaga, 56 px', () => {
    expect(larguraQuePrecisa(g([apagadoDeAmanha(1440, 1920)]), J, false)).toBe(Math.ceil((80 * 1920) / 480 + 138));
    expect(larguraQuePrecisa(g([vaga(0, 480)]), J, false)).toBe(Math.ceil((56 * 1920) / 480 + 138));
  });
  it('a linha fina da função sem limite não conta', () => {
    expect(larguraQuePrecisa(g([vaga(0, 60, 'linha')]), J, false)).toBe(138);
  });
  it('vale o trecho mais estreito de toda a guarnição', () => {
    expect(larguraQuePrecisa(g([ocupado(0, 1440), ocupado(1440, 1920)]), J, false)).toBe(Math.ceil((118 * 1920) / 480 + 138));
  });
});

describe('arrumarPaineis', () => {
  const curto = g([ocupado(1440, 1680)], 'curto');
  const largo = g([ocupado(480, 1920)], 'largo');
  it('o menor número de colunas em que cabe; rola só quando nem todas bastam', () => {
    const a = arrumarPaineis([largo, curto], J, 1408, false)!;
    expect(a.colunas).toBe(3);
    expect(a.paineis.get('largo')).toMatchObject({ span: 1, rola: false });
    expect(a.paineis.get('curto')).toMatchObject({ span: 3, rola: false });
    const b = arrumarPaineis([curto], J, 900, false)!;
    expect(b.paineis.get('curto')).toEqual({ span: 2, rola: true, precisa: 1082 });
  });
  it('a placa de 1 hora (08h a 08h) precisa de 2970 px: ocupa tudo e rola, mesmo em 1888 px', () => {
    const umaHora = g([ocupado(0, 60)], 'um');
    const r = arrumarPaineis([umaHora], J, 1888, false)!;
    expect(r.paineis.get('um')).toMatchObject({ span: 4, rola: true });
  });
  it('sem largura medida ou sem janela, não arruma', () => {
    expect(arrumarPaineis([], J, null, false)).toBeNull();
    expect(arrumarPaineis([], null, 1408, false)).toBeNull();
  });
});
