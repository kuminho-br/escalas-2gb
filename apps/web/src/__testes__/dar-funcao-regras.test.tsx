import { describe, expect, it } from 'vitest';
import { MSG_BLOCO_DIFERENTE } from 'contratos';
import { inverter, mesmoBloco, motivoDeNaoCaber, motivoDoAlvo, planoDaTroca, type Alvo, type LugarNoTurno, type Pegavel } from '@/lib/dar-funcao';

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

// 6.267: quem emenda turnos é arrastado com o bloco inteiro; a troca só com quem ocupa o mesmo bloco.
describe('o bloco que emenda turnos (6.267)', () => {
  const DIA = { escalaId: 'e1', data: '2026-12-03' };
  const turnos = (...faixas: [string, string][]) => faixas.map(([inicio, fim], i) => ({ alocacaoId: `a${i + 1}`, escalaId: 'e1', inicio, fim }));
  const bloco = (extra: Partial<Pegavel> = {}, faixas: [string, string][] = [['08:00', '20:00'], ['20:00', '08:00']]): Pegavel => ({
    alocacaoId: 'a1', alocacoes: turnos(...faixas), nome: 'SD MACEDO', ...DIA, inicio: faixas[0]![0], fim: faixas.at(-1)![1], motorista: true, cnh: ['C'], de: lugar(), ...extra,
  });
  const vaga = (inicio: string, fim: string, extra: Partial<LugarNoTurno & { cnhExigida: string | null }> = {}) => ({ ...DIA, inicio, fim, cnhExigida: null, ...extra });

  it('cabe numa vaga que cobre o bloco todo (08h às 08h) e não cabe numa que cobre só um turno', () => {
    expect(motivoDeNaoCaber(bloco(), vaga('08:00', '08:00'))).toBeNull();
    expect(motivoDeNaoCaber(bloco(), vaga('08:00', '20:00'))).toBe('Esta vaga não cobre o bloco todo dele (08h às 08h).');
    expect(motivoDeNaoCaber(bloco(), vaga('20:00', '08:00'))).toBe('Esta vaga não cobre o bloco todo dele (08h às 08h).');
  });

  it('a mesma regra de sempre vale: outra escala, outro dia e a CNH conferida', () => {
    expect(motivoDeNaoCaber(bloco(), { ...vaga('08:00', '08:00'), escalaId: 'e2' })).toBe('Outra escala');
    expect(motivoDeNaoCaber(bloco(), { ...vaga('08:00', '08:00'), data: '2026-12-04' })).toBe('Outro dia');
    expect(motivoDeNaoCaber(bloco({ cnh: ['B'] }), vaga('08:00', '08:00', { cnhExigida: 'C' }))).toBe('Precisa de CNH C');
  });

  it('um bloco que atravessa a meia-noite também cabe (20h às 08h numa vaga 20h–08h)', () => {
    expect(motivoDeNaoCaber(bloco({}, [['20:00', '08:00']]), vaga('20:00', '08:00'))).toBeNull();
    expect(motivoDeNaoCaber(bloco({}, [['00:00', '08:00'], ['08:00', '20:00']]), vaga('00:00', '20:00'))).toBeNull();
  });

  it('a vaga só serve se tem um vínculo para cada turno do bloco (a guarnição de vínculo único 08h–08h não serve a quem emenda A e B)', () => {
    const vinculo = (inicio: string, fim: string) => ({ escalaId: 'e1', inicio, fim });
    expect(motivoDeNaoCaber(bloco(), { ...vaga('08:00', '08:00'), turnosDaVaga: [vinculo('08:00', '20:00'), vinculo('20:00', '08:00')] })).toBeNull();
    expect(motivoDeNaoCaber(bloco(), { ...vaga('08:00', '08:00'), turnosDaVaga: [vinculo('08:00', '08:00')] })).toBe('Esta vaga não cobre o bloco todo dele (08h às 08h).');
  });

  describe('motivoDoAlvo', () => {
    const ocupada = (outro: Pegavel) => ({ ...lugar({ guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH' }), ...DIA, inicio: '08:00', fim: '20:00', ocupante: outro });
    it('ocupante em só um turno do bloco, ou um turno só sobre quem emenda: a frase do bloco diferente, antes da cobertura', () => {
      const so = pegavel({ alocacaoId: 'c1', ...DIA, inicio: '08:00', fim: '20:00' });
      expect(motivoDoAlvo(bloco(), ocupada(so))).toBe(MSG_BLOCO_DIFERENTE);
      expect(motivoDoAlvo(so, { ...ocupada(bloco({ alocacaoId: 'b1' })), inicio: '08:00', fim: '08:00' })).toBe(MSG_BLOCO_DIFERENTE);
    });
    it('sem blocos, ou com o mesmo bloco, vale a regra de sempre', () => {
      expect(motivoDoAlvo(pegavel(), { ...lugar(), ...FAIXA, ocupante: pegavel({ alocacaoId: 'a2' }) })).toBeNull();
      expect(motivoDoAlvo(bloco(), { ...ocupada(bloco({ alocacaoId: 'b1' })), fim: '08:00' })).toBeNull();
    });
  });

  describe('mesmoBloco', () => {
    it('os mesmos turnos no mesmo dia', () => {
      expect(mesmoBloco(bloco(), bloco({ alocacaoId: 'b1' }))).toBe(true);
      expect(mesmoBloco(bloco(), bloco({}, [['08:00', '20:00']]))).toBe(false);
      expect(mesmoBloco(bloco(), bloco({ data: '2026-12-04' }))).toBe(false);
      expect(mesmoBloco(pegavel(), pegavel({ alocacaoId: 'a2' }))).toBe(true);
      expect(mesmoBloco(pegavel(), pegavel({ alocacaoId: 'a2', fim: '20:00' }))).toBe(false);
    });
  });

  describe('planoDaTroca com blocos', () => {
    const alvo = (outro: Pegavel): Alvo & { ocupante: Pegavel } => ({ ...lugar({ guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH', cnhExigida: 'B' }), ...DIA, inicio: '08:00', fim: '08:00', ocupante: outro });
    const onde = { guarnicaoId: 'g-aph', funcaoId: 'f-mot' };
    const daOrigem = { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' };

    it('o mesmo bloco dos dois lados: um movimento por turno de cada um (4), e o outro vai para a origem', () => {
      const outro = bloco({ alocacaoId: 'b1', alocacoes: [{ alocacaoId: 'b1', escalaId: 'e1', inicio: '08:00', fim: '20:00' }, { alocacaoId: 'b2', escalaId: 'e1', inicio: '20:00', fim: '08:00' }], nome: 'CB LIMA', cnh: ['B'], de: { ...onde, lugar: 'Motorista da APH', cnhExigida: 'B' } });
      const plano = planoDaTroca(bloco({ de: lugar() }), alvo(outro));
      expect(plano.recusa).toBeUndefined();
      expect(plano.movimentos).toEqual([
        { alocacaoId: 'a1', de: daOrigem, para: onde },
        { alocacaoId: 'a2', de: daOrigem, para: onde },
        { alocacaoId: 'b1', de: onde, para: daOrigem },
        { alocacaoId: 'b2', de: onde, para: daOrigem },
      ]);
      expect(plano.outroVaiPara).toEqual(lugar());
      // o Desfazer devolve os 4, invertidos
      expect(inverter(plano.movimentos)).toEqual([
        { alocacaoId: 'a1', de: onde, para: daOrigem },
        { alocacaoId: 'a2', de: onde, para: daOrigem },
        { alocacaoId: 'b1', de: daOrigem, para: onde },
        { alocacaoId: 'b2', de: daOrigem, para: onde },
      ]);
    });

    it('o outro não cabe na origem (CNH): os dois movimentos dele levam para sem função', () => {
      const origem = lugar({ lugar: 'Motorista da ABT', cnhExigida: 'D' });
      const outro = bloco({ alocacaoId: 'b1', alocacoes: [{ alocacaoId: 'b1', escalaId: 'e1', inicio: '08:00', fim: '20:00' }, { alocacaoId: 'b2', escalaId: 'e1', inicio: '20:00', fim: '08:00' }], cnh: ['B'] });
      const plano = planoDaTroca(bloco({ cnh: ['D'], de: origem }), alvo(outro));
      expect(plano.movimentos.slice(2)).toEqual([{ alocacaoId: 'b1', de: onde, para: null }, { alocacaoId: 'b2', de: onde, para: null }]);
      expect(plano.motivoDoOutro).toBe('Precisa de CNH D');
    });

    it('blocos diferentes (o outro só tem um turno): devolve a recusa e nenhum movimento', () => {
      const plano = planoDaTroca(bloco(), alvo(pegavel({ alocacaoId: 'c1', ...DIA, inicio: '08:00', fim: '20:00' })));
      expect(plano.recusa).toBe(MSG_BLOCO_DIFERENTE);
      expect(plano.movimentos).toEqual([]);
      // e o inverso: um só turno arrastado sobre quem emenda
      const inverso = planoDaTroca(pegavel({ de: lugar() }), alvo(bloco({ alocacaoId: 'b1' })));
      expect(inverso.recusa).toBe(MSG_BLOCO_DIFERENTE);
    });
  });
});
