import { describe, expect, it } from 'vitest';
import { avaliarAtivacao, type FuncaoExigida } from '../src/ativacao.ts';
import { avaliarOpcionais, linhasDaGuarnicao, type FuncaoComTeto, type OcupacaoNaLinha, type TrechoDaLinha } from '../src/linhas-do-tempo.ts';

// Minutos desde 00h do dia: 08h = 480, 16h = 960, 20h = 1200, 08h do dia seguinte = 1920.
const MOTORISTA: FuncaoExigida = { funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1 };
const AUXILIAR: FuncaoExigida = { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 2 };
const CHEFE: FuncaoExigida = { funcaoId: 'f-che', funcao: 'Chefe', minimo: 1 };

let proximo = 0;
const oc = (f: FuncaoExigida, inicio: number, fim: number, chave: string): OcupacaoNaLinha => ({ funcaoId: f.funcaoId, funcao: f.funcao, inicio, fim, chave, indice: proximo++ });

/** Os trechos de uma linha cobrem [de, ate) sem buraco. */
function cobre(linha: TrechoDaLinha[], de: number, ate: number): boolean {
  let pos = de;
  for (const t of [...linha].sort((a, b) => a.inicio - b.inicio)) {
    if (t.inicio !== pos) return false;
    pos = t.fim;
  }
  return pos === ate;
}

describe('linhasDaGuarnicao', () => {
  it('junta o militar que emenda turnos', () => {
    proximo = 0;
    const r = linhasDaGuarnicao([MOTORISTA], [oc(MOTORISTA, 480, 1200, 'm1|pronto'), oc(MOTORISTA, 1200, 1920, 'm1|pronto')], []);
    expect(r).toEqual([{ funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, linhas: [[{ inicio: 480, fim: 1920, tipo: 'ocupado', indices: [0, 1] }]] }]);
  });

  it('não junta serviços diferentes, mas mantém na mesma linha', () => {
    proximo = 0;
    const r = linhasDaGuarnicao([MOTORISTA], [oc(MOTORISTA, 480, 960, 'm1|diaria'), oc(MOTORISTA, 960, 1200, 'm2|saldo')], []);
    expect(r[0]!.linhas).toEqual([
      [
        { inicio: 480, fim: 960, tipo: 'ocupado', indices: [0] },
        { inicio: 960, fim: 1200, tipo: 'ocupado', indices: [1] },
      ],
    ]);
  });

  it('a vaga entra na linha livre', () => {
    proximo = 0;
    const r = linhasDaGuarnicao(
      [AUXILIAR],
      [oc(AUXILIAR, 480, 1200, 'm1|pronto')],
      [
        { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 1200, faltam: 1 },
        { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 1200, fim: 1920, faltam: 2 },
      ],
    );
    expect(r[0]!.linhas).toHaveLength(2);
    for (const linha of r[0]!.linhas) expect(cobre(linha, 480, 1920)).toBe(true);
    // a vaga de 480–1200 e a de 1200–1920 que cai na mesma linha viram uma só (4.2: vaga em faixa única); a outra vaga de 1200–1920 fica na outra linha
    expect(r[0]!.linhas.flat().filter((t) => t.tipo === 'vaga')).toHaveLength(2);
  });

  it('gente além do mínimo abre linha', () => {
    proximo = 0;
    const r = linhasDaGuarnicao([CHEFE], [oc(CHEFE, 480, 1200, 'a'), oc(CHEFE, 480, 1200, 'b'), oc(CHEFE, 480, 1200, 'c')], []);
    expect(r[0]!.linhas).toHaveLength(3);
  });

  it('vagas que se encostam na mesma linha viram uma só (4.2)', () => {
    proximo = 0;
    const r = linhasDaGuarnicao(
      [MOTORISTA],
      [],
      [
        { funcaoId: 'f-mot', funcao: 'Motorista', inicio: 0, fim: 480, faltam: 1 },
        { funcaoId: 'f-mot', funcao: 'Motorista', inicio: 480, fim: 960, faltam: 1 },
        { funcaoId: 'f-mot', funcao: 'Motorista', inicio: 960, fim: 1440, faltam: 1 },
      ],
    );
    expect(r[0]!.linhas).toEqual([[{ inicio: 0, fim: 1440, tipo: 'vaga' }]]);
  });

  it('um ocupado no meio separa as vagas (4.2)', () => {
    proximo = 0;
    const r = linhasDaGuarnicao(
      [MOTORISTA],
      [oc(MOTORISTA, 480, 960, 'm1|diaria')],
      [
        { funcaoId: 'f-mot', funcao: 'Motorista', inicio: 0, fim: 480, faltam: 1 },
        { funcaoId: 'f-mot', funcao: 'Motorista', inicio: 960, fim: 1440, faltam: 1 },
      ],
    );
    expect(r[0]!.linhas).toEqual([
      [
        { inicio: 0, fim: 480, tipo: 'vaga' },
        { inicio: 480, fim: 960, tipo: 'ocupado', indices: [0] },
        { inicio: 960, fim: 1440, tipo: 'vaga' },
      ],
    ]);
  });

  it('função fora do modelo vem depois, com mínimo 0', () => {
    proximo = 0;
    const despachante: FuncaoExigida = { funcaoId: 'f-des', funcao: 'Despachante', minimo: 1 };
    const r = linhasDaGuarnicao([MOTORISTA], [oc(despachante, 480, 1200, 'x'), oc(MOTORISTA, 480, 1200, 'y')], []);
    expect(r.map((f) => [f.funcao, f.minimo])).toEqual([
      ['Motorista', 1],
      ['Despachante', 0],
    ]);
  });

  it('função sem ninguém e sem falta não aparece', () => {
    proximo = 0;
    const opcional: FuncaoExigida = { funcaoId: 'f-op', funcao: 'Opcional', minimo: 0 };
    const r = linhasDaGuarnicao([MOTORISTA, opcional], [oc(MOTORISTA, 480, 1200, 'y')], []);
    expect(r.map((f) => f.funcao)).toEqual(['Motorista']);
  });
});

