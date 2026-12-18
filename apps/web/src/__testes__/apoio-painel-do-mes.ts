// Dados fictícios do Painel do mês (6.139): dezembro de 2026 (o dia 1 é terça; 12 é sábado; 24, quinta).
import type { PainelDoMes } from 'contratos';
import { EU_EXEMPLO, simularApi } from './apoio';

export const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const parte = (horas: number, quem: number[]) => ({ horas, militares: quem.length, quem });
const de = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => inicio + i);
const folga = (d: number) => [5, 6, 12, 13, 19, 20, 26, 27, 8, 25].includes(d);

/** Pronto 72 h e JES 12 h por dia, menos o 12 (96 + 48 = 144 h) e o 24 (48 h). O mês: 2.628 h, 85 h por dia. */
function diaDoMes(n: number): PainelDoMes['dias'][number] {
  const pronto = n === 12 ? parte(96, de(0, 8)) : n === 24 ? parte(48, de(0, 4)) : parte(72, de(0, 6));
  const jes = n === 12 ? parte(48, de(10, 4)) : n === 24 ? null : parte(12, [10]);
  const expediente = folga(n) ? null : parte(40, de(20, 5));
  const sobreaviso = parte(24, [20]); // o mesmo militar 20 do Expediente
  const semFuncao = n === 12 ? parte(36, [0, 1, 2]) : parte(12, [0]);
  const abt = n === 12 ? parte(72, [3, 4, 5, 6, 7, 10]) : parte(48, [1, 2, 3, 4]);
  const aco = n === 12 ? parte(36, [11, 12, 13]) : parte(12, [5]);
  // 6.252: as horas por função dentro de cada guarnição (fecham com a guarnição): a ABT tem Motorista e Chefe; a ACO, só Motorista; "Sem função" não tem guarnição
  const porFuncao =
    n === 12
      ? [
          { guarnicaoId: 'g-abt', funcaoId: 'f-motorista', ...parte(36, [3, 4, 5]) }, { guarnicaoId: 'g-abt', funcaoId: 'f-chefe', ...parte(36, [6, 7, 10]) },
          { guarnicaoId: 'g-aco', funcaoId: 'f-motorista', ...aco }, { guarnicaoId: null, funcaoId: null, ...semFuncao },
        ]
      : [
          { guarnicaoId: 'g-abt', funcaoId: 'f-motorista', ...parte(24, [1, 2]) }, { guarnicaoId: 'g-abt', funcaoId: 'f-chefe', ...parte(24, [3, 4]) },
          { guarnicaoId: 'g-aco', funcaoId: 'f-motorista', ...aco }, { guarnicaoId: null, funcaoId: null, ...semFuncao },
        ];
  return {
    data: dia(n),
    porServico: [
      { id: 's-pronto', ...pronto },
      ...(jes ? [{ id: 's-jes', ...jes }] : []),
      ...(expediente ? [{ id: 's-expediente', ...expediente }] : []),
      { id: 's-sobreaviso', ...sobreaviso },
    ],
    porGuarnicao: [{ id: 'g-abt', ...abt }, { id: 'g-aco', ...aco }, { id: null, ...semFuncao }],
    porFuncao,
    porCota: [
      ...(jes ? [{ id: 'c-jes', horas: jes.horas, vagas: jes.militares }] : []),
      ...(n === 12 ? [{ id: 'c-bioma', horas: 16, vagas: 2 }] : []),
    ],
  };
}

export const PAINEL: PainelDoMes = {
  mes: '2026-12',
  estadosVisiveis: ['rascunho', 'previa', 'publicada', 'retificada'],
  feriados: [{ data: dia(8), descricao: 'Nossa Senhora da Conceição' }, { data: dia(25), descricao: 'Natal' }],
  servicos: [
    { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', expediente: false, semEscala: false },
    { id: 's-jes', nome: 'JES', cor: '#6E56A8', expediente: false, semEscala: false },
    { id: 's-expediente', nome: 'Expediente', cor: '#8A94A1', expediente: true, semEscala: true },
    { id: 's-sobreaviso', nome: 'Sobreaviso', cor: '#5B6675', expediente: false, semEscala: true },
  ],
  guarnicoes: [{ id: 'g-aco', nome: 'ACO', ordem: 0 }, { id: 'g-abt', nome: 'ABT', ordem: 1 }],
  funcoes: [
    { id: 'f-chefe', nome: 'Chefe', ordem: 0, guarnicaoIds: ['g-abt'] },
    { id: 'f-motorista', nome: 'Motorista', ordem: 1, guarnicaoIds: ['g-abt', 'g-aco'] },
    { id: null, nome: 'Sem função', ordem: 2, guarnicaoIds: [] },
  ],
  cotas: [
    { id: 'c-bioma', servicoId: 's-bioma', nome: 'Bioma', quantidade: 12, prioridade: 1, horasPorCota: 8, metas: [] },
    { id: 'c-jes', servicoId: 's-jes', nome: 'JES', quantidade: 48, prioridade: 2, horasPorCota: 12, metas: [{ data: dia(12), minimo: 4 }] },
  ],
  dias: Array.from({ length: 31 }, (_, i) => diaDoMes(i + 1)),
};

export const VAZIO: PainelDoMes = {
  ...PAINEL, servicos: [], guarnicoes: [], cotas: [], feriados: [], funcoes: [{ id: null, nome: 'Sem função', ordem: 0, guarnicaoIds: [] }],
  dias: PAINEL.dias.map((d) => ({ data: d.data, porServico: [], porGuarnicao: [], porFuncao: [], porCota: [] })),
};

export const ROTA = 'GET /api/unidades/u-1sb/painel-do-mes/2026-12';
export const COM_UNIDADES_ABAIXO = [{ id: 'u-filha', sigla: '1ª Seç', caminho: ['CBMPE', '2º GB', '1ª SB', '1ª Seç'], nivel: 5, tipo: 'secao', maeId: 'u-1sb' }];

export const apiDoPainel = (painel: PainelDoMes = PAINEL, extra: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: painel }, 'GET /api/consulta/unidades': { status: 200, corpo: COM_UNIDADES_ABAIXO }, ...extra });

/** Os endereços (com a busca) pedidos ao Painel. */
export const pedidosDoPainel = (f: ReturnType<typeof simularApi>) =>
  f.mock.calls
    .map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost'))
    .filter((u) => u.pathname.includes('/painel-do-mes/'))
    .map((u) => u.pathname + u.search);
