import { describe, expect, it } from 'vitest';
import { inverter, motivoDeNaoCaber, planoDaTroca, type Alvo, type LugarNoTurno, type Pegavel } from '@/lib/dar-funcao';

// 6.76: as regras puras do "dar função arrastando". Dados fictícios.
const FAIXA = { escalaId: 'e1', data: '2026-12-03', inicio: '07:00', fim: '19:00' };
const pegavel = (extra: Partial<Pegavel> = {}): Pegavel => ({ alocacaoId: 'a1', nome: 'SD MACEDO', ...FAIXA, motorista: true, cnh: ['C'], de: null, ...extra });
const lugar = (extra: Partial<LugarNoTurno> = {}): LugarNoTurno => ({ guarnicaoId: 'g-abt', funcaoId: 'f-chefe', lugar: 'Chefe da ABT', cnhExigida: null, ...extra });

describe('motivoDeNaoCaber', () => {
  it('"Outro dia" com a data diferente (a Escala do mês mostra todos os dias)', () => {
    expect(motivoDeNaoCaber(pegavel(), { ...FAIXA, data: '2026-12-04', cnhExigida: null })).toBe('Outro dia');
  });

  it('"Outro turno" com a faixa diferente e "Outra escala" com a escala diferente', () => {
    expect(motivoDeNaoCaber(pegavel(), { ...FAIXA, inicio: '19:00', fim: '07:00', cnhExigida: null })).toBe('Outro turno');
    expect(motivoDeNaoCaber(pegavel(), { ...FAIXA, escalaId: 'e2', cnhExigida: null })).toBe('Outra escala');
    expect(motivoDeNaoCaber(pegavel(), { ...FAIXA, cnhExigida: null })).toBeNull();
  });

  it('a CNH segue a hierarquia do CTB: "Precisa de CNH C" para quem tem só B; quem tem D cabe numa vaga C', () => {
    expect(motivoDeNaoCaber(pegavel({ cnh: ['B'] }), { ...FAIXA, cnhExigida: 'C' })).toBe('Precisa de CNH C');
    expect(motivoDeNaoCaber(pegavel({ cnh: ['D'] }), { ...FAIXA, cnhExigida: 'C' })).toBeNull();
    // a categoria A é isolada: não habilita nenhuma outra
    expect(motivoDeNaoCaber(pegavel({ cnh: ['A'] }), { ...FAIXA, cnhExigida: 'B' })).toBe('Precisa de CNH B');
  });

  it('"Fora do quadro de motoristas": a carteira habilita, mas ele não está no quadro', () => {
    expect(motivoDeNaoCaber(pegavel({ motorista: false, cnh: ['D'] }), { ...FAIXA, cnhExigida: 'C' })).toBe('Fora do quadro de motoristas');
  });
});

describe('planoDaTroca', () => {
  const alvo = (outro: Pegavel, extra: Partial<Omit<Alvo, 'ocupante'>> = {}): Alvo & { ocupante: Pegavel } => ({ ...lugar({ guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH', cnhExigida: 'B' }), ...FAIXA, ocupante: outro, ...extra });

  it('vindo de uma vaga onde o outro cabe: dois movimentos, e o outro vai para a origem', () => {
    const origem = lugar();
    const p = pegavel({ de: origem });
    const outro = pegavel({ alocacaoId: 'a2', nome: 'CB LIMA', cnh: ['B'], de: { guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH', cnhExigida: 'B' } });
    const plano = planoDaTroca(p, alvo(outro));
    expect(plano.movimentos).toEqual([
      { alocacaoId: 'a1', de: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' }, para: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' } },
      { alocacaoId: 'a2', de: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' }, para: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' } },
    ]);
    expect(plano.outroVaiPara).toEqual(origem);
    expect(plano.motivoDoOutro).toBeNull();
  });

  it('a origem pede CNH que o outro não tem: o outro vai para sem função, com o motivo', () => {
    const origem = lugar({ guarnicaoId: 'g-abt', funcaoId: 'f-mot', lugar: 'Motorista da ABT', cnhExigida: 'D' });
    const outro = pegavel({ alocacaoId: 'a2', nome: 'CB LIMA', cnh: ['B'] });
    const plano = planoDaTroca(pegavel({ cnh: ['D'], de: origem }), alvo(outro));
    expect(plano.movimentos[1]).toEqual({ alocacaoId: 'a2', de: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' }, para: null });
    expect(plano.outroVaiPara).toBeNull();
    expect(plano.motivoDoOutro).toBe('Precisa de CNH D');
  });

  it('vindo de sem função: o outro vai para sem função, sem motivo', () => {
    const plano = planoDaTroca(pegavel({ de: null }), alvo(pegavel({ alocacaoId: 'a2', nome: 'CB LIMA', cnh: ['B'] })));
    expect(plano.movimentos).toEqual([
      { alocacaoId: 'a1', de: null, para: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' } },
      { alocacaoId: 'a2', de: { guarnicaoId: 'g-aph', funcaoId: 'f-mot' }, para: null },
    ]);
    expect(plano.outroVaiPara).toBeNull();
    expect(plano.motivoDoOutro).toBeNull();
  });
});

describe('inverter', () => {
  it('troca o de e o para de cada movimento', () => {
    const a = { guarnicaoId: 'g1', funcaoId: 'f1' };
    const b = { guarnicaoId: 'g2', funcaoId: 'f2' };
    expect(inverter([{ alocacaoId: 'x', de: a, para: b }, { alocacaoId: 'y', de: null, para: a }])).toEqual([{ alocacaoId: 'x', de: b, para: a }, { alocacaoId: 'y', de: a, para: null }]);
  });
});
