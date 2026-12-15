import type { PadroesDoMes } from 'contratos';
import { describe, expect, it } from 'vitest';
import { vagasDescobertas, type LinhaDoPadrao } from '@/lib/vagas-descobertas';

// 6.192: a conta das vagas do mínimo sem ninguém numa equipe, com o que está na janela (ainda não salvo). Dados fictícios.
type Militar = PadroesDoMes['equipes'][number]['militares'][number];
const fn = (funcaoId: string, funcao: string, minimo: number, cnhExigida: string | null = null) => ({ funcaoId, funcao, minimo, maximo: null, cnhExigida });
const GUARNICOES: PadroesDoMes['guarnicoes'] = [
  { guarnicaoId: 'g1', nome: 'Incêndio', sigla: 'ABT', turnos: ['A', 'B'], funcoes: [fn('mot', 'Motorista', 1, 'D'), fn('comb', 'Combatente', 2)] },
  { guarnicaoId: 'g2', nome: 'Resgate', sigla: 'AR', turnos: ['A'], funcoes: [fn('comb', 'Combatente', 1), fn('res', 'Resgatista', 0)] },
];
const mil = (militarId: string, nomeGuerra: string, extra: Partial<Militar> = {}): Militar => ({
  militarId, posto: 'Sd', nomeGuerra, matricula: '100000-0', cnh: [], motorista: false, afastamento: null, afastadoOMesInteiro: false, acumulosQueSairam: [], padrao: null, sugestao: false, avisoCnh: null, avisoGuarnicao: null, ...extra,
});
const EQUIPE = [mil('a', 'ALFA'), mil('b', 'BETO', { cnh: ['D'], motorista: true }), mil('c', 'CAIO'), mil('d', 'DUDA', { afastadoOMesInteiro: true })];
const linhas = (l: Record<string, LinhaDoPadrao>) => new Map(Object.entries(l));
const linha = (g: string, f: string, ...acumulos: [string, string][]): LinhaDoPadrao => ({ g, f, acumulos: acumulos.map(([ag, af]) => ({ g: ag, f: af })) });
const resumo = (l: Record<string, LinhaDoPadrao>) => vagasDescobertas(EQUIPE, GUARNICOES, linhas(l)).map((v) => [v.rotulo, v.faltam, v.podem]);

describe('vagasDescobertas (6.192)', () => {
  it('sem ninguém, traz o mínimo de cada função (o mínimo 0 não entra), com a guarnição só na função que existe em mais de uma', () => {
    expect(resumo({})).toEqual([
      ['Motorista', 1, ['Sd BETO']],
      ['Combatente (Incêndio)', 2, ['Sd ALFA', 'Sd BETO', 'Sd CAIO']],
      ['Combatente (Resgate)', 1, ['Sd ALFA', 'Sd BETO', 'Sd CAIO']],
    ]);
  });

  it('conta a principal e o acúmulo até o mínimo, e quem já está na vaga não aparece em "podem cobrir"', () => {
    expect(resumo({ a: linha('g1', 'comb', ['g2', 'comb']), b: linha('g1', 'mot') })).toEqual([['Combatente (Incêndio)', 1, ['Sd BETO', 'Sd CAIO']]]);
    expect(resumo({ a: linha('g1', 'comb', ['g2', 'comb']), b: linha('g1', 'mot'), c: linha('g1', 'comb') })).toEqual([]);
  });

  it('não conta quem não tem a CNH da vaga nem quem está afastado o mês inteiro', () => {
    const vagas = resumo({ a: linha('g1', 'mot'), d: linha('g2', 'comb') });
    expect(vagas.map((v) => v[0])).toEqual(['Motorista', 'Combatente (Incêndio)', 'Combatente (Resgate)']);
  });

  it('quem já tem 3 acúmulos não aparece em "podem cobrir" (não cabe mais um)', () => {
    const cheio = linha('g2', 'res', ['g2', 'x'], ['g2', 'y'], ['g2', 'z']);
    expect(resumo({ a: cheio }).find((v) => v[0] === 'Combatente (Incêndio)')![2]).toEqual(['Sd BETO', 'Sd CAIO']);
    // com dois, ainda cabe
    expect(resumo({ a: linha('g2', 'res', ['g2', 'x'], ['g2', 'y']) }).find((v) => v[0] === 'Combatente (Incêndio)')![2]).toEqual(['Sd ALFA', 'Sd BETO', 'Sd CAIO']);
  });
});
