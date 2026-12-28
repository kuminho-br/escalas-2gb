import { describe, expect, it } from 'vitest';
import { motoristasDoDia, resumoDaCnh, SEM_CNH, type GuarnicaoNaCorporacao, type LinhaDaFuncaoNaCorporacao, type TurnoNaCorporacao } from '../src/index.ts';

// 6.266: a lista "Motoristas do dia" sai do efetivo que a tela e o PDF já montam. Nomes e matrículas fictícios.
const PRONTO = { nome: 'Pronto', cor: '#2F8F5B' };
const ocupada = (funcao: string, nomeGuerra: string, extra: { cnh?: string[] | null; ordemDoPosto?: number; antiguidade?: number | null; motorista?: boolean; saiu?: string } = {}): LinhaDaFuncaoNaCorporacao => ({
  funcao, vaga: false, posto: 'SD', nomeGuerra, matricula: `10${nomeGuerra.length}000-1`, servico: PRONTO,
  ...(extra.saiu ? { saiu: { posto: 'CB', nomeGuerra: extra.saiu, matricula: '109999-9' } } : {}),
  ...(extra.motorista === false ? {} : { motorista: { cnh: extra.cnh ?? ['B', 'C', 'D'], ordemDoPosto: extra.ordemDoPosto ?? 1, antiguidade: extra.antiguidade ?? null } }),
});
const guarnicao = (nome: string, linhas: LinhaDaFuncaoNaCorporacao[]): GuarnicaoNaCorporacao => ({
  guarnicaoId: `g-${nome}`, nome, descricao: null, viatura: null, ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' }, linhas,
});
const turno = (letra: string, inicio: string, fim: string, desde: number, guarnicoes: GuarnicaoNaCorporacao[]): TurnoNaCorporacao => ({ letra, inicio, fim, fimNoDiaSeguinte: fim <= inicio, desde, guarnicoes });

describe('motoristasDoDia', () => {
  it('só quem é do quadro de motoristas: o que não é e a vaga ficam de fora', () => {
    const t = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Motorista', 'ALFA'), ocupada('Combatente', 'BRAVO', { motorista: false }), { funcao: 'Chefe', vaga: true }])]);
    const lista = motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [t] }]);
    expect(lista).toEqual([{ horario: '8h às 20h', desde: 0, militar: 'SD ALFA', matricula: '104000-1', cnh: 'D', guarnicao: 'ABT-01', funcao: 'Motorista', sb: '1ª SB' }]);
  });

  it('uma linha por serviço: quem tem dois serviços no dia aparece duas vezes, cada um no seu horário', () => {
    const a = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Motorista', 'ALFA')])]);
    const b = turno('B', '20:00', '08:00', 720, [guarnicao('ASU-02', [ocupada('Combatente', 'ALFA')])]);
    const lista = motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [a, b] }]);
    expect(lista.map((l) => [l.horario, l.guarnicao, l.funcao])).toEqual([['8h às 20h', 'ABT-01', 'Motorista'], ['20h às 8h', 'ASU-02', 'Combatente']]);
  });

  it('a ordem é pelo início do serviço: o turno que começa antes das 08h (desde negativo) vem antes', () => {
    const noite = turno('C', '22:00', '08:00', -120, [guarnicao('ABT-01', [ocupada('Motorista', 'NOITE')])]);
    const dia = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-02', [ocupada('Motorista', 'DIA')])]);
    expect(motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [dia, noite] }]).map((l) => l.militar)).toEqual(['SD NOITE', 'SD DIA']);
  });

  it('o empate de horário se desfaz pela antiguidade: o posto mais alto, depois a antiguidade, depois o nome', () => {
    const t = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [
      ocupada('Motorista', 'ZEBRA', { ordemDoPosto: 1, antiguidade: 5 }),
      ocupada('Auxiliar', 'MOURA', { ordemDoPosto: 2, antiguidade: 9 }),
      ocupada('Reserva', 'ALVES', { ordemDoPosto: 1, antiguidade: 5 }),
      ocupada('Apoio', 'CRUZ', { ordemDoPosto: 1, antiguidade: 2 }),
    ])]);
    expect(motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [t] }]).map((l) => l.militar)).toEqual(['SD MOURA', 'SD CRUZ', 'SD ALVES', 'SD ZEBRA']);
  });

  it('quem saiu por permuta não entra: entra quem está na linha agora', () => {
    const t = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Motorista', 'NOVO', { saiu: 'ANTIGO' })])]);
    const lista = motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [t] }]);
    expect(lista.map((l) => l.militar)).toEqual(['SD NOVO']);
  });

  it('o mesmo militar em duas unidades, um serviço em cada, é duas linhas, cada uma com a sua SB', () => {
    const a = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Motorista', 'ALFA')])]);
    const b = turno('B', '20:00', '08:00', 720, [guarnicao('ABT-09', [ocupada('Motorista', 'ALFA')])]);
    const lista = motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [a] }, { unidadeSigla: '3ª SB', turnos: [b] }]);
    expect(lista.map((l) => [l.militar, l.sb])).toEqual([['SD ALFA', '1ª SB'], ['SD ALFA', '3ª SB']]);
  });

  it('o motorista sem nenhuma CNH cadastrada mostra "—", e a CNH sai resumida, mesmo com as letras fora de ordem', () => {
    const t = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Motorista', 'SEM', { cnh: [] }), ocupada('Auxiliar', 'DESORDEM', { cnh: ['D', 'B', 'C'] })])]);
    const lista = motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [t] }]);
    expect(lista.find((l) => l.militar === 'SD SEM')!.cnh).toBe(SEM_CNH);
    expect(lista.find((l) => l.militar === 'SD DESORDEM')!.cnh).toBe('D');
  });

  it('sem motorista nenhum, a lista é vazia', () => {
    const t = turno('A', '08:00', '20:00', 0, [guarnicao('ABT-01', [ocupada('Combatente', 'BRAVO', { motorista: false })])]);
    expect(motoristasDoDia([{ unidadeSigla: '1ª SB', turnos: [t] }])).toEqual([]);
    expect(motoristasDoDia([])).toEqual([]);
  });
});

describe('resumoDaCnh (6.278)', () => {
  it.each([
    [['A', 'B'], 'AB'], [['A', 'B', 'C'], 'AC'], [['A', 'B', 'C', 'D'], 'AD'], [['A', 'B', 'C', 'D', 'E'], 'AE'],
    [['A'], 'A'], [['B'], 'B'], [['B', 'C'], 'C'], [['B', 'C', 'D'], 'D'], [['B', 'C', 'D', 'E'], 'E'],
  ])('%j vira %s', (entrada, esperado) => expect(resumoDaCnh(entrada)).toBe(esperado));
  it('fora de ordem e repetida dá o mesmo', () => expect(resumoDaCnh(['D', 'A', 'B', 'D', 'C'])).toBe('AD'));
  it('sem categoria é o traço', () => expect(resumoDaCnh([])).toBe(SEM_CNH));
});
