import { describe, expect, it } from 'vitest';
import { chaveDaLinha, diferenca, doDia, esperadoNoEse, linhaDaChave, montarLinhas, ordenarLinhas, restringirAoDia, type AlocacaoParaOEse, type LinhaDoEse } from '../src/ese.ts';

// 6.264.2: as regras puras da exportação para o ESE (o que vai, o que fica de fora, a diferença contra a última exportação). Dados fictícios.
const completa = (id: string, extra: Partial<AlocacaoParaOEse> = {}): AlocacaoParaOEse => ({
  alocacaoId: id, dia: '2027-01-05', matricula: '100001-1', ome: 'OME X', pontoBase: 'PB X', categoria: 'PRONTO', turno: '1º TURNO', temGuarnicao: true,
  grupo: 'INCÊNDIO', lancamento: 'UT INCÊNDIO', funcao: 'MOTORISTA', soNoEditar: false, ...extra,
});
const linha = (extra: Partial<LinhaDoEse> = {}): LinhaDoEse => ({ dia: '2027-01-05', ome: 'OME X', pontoBase: 'PB X', grupo: 'INCÊNDIO', lancamento: 'UT INCÊNDIO', turno: '1º TURNO', categoria: 'PRONTO', funcao: 'MOTORISTA', matricula: '1000011', ...extra });

describe('montarLinhas', () => {
  it('uma linha por alocação, com a matrícula sem o hífen e os textos do catálogo', () => {
    const r = montarLinhas([completa('a1')]);
    expect(r.deFora).toEqual([]);
    expect(r.linhas).toEqual([{ ...linha(), alocacaoId: 'a1' }]);
  });

  it('o primeiro motivo que falta decide, na ordem: OME, ponto-base, categoria, turno, guarnição, lançamento, função, só no Editar', () => {
    const casos: [Partial<AlocacaoParaOEse>, string][] = [
      [{ ome: null, pontoBase: null, categoria: null }, 'ome'],
      [{ pontoBase: null, categoria: null }, 'ponto_base'],
      [{ categoria: null, turno: null }, 'categoria'],
      [{ turno: null, temGuarnicao: false }, 'turno'],
      [{ temGuarnicao: false, lancamento: null }, 'sem_guarnicao'],
      [{ grupo: null, lancamento: null, funcao: null }, 'guarnicao'],
      [{ funcao: null, soNoEditar: true }, 'funcao'],
      [{ soNoEditar: true }, 'so_no_editar'],
    ];
    for (const [extra, motivo] of casos) {
      const r = montarLinhas([completa('a1', extra)]);
      expect(r.linhas, motivo).toEqual([]);
      expect(r.deFora, motivo).toEqual([{ alocacaoId: 'a1', motivo }]);
    }
  });

  it('as linhas saem ordenadas por dia, turno, grupo, lançamento, função e matrícula', () => {
    const r = montarLinhas([
      completa('a', { dia: '2027-01-06' }),
      completa('b', { turno: '2º TURNO' }),
      completa('c', { funcao: 'CHEFE DE GRUPO' }),
      completa('d', { matricula: '100000-0' }),
      completa('e'),
    ]);
    expect(r.linhas.map((l) => l.alocacaoId)).toEqual(['c', 'd', 'e', 'b', 'a']);
  });

  it('a mesma linha duas vezes (dois serviços da mesma categoria) vale uma só', () => {
    expect(montarLinhas([completa('a1'), completa('a2')]).linhas).toHaveLength(1);
  });
});

describe('a chave da linha', () => {
  it('junta todos os campos e volta à linha', () => {
    const l = linha();
    expect(linhaDaChave(chaveDaLinha(l))).toEqual(l);
    expect(chaveDaLinha(l)).not.toBe(chaveDaLinha(linha({ funcao: 'CHEFE DE GRUPO' })));
    // campos que se parecem não se confundem ao juntar
    expect(chaveDaLinha(linha({ grupo: 'A|B', lancamento: 'C' }))).not.toBe(chaveDaLinha(linha({ grupo: 'A', lancamento: 'B|C' })));
  });
});