// 6.134 (item 154): as vagas opcionais, do mínimo ao máximo, e a linha da função sem limite. Regra só do sistema novo: é só desenho e alvo de soltar, a ativação não muda.
describe('as vagas opcionais (6.134)', () => {
  const HORARIO = [{ inicio: 480, fim: 1920 }];
  const aux = (minimo: number, maximo: number | null): FuncaoComTeto => ({ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo, maximo });

  // 00h às 28h, como no cartão do defeito (6.185)
  const HORARIO_DIA = [{ inicio: 0, fim: 1680 }];

  it('mínimo 0 e máximo 1: a vaga opcional fica no buraco da linha de quem está, não numa linha só dela', () => {
    proximo = 0;
    const f = aux(0, 1);
    const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto'), oc(AUXILIAR, 960, 1440, 'm2|pronto')];
    const opcionais = avaliarOpcionais(HORARIO_DIA, [f], ocupacoes);
    expect(linhasDaGuarnicao([f], ocupacoes, [], opcionais)[0]!.linhas).toEqual([
      [
        { inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] },
        { inicio: 480, fim: 960, tipo: 'opcional' },
        { inicio: 960, fim: 1440, tipo: 'ocupado', indices: [1] },
        { inicio: 1440, fim: 1680, tipo: 'opcional' },
      ],
    ]);
  });

  it('com um militar só no começo do dia, a vaga opcional segue na mesma linha até o fim', () => {
    proximo = 0;
    const f = aux(0, 1);
    const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto')];
    expect(linhasDaGuarnicao([f], ocupacoes, [], avaliarOpcionais(HORARIO_DIA, [f], ocupacoes))[0]!.linhas).toEqual([
      [{ inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] }, { inicio: 480, fim: 1680, tipo: 'opcional' }],
    ]);
  });

  it('duas opcionais no mesmo trecho: uma ocupa o buraco, a outra tem linha própria', () => {
    proximo = 0;
    const f = aux(0, 2);
    const ocupacoes = [oc(AUXILIAR, 0, 480, 'm1|pronto')];
    // avaliarOpcionais dá 0–480 com 1 e 480–1680 com 2; na segunda linha as duas opcionais vizinhas viram uma só
    expect(linhasDaGuarnicao([f], ocupacoes, [], avaliarOpcionais(HORARIO_DIA, [f], ocupacoes))[0]!.linhas).toEqual([
      [{ inicio: 0, fim: 480, tipo: 'ocupado', indices: [0] }, { inicio: 480, fim: 1680, tipo: 'opcional' }],
      [{ inicio: 0, fim: 1680, tipo: 'opcional' }],
    ]);
  });

  it('mínimo 2 e máximo 4 com 2 ocupados: duas vagas opcionais, nenhuma falta', () => {
    proximo = 0;
    const ocupacoes = [oc(AUXILIAR, 480, 1920, 'm1|pronto'), oc(AUXILIAR, 480, 1920, 'm2|pronto')];
    const f = aux(2, 4);
    expect(avaliarAtivacao(HORARIO, [f], ocupacoes)).toEqual({ ativada: true, faltas: [] });
    const opcionais = avaliarOpcionais(HORARIO, [f], ocupacoes);
    expect(opcionais).toEqual([{ funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 1920, quantas: 2 }]);
    const linhas = linhasDaGuarnicao([f], ocupacoes, [], opcionais)[0]!.linhas;
    expect(linhas).toEqual([
      [{ inicio: 480, fim: 1920, tipo: 'ocupado', indices: [0] }],
      [{ inicio: 480, fim: 1920, tipo: 'ocupado', indices: [1] }],
      [{ inicio: 480, fim: 1920, tipo: 'opcional' }],
      [{ inicio: 480, fim: 1920, tipo: 'opcional' }],
    ]);
  });

  it('as vagas opcionais vêm depois das ocupadas e das faltas, e nunca viram falta', () => {
    proximo = 0;
    const ocupacoes = [oc(AUXILIAR, 480, 1200, 'm1|pronto')];
    const f = aux(1, 2);
    const { faltas } = avaliarAtivacao(HORARIO, [f], ocupacoes);
    expect(faltas).toEqual([{ funcaoId: 'f-aux', funcao: 'Auxiliar', faltam: 1, inicio: 1200, fim: 1920 }]);
    const opcionais = avaliarOpcionais(HORARIO, [f], ocupacoes);
    // onde falta gente (20h às 08h) a vaga é obrigatória; a opcional é a que sobra além do mínimo, em todo o horário
    expect(opcionais).toEqual([{ funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 1920, quantas: 1 }]);
    expect(linhasDaGuarnicao([f], ocupacoes, faltas, opcionais)[0]!.linhas).toEqual([
      [{ inicio: 480, fim: 1200, tipo: 'ocupado', indices: [0] }, { inicio: 1200, fim: 1920, tipo: 'vaga' }],
      [{ inicio: 480, fim: 1920, tipo: 'opcional' }],
    ]);
  });

  it('a conta é por trecho: com mais gente que o mínimo em parte do dia, a vaga opcional some só ali', () => {
    proximo = 0;
    // mínimo 1, máximo 3: dois auxiliares das 08h às 20h e um das 20h às 08h
    const ocupacoes = [oc(AUXILIAR, 480, 1200, 'm1|pronto'), oc(AUXILIAR, 480, 1200, 'm2|pronto'), oc(AUXILIAR, 1200, 1920, 'm3|pronto')];
    expect(avaliarOpcionais(HORARIO, [aux(1, 3)], ocupacoes)).toEqual([
      { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 1200, quantas: 1 },
      { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 1200, fim: 1920, quantas: 2 },
    ]);
  });

  it('sem vaga opcional quando o máximo é o mínimo ou menos, e fora do horário da guarnição', () => {
    proximo = 0;
    expect(avaliarOpcionais(HORARIO, [aux(2, 2), aux(0, 0)], [])).toEqual([]);
    expect(avaliarOpcionais([], [aux(1, 4)], [])).toEqual([]);
    // a ocupação fora do horário não conta
    expect(avaliarOpcionais([{ inicio: 480, fim: 960 }], [aux(1, 2)], [oc(AUXILIAR, 960, 1200, 'm1|pronto')])).toEqual([{ funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 960, quantas: 1 }]);
  });

  it('a função sem limite (máximo nulo) tem uma linha fina por trecho do horário, com a marca de aberta', () => {
    proximo = 0;
    const ocupacoes = [oc(AUXILIAR, 480, 1920, 'm1|pronto'), oc(AUXILIAR, 480, 1920, 'm2|pronto'), oc(AUXILIAR, 480, 1920, 'm3|pronto')];
    const f = aux(1, null);
    const opcionais = avaliarOpcionais([{ inicio: 480, fim: 1920 }, { inicio: 0, fim: 240 }], [f], ocupacoes);
    expect(opcionais).toEqual([
      { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 0, fim: 240, quantas: null },
      { funcaoId: 'f-aux', funcao: 'Auxiliar', inicio: 480, fim: 1920, quantas: null },
    ]);
    const linhas = linhasDaGuarnicao([f], ocupacoes, [], opcionais)[0]!.linhas;
    // uma linha por militar e, por fim, a linha fina (uma por trecho do horário; os dois cabem na mesma)
    expect(linhas).toHaveLength(4);
    expect(linhas.at(-1)).toEqual([{ inicio: 0, fim: 240, tipo: 'opcional', aberta: true }, { inicio: 480, fim: 1920, tipo: 'opcional', aberta: true }]);
  });

  it('a função só com a linha fina (ninguém nela ainda) aparece, com o mínimo como falta e a linha fina por baixo', () => {
    proximo = 0;
    const f = aux(1, null);
    const { faltas } = avaliarAtivacao(HORARIO, [f], []);
    const linhas = linhasDaGuarnicao([f], [], faltas, avaliarOpcionais(HORARIO, [f], []))[0]!.linhas;
    expect(linhas).toEqual([[{ inicio: 480, fim: 1920, tipo: 'vaga' }], [{ inicio: 480, fim: 1920, tipo: 'opcional', aberta: true }]]);
  });

  it('o resultado da ativação não muda por causa do máximo', () => {
    proximo = 0;
    const ocupacoes = [oc(AUXILIAR, 480, 1920, 'm1|pronto')];
    for (const maximo of [1, 3, null]) expect(avaliarAtivacao(HORARIO, [{ ...aux(1, maximo) }], ocupacoes)).toEqual({ ativada: true, faltas: [] });
  });
});
