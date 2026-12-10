import { describe, expect, it } from 'vitest';
import { diasDoDocumento, type CardDaGuarnicao, type DiaDaEscala, type FaixaDoDia, type OcupanteDaVaga } from '../src/index.ts';

// 6.160: "Dias no documento" do cadastro da escala. Com "Só os dias com escalados", o dia sem ninguém some e, no dia que fica, a faixa sem ninguém também. Dados fictícios (D7).
const ocupante = (nome: string) => ({ alocacaoId: `a-${nome}`, nomeGuerra: nome }) as unknown as OcupanteDaVaga;
const card = (ocupantes: OcupanteDaVaga[]): CardDaGuarnicao => ({
  guarnicaoId: 'g1', nome: 'Posto', viatura: null, prioridade: 1, completa: ocupantes.length > 0, faltam: [],
  funcoes: [{ funcaoId: 'f1', funcao: 'Chefe', minimo: 1, maximo: 1, cnhExigida: null, ocupantes }],
});
const faixa = (inicio: string, guarnicoes: CardDaGuarnicao[], semPosto: OcupanteDaVaga[] = []): FaixaDoDia => ({ inicio, fim: '19:00', noturna: false, turnos: [], guarnicoes, semPosto, removidos: [] });
const dia = (data: string, faixas: FaixaDoDia[]): DiaDaEscala => ({ data, diaDaSemana: 1, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });

const DIAS: DiaDaEscala[] = [
  dia('2026-12-01', [faixa('07:00', [card([ocupante('XAVIER')])]), faixa('19:00', [card([])])]),
  dia('2026-12-08', [faixa('07:00', [card([])])]),
  dia('2026-12-09', [faixa('07:00', [card([])], [ocupante('AZEVEDO')])]),
];

describe('diasDoDocumento', () => {
  it('"todos": a lista volta igual', () => {
    expect(diasDoDocumento(DIAS, 'todos')).toBe(DIAS);
  });

  it('"com_escalados": o dia sem ninguém some e, no dia que fica, a faixa sem ninguém também', () => {
    const r = diasDoDocumento(DIAS, 'com_escalados');
    expect(r.map((d) => d.data)).toEqual(['2026-12-01', '2026-12-09']);
    expect(r[0]!.faixas.map((f) => f.inicio)).toEqual(['07:00']);
  });

  it('a faixa só com quem está no turno sem posto conta como faixa com serviço e fica (Review Focus 2)', () => {
    const r = diasDoDocumento(DIAS, 'com_escalados');
    expect(r[1]!.faixas).toHaveLength(1);
    expect(r[1]!.faixas[0]!.semPosto.map((o) => o.nomeGuerra)).toEqual(['AZEVEDO']);
  });

  it('um mês sem nenhum escalado fica sem dias', () => {
    expect(diasDoDocumento([DIAS[1]!], 'com_escalados')).toEqual([]);
  });
});