describe('o esperado no ESE e a diferença', () => {
  const a = linha({ matricula: '1000011' });
  const b = linha({ matricula: '1000022' });
  const c = linha({ matricula: '1000033' });
  const d = linha({ matricula: '1000044' });

  it('a completa começa do zero com as suas linhas a incluir', () => {
    expect([...esperadoNoEse([{ tipo: 'completa', dia: null, incluir: [a, b], tirar: [] }])].sort()).toEqual([chaveDaLinha(a), chaveDaLinha(b)].sort());
  });

  it('a diferença soma as suas linhas a incluir e tira as suas a tirar do que havia', () => {
    const esperado = esperadoNoEse([{ tipo: 'completa', dia: null, incluir: [a, b], tirar: [] }, { tipo: 'diferenca', dia: null, incluir: [c], tirar: [a] }]);
    expect(esperado).toEqual(new Set([chaveDaLinha(b), chaveDaLinha(c)]));
  });

  it('completa → diferença → completa → diferença: a segunda completa recomeça do zero', () => {
    const esperado = esperadoNoEse([
      { tipo: 'completa', dia: null, incluir: [a, b], tirar: [] },
      { tipo: 'diferenca', dia: null, incluir: [c], tirar: [a] },
      { tipo: 'completa', dia: null, incluir: [b, c, d], tirar: [] },
      { tipo: 'diferenca', dia: null, incluir: [], tirar: [b] },
    ]);
    expect(esperado).toEqual(new Set([chaveDaLinha(c), chaveDaLinha(d)]));
  });

  // 6.292: o recorte por dia. A coluna `dia` do histórico é nula quando a exportação cobriu o mês inteiro
  describe('por dia (6.292)', () => {
    const doDia5 = (extra: Partial<LinhaDoEse> = {}) => linha({ dia: '2027-01-05', ...extra });
    const doDia6 = (extra: Partial<LinhaDoEse> = {}) => linha({ dia: '2027-01-06', ...extra });
    const A = doDia5({ matricula: '1000011' });
    const B = doDia6({ matricula: '1000022' });
    const C = doDia5({ matricula: '1000033' });

    it('a completa de um dia recomeça só aquele dia', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', dia: null, incluir: [A, B], tirar: [] },
        { tipo: 'completa', dia: '2027-01-05', incluir: [C], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B), chaveDaLinha(C)]));
    });

    it('a completa do mês recomeça todos os dias', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', dia: '2027-01-05', incluir: [A], tirar: [] },
        { tipo: 'completa', dia: null, incluir: [B], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B)]));
    });

    it('a diferença de um dia soma e tira as suas linhas sem tocar nos outros dias', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', dia: null, incluir: [A, B], tirar: [] },
        { tipo: 'diferenca', dia: '2027-01-05', incluir: [C], tirar: [A] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B), chaveDaLinha(C)]));
    });

    it('a diferença do mês depois de lançar um dia só não repete o dia', () => {
      const esperado = esperadoNoEse([{ tipo: 'completa', dia: '2027-01-05', incluir: [A], tirar: [] }]);
      expect(diferenca(esperado, [A, B])).toEqual({ incluir: [B], tirar: [] });
    });

    it('a diferença de um dia compara só aquele dia', () => {
      const esperado = esperadoNoEse([{ tipo: 'completa', dia: null, incluir: [A, B], tirar: [] }]);
      const A2 = doDia5({ matricula: '1000044' });
      const doDia5Atual = doDia([A2, B], '2027-01-05');
      expect(doDia5Atual).toEqual([A2]);
      const r = diferenca(restringirAoDia(esperado, '2027-01-05'), doDia5Atual);
      expect(r).toEqual({ incluir: [A2], tirar: [A] });
    });

    it('doDia: com null devolve todas as linhas; com um dia, só as dele', () => {
      expect(doDia([A, B, C], null)).toEqual([A, B, C]);
      expect(doDia([A, B, C], '2027-01-05')).toEqual([A, C]);
      expect(doDia([A, B, C], '2027-01-09')).toEqual([]);
    });

    it('restringirAoDia guarda só as chaves do dia', () => {
      expect(restringirAoDia(new Set([chaveDaLinha(A), chaveDaLinha(B), chaveDaLinha(C)]), '2027-01-06')).toEqual(new Set([chaveDaLinha(B)]));
    });
  });

  it('sem nenhuma exportação, o esperado é vazio', () => {
    expect(esperadoNoEse([]).size).toBe(0);
  });

  it('a diferença: o que a escala tem e o ESE não tem vai a incluir; o que o ESE deveria ter e a escala não tem vai a tirar', () => {
    const r = diferenca(new Set([chaveDaLinha(a), chaveDaLinha(b)]), [b, c]);
    expect(r.incluir).toEqual([c]);
    expect(r.tirar).toEqual([a]);
  });

  it('sem mudança, nada a incluir nem a tirar', () => {
    expect(diferenca(new Set([chaveDaLinha(a)]), [a])).toEqual({ incluir: [], tirar: [] });
  });

  it('a linha renomeada no catálogo vira uma a tirar (nome velho) e uma a incluir (nome novo)', () => {
    const velha = linha({ funcao: 'MOTORISTA' });
    const nova = linha({ funcao: 'MOTORISTA ACO' });
    const r = diferenca(new Set([chaveDaLinha(velha)]), [nova]);
    expect(r).toEqual({ incluir: [nova], tirar: [velha] });
  });
});

describe('ordenarLinhas', () => {
  it('ordena por dia, turno, grupo, lançamento, função e matrícula, sempre do mesmo jeito (pelo código dos caracteres)', () => {
    const l = [linha({ dia: '2027-01-06' }), linha({ turno: '2º TURNO' }), linha({ funcao: 'CHEFE DE GRUPO' }), linha({ matricula: '1000000' }), linha()];
    const ordenadas = ordenarLinhas(l);
    expect(ordenadas.map((x) => `${x.dia} ${x.turno} ${x.funcao} ${x.matricula}`)).toEqual([
      '2027-01-05 1º TURNO CHEFE DE GRUPO 1000011', '2027-01-05 1º TURNO MOTORISTA 1000000', '2027-01-05 1º TURNO MOTORISTA 1000011', '2027-01-05 2º TURNO MOTORISTA 1000011', '2027-01-06 1º TURNO MOTORISTA 1000011',
    ]);
    // a lista de entrada não é mudada, e ordenar de novo não muda nada
    expect(l[0]!.dia).toBe('2027-01-06');
    expect(ordenarLinhas(ordenadas)).toEqual(ordenadas);
  });
});
