import { describe, expect, it } from 'vitest';
import { absorcoes, chaveDaFaixa, chaveDaLinha, diferenca, doRecorte, esperadoNoEse, linhaDaChave, montarLinhas, noRecorte, ordenarLinhas, recortesSeCruzam, restringirAoRecorte, type AlocacaoParaOEse, type LinhaDoEse, type OcupacaoDaFaixa } from '../src/ese.ts';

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
    expect([...esperadoNoEse([{ tipo: 'completa', recorte: null, incluir: [a, b], tirar: [] }])].sort()).toEqual([chaveDaLinha(a), chaveDaLinha(b)].sort());
  });

  it('a diferença soma as suas linhas a incluir e tira as suas a tirar do que havia', () => {
    const esperado = esperadoNoEse([{ tipo: 'completa', recorte: null, incluir: [a, b], tirar: [] }, { tipo: 'diferenca', recorte: null, incluir: [c], tirar: [a] }]);
    expect(esperado).toEqual(new Set([chaveDaLinha(b), chaveDaLinha(c)]));
  });

  it('completa → diferença → completa → diferença: a segunda completa recomeça do zero', () => {
    const esperado = esperadoNoEse([
      { tipo: 'completa', recorte: null, incluir: [a, b], tirar: [] },
      { tipo: 'diferenca', recorte: null, incluir: [c], tirar: [a] },
      { tipo: 'completa', recorte: null, incluir: [b, c, d], tirar: [] },
      { tipo: 'diferenca', recorte: null, incluir: [], tirar: [b] },
    ]);
    expect(esperado).toEqual(new Set([chaveDaLinha(c), chaveDaLinha(d)]));
  });

  // 6.292: o recorte por dia. A coluna `dia` do histórico é nula quando a exportação cobriu o mês inteiro
  describe('por dia (6.292, hoje o intervalo de um dia só)', () => {
    const DIA5 = { de: '2027-01-05', ate: '2027-01-05' };
    const doDia5 = (extra: Partial<LinhaDoEse> = {}) => linha({ dia: '2027-01-05', ...extra });
    const doDia6 = (extra: Partial<LinhaDoEse> = {}) => linha({ dia: '2027-01-06', ...extra });
    const A = doDia5({ matricula: '1000011' });
    const B = doDia6({ matricula: '1000022' });
    const C = doDia5({ matricula: '1000033' });

    it('a completa de um dia recomeça só aquele dia', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', recorte: null, incluir: [A, B], tirar: [] },
        { tipo: 'completa', recorte: { de: '2027-01-05', ate: '2027-01-05' }, incluir: [C], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B), chaveDaLinha(C)]));
    });

    it('a completa do mês recomeça todos os dias', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', recorte: { de: '2027-01-05', ate: '2027-01-05' }, incluir: [A], tirar: [] },
        { tipo: 'completa', recorte: null, incluir: [B], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B)]));
    });

    it('a diferença de um dia soma e tira as suas linhas sem tocar nos outros dias', () => {
      const esperado = esperadoNoEse([
        { tipo: 'completa', recorte: null, incluir: [A, B], tirar: [] },
        { tipo: 'diferenca', recorte: { de: '2027-01-05', ate: '2027-01-05' }, incluir: [C], tirar: [A] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(B), chaveDaLinha(C)]));
    });

    it('a diferença do mês depois de lançar um dia só não repete o dia', () => {
      const esperado = esperadoNoEse([{ tipo: 'completa', recorte: { de: '2027-01-05', ate: '2027-01-05' }, incluir: [A], tirar: [] }]);
      expect(diferenca(esperado, [A, B])).toEqual({ incluir: [B], tirar: [] });
    });

    it('a diferença de um dia compara só aquele dia', () => {
      const esperado = esperadoNoEse([{ tipo: 'completa', recorte: null, incluir: [A, B], tirar: [] }]);
      const A2 = doDia5({ matricula: '1000044' });
      const doDia5Atual = doRecorte([A2, B], DIA5);
      expect(doDia5Atual).toEqual([A2]);
      const r = diferenca(restringirAoRecorte(esperado, DIA5), doDia5Atual);
      expect(r).toEqual({ incluir: [A2], tirar: [A] });
    });

    it('doRecorte: com null devolve todas as linhas; com um dia, só as dele', () => {
      expect(doRecorte([A, B, C], null)).toEqual([A, B, C]);
      expect(doRecorte([A, B, C], DIA5)).toEqual([A, C]);
      expect(doRecorte([A, B, C], { de: '2027-01-09', ate: '2027-01-09' })).toEqual([]);
    });

    it('restringirAoRecorte guarda só as chaves do dia', () => {
      expect(restringirAoRecorte(new Set([chaveDaLinha(A), chaveDaLinha(B), chaveDaLinha(C)]), { de: '2027-01-06', ate: '2027-01-06' })).toEqual(new Set([chaveDaLinha(B)]));
    });
  });

  // 6.302: o recorte é um intervalo de dias (de... até); um dia só é de = até
  describe('por intervalo (6.302)', () => {
    const dia = (n: number, extra: Partial<LinhaDoEse> = {}) => linha({ dia: `2027-01-${String(n).padStart(2, '0')}`, ...extra });
    const L5 = dia(5, { matricula: '1000011' });
    const L10 = dia(10, { matricula: '1000022' });
    const L13 = dia(13, { matricula: '1000033' });
    const L20 = dia(20, { matricula: '1000044' });
    const R_5_12 = { de: '2027-01-05', ate: '2027-01-12' };
    const R_10_15 = { de: '2027-01-10', ate: '2027-01-15' };

    it('a completa de 05 a 12 tira do esperado só as chaves de 05 a 12', () => {
      const novoDia8 = dia(8, { matricula: '1000055' });
      const esperado = esperadoNoEse([
        { tipo: 'completa', recorte: null, incluir: [L5, L10, L13, L20], tirar: [] },
        { tipo: 'completa', recorte: R_5_12, incluir: [novoDia8], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(novoDia8), chaveDaLinha(L13), chaveDaLinha(L20)]));
    });

    it('a diferença de 10 a 15 compara só esses dias', () => {
      const esperado = esperadoNoEse([{ tipo: 'completa', recorte: null, incluir: [L5, L10, L13, L20], tirar: [] }]);
      const novo12 = dia(12, { matricula: '1000066' });
      const r = diferenca(restringirAoRecorte(esperado, R_10_15), doRecorte([L10, novo12, L5], R_10_15));
      expect(r).toEqual({ incluir: [novo12], tirar: [L13] });
    });

    it('intervalos que se cruzam: a completa de 05 a 12 depois da diferença de 10 a 15 recomeça só 05 a 12', () => {
      const L14 = dia(14, { matricula: '1000077' });
      const esperado = esperadoNoEse([
        { tipo: 'diferenca', recorte: R_10_15, incluir: [L10, L13, L14], tirar: [] },
        { tipo: 'completa', recorte: R_5_12, incluir: [L5], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(L5), chaveDaLinha(L13), chaveDaLinha(L14)]));
    });

    it('com de = ate o resultado é o do dia só', () => {
      const um = { de: '2027-01-05', ate: '2027-01-05' };
      const esperado = esperadoNoEse([
        { tipo: 'completa', recorte: null, incluir: [L5, L10], tirar: [] },
        { tipo: 'completa', recorte: um, incluir: [dia(5, { matricula: '1000088' })], tirar: [] },
      ]);
      expect(esperado).toEqual(new Set([chaveDaLinha(L10), chaveDaLinha(dia(5, { matricula: '1000088' }))]));
    });

    it('noRecorte vale nas pontas', () => {
      expect(noRecorte('2027-01-05', R_5_12)).toBe(true);
      expect(noRecorte('2027-01-12', R_5_12)).toBe(true);
      expect(noRecorte('2027-01-13', R_5_12)).toBe(false);
      expect(noRecorte('2027-01-04', R_5_12)).toBe(false);
    });

    it('recortesSeCruzam', () => {
      expect(recortesSeCruzam(R_5_12, { de: '2027-01-12', ate: '2027-01-20' })).toBe(true);
      expect(recortesSeCruzam(R_5_12, { de: '2027-01-13', ate: '2027-01-20' })).toBe(false);
      expect(recortesSeCruzam(null, R_5_12)).toBe(true);
      expect(recortesSeCruzam(R_5_12, null)).toBe(true);
      expect(recortesSeCruzam(null, null)).toBe(true);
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

// 6.268.2: o acúmulo de guarnições. Uma guarnição H é absorvida por G quando todas as vagas ocupadas dela, na faixa, são acúmulos de militares de G.
describe('absorcoes', () => {
  const faixaDia = { data: '2027-01-05', inicio: '07:00:00', fim: '19:00:00' };
  const faixaNoite = { data: '2027-01-05', inicio: '19:00:00', fim: '07:00:00' };
  const propria = (guarnicaoId: string, faixa = faixaDia): OcupacaoDaFaixa => ({ ...faixa, guarnicaoId, propria: true, origemGuarnicaoId: null });
  const acumulo = (guarnicaoId: string, origem: string | null, faixa = faixaDia): OcupacaoDaFaixa => ({ ...faixa, guarnicaoId, propria: false, origemGuarnicaoId: origem });
  const chave = (f = faixaDia) => chaveDaFaixa(f.data, f.inicio, f.fim);

  it('absorveQuandoSoHaAcumulos: H só com dois acúmulos vindos de G é absorvida por G', () => {
    const r = absorcoes([propria('G'), propria('G'), acumulo('H', 'G'), acumulo('H', 'G')]);
    expect(r.absorvidas.get(chave())).toEqual(new Map([['H', 'G']]));
    expect(r.misturadas).toEqual([]);
  });

  it('naoAbsorveComProprio: H com um militar próprio e um acúmulo de G não é absorvida', () => {
    const r = absorcoes([propria('G'), propria('H'), acumulo('H', 'G')]);
    expect(r.absorvidas.size).toBe(0);
    expect(r.misturadas).toEqual([]);
  });

  it('vagaVaziaNaoConta: a vaga vazia não entra (só as ocupadas são ocupações), então H ainda é absorvida', () => {
    const r = absorcoes([propria('G'), acumulo('H', 'G')]);
    expect(r.absorvidas.get(chave())).toEqual(new Map([['H', 'G']]));
  });

  it('origensMisturadas: acúmulos em H vindos de G1 e de G2 não absorvem, e H sai em `misturadas` com as duas origens', () => {
    const r = absorcoes([propria('G1'), propria('G2'), acumulo('H', 'G2'), acumulo('H', 'G1')]);
    expect(r.absorvidas.size).toBe(0);
    expect(r.misturadas).toEqual([{ faixa: faixaDia, guarnicao: 'H', origens: ['G1', 'G2'] }]);
  });

  it('porFaixa: H é absorvida no dia 5 de dia, e não no dia 5 à noite (lá tem um militar próprio)', () => {
    const r = absorcoes([propria('G'), acumulo('H', 'G'), propria('H', faixaNoite), acumulo('H', 'G', faixaNoite)]);
    expect(r.absorvidas.get(chave())).toEqual(new Map([['H', 'G']]));
    expect(r.absorvidas.has(chave(faixaNoite))).toBe(false);
  });

  it('duasAbsorvidas: G absorve H1 e H2 na mesma faixa', () => {
    const r = absorcoes([propria('G'), acumulo('H1', 'G'), acumulo('H2', 'G')]);
    expect(r.absorvidas.get(chave())).toEqual(new Map([['H1', 'G'], ['H2', 'G']]));
  });

  it('o acúmulo de militar sem guarnição (origem desconhecida) não absorve nem avisa', () => {
    const r = absorcoes([acumulo('H', null), acumulo('H', 'G')]);
    expect(r.absorvidas.size).toBe(0);
    expect(r.misturadas).toEqual([]);
  });

  it('o acúmulo de um militar da própria H conta como próprio: não absorve', () => {
    const r = absorcoes([acumulo('H', 'H')]);
    expect(r.absorvidas.size).toBe(0);
  });
});
