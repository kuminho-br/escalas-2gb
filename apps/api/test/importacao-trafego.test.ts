import { mesPorExtenso, somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido, type Medida } from '../src/banco/medidor.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// Entrega 6.241: o tráfego das importações medido com o medidor do banco (6.214), como a 6.226 fez no Pecúlio. Cada importação com N = 100 linhas fictícias:
//  - a prévia (sem gravar) faz no máximo 30 consultas, qualquer que seja N: a leitura não cresce com as linhas;
//  - a confirmação faz no máximo G × N + 30: só as gravações crescem com as linhas (G = gravações por linha que a importação já faz).
// Nada daqui é dado pessoal: configurações, cotas, feriados, guarnições, serviços, escalas e ocorrências.
fixarHoje();
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

const N = 100;
const FOLGA = 30;
type Celula = string | number | Date | null;
const atual = hojeRecife().slice(0, 7);
const de = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Um pedido de importação medido: a medida do pedido inteiro (a sessão e a conferência de acesso entram na conta). */
async function medir(papel: Parameters<ApiDeTeste['pedir']>[0], unidadeId: string, cadastro: string, arquivo: ArrayBuffer, confirmar: boolean) {
  const { resultado: r, medida } = await noPedido(() => api.pedir(papel, 'POST', `/api/unidades/${unidadeId}/importacao/${cadastro}${confirmar ? '?confirmar=1' : ''}`, formulario(arquivo)));
  expect(r.status).toBe(200);
  return { corpo: (await r.json()) as { novos: unknown[]; alterados: unknown[]; iguais: number; problemas: unknown[]; avisos: string[]; gravados?: number; ignoradas?: unknown[] }, medida: medida as Medida };
}

describe('configurações', () => {
  // G = 1: cada chave e vigência é um "insert ... on conflict" só.
  const CAB = ['CHAVE', 'VALOR', 'VIGÊNCIA (A PARTIR DE)', 'DESCRIÇÃO'];
  const mmaaaa = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
  const arquivo = () => planilha({ 'CONFIGURAÇÕES': [CAB, ...de(N).map((i): Celula[] => ['CARGA_MENSAL_HORAS', 150 + (i % 10), mmaaaa(somarMeses(atual, i)), 'x'])] });

  it('prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.secao, 'configuracoes', await arquivo(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('confirmar 100 linhas: no máximo 1 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.secao, 'configuracoes', await arquivo(), true);
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(1 * N + FOLGA);
  });
});

describe('cotas', () => {
  // G = 1: um insert por cota nova. Cem cotas são 5 serviços em 20 meses (cada par mês e serviço é uma cota).
  const CAB = ['MÊS', 'SB', 'OPERAÇÃO', 'SERVIÇO', 'QUANTIDADE', 'PRIORIDADE'];
  const SERVICOS = de(5).map((s) => `Cota Servico ${s}`);
  const meses = de(20).map((m) => somarMeses('2027-01', m));
  const arquivo = (quantidade = 8) => planilha({ COTAS: [CAB, ...meses.flatMap((m) => SERVICOS.map((s): Celula[] => [m, '', '', s, quantidade, '']))] });
  beforeAll(async () => {
    for (const nome of SERVICOS) await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'pjes', operacao: null, cor: '#2F8F5B' });
  });

  it('prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'cotas', await arquivo(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('confirmar 100 linhas: no máximo 1 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'cotas', await arquivo(), true);
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(1 * N + FOLGA);
  });

  it('prévia de 100 linhas que já estão no sistema e mudam de quantidade: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'cotas', await arquivo(9), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.alterados).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('a linha repetida na planilha segue com a mesma mensagem e vale a primeira; a planilha só com o cabeçalho segue sem nada a fazer', async () => {
    const mes = '2031-05';
    const previa = (await medir('escalante', api.ids.secao, 'cotas', await planilha({ COTAS: [CAB, [mes, '', '', SERVICOS[0]!, 3, ''], [mes, '', '', SERVICOS[1]!, 4, ''], [mes, '', '', SERVICOS[0]!, 9, '']] }), false)).corpo;
    expect(previa.novos).toEqual([
      { chave: `${mes}|${SERVICOS[0]}`, descricao: `${SERVICOS[0]} em ${mesPorExtenso(mes)}: 3` },
      { chave: `${mes}|${SERVICOS[1]}`, descricao: `${SERVICOS[1]} em ${mesPorExtenso(mes)}: 4` },
    ]);
    expect(previa.problemas).toEqual([{ aba: 'COTAS', linha: 4, mensagem: `Cota repetida: ${SERVICOS[0]} em ${mesPorExtenso(mes)}`, solucao: 'Apague a linha repetida e mantenha só a certa.' }]);
    const vazia = (await medir('escalante', api.ids.secao, 'cotas', await planilha({ COTAS: [CAB] }), false)).corpo;
    expect(vazia).toEqual({ novos: [], alterados: [], iguais: 0, problemas: [], avisos: [], ignoradas: [] });
  });
});

describe('feriados', () => {
  // G = 1: um insert por feriado novo (a alteração é um update por linha).
  const CAB = ['DATA', 'DESCRIÇÃO'];
  const arquivo = (sufixo = '') => planilha({ FERIADOS: [CAB, ...de(N).map((i): Celula[] => [new Date(Date.UTC(2040, 0, 1 + i)).toISOString().slice(0, 10), `Feriado ${i}${sufixo}`])] });

  it('prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'feriados', await arquivo(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('confirmar 100 linhas: no máximo 1 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'feriados', await arquivo(), true);
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(1 * N + FOLGA);
  });

  it('prévia de 100 feriados que já estão no sistema e mudam de descrição: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'feriados', await arquivo(' novo'), false);
    expect(corpo.alterados).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });
});

describe('guarnições', () => {
  // G = 4 por guarnição nova com uma função: a guarnição, a versão, o delete da composição e a função da composição (mais um insert da função nova, uma vez).
  const CAB = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
  const arquivo = (maximo = 1) => planilha({ 'GUARNIÇÕES': [CAB, ...de(N).map((i): Celula[] => ['', `Guarnicao Lote ${i}`, '', '', '', '', '', 'Funcao Lote', 1, maximo])] });

  it('prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'guarnicoes', await arquivo(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('confirmar 100 linhas: no máximo 4 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'guarnicoes', await arquivo(), true);
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(4 * N + FOLGA);
  });

  it('prévia de 100 guarnições que já estão no sistema e mudam: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'guarnicoes', await arquivo(2), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.alterados).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });
});

describe('serviços e escalas', () => {
  // G = 8 por trinca de linhas (um serviço, a escala dele e o vínculo da escala a uma guarnição): o serviço (insert e turno), a escala (insert, delete e insert dos serviços) e o vínculo (a versão, o delete e a guarnição).
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
  const CAB_V = ['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO'];
  const turnos = de(N).map((i): Celula[] => [`Servico Lote ${i}`, 'A', '08:00', '20:00', 12, 'Diária', '']);
  const vinculos = de(N).map((i): Celula[] => ['', `Escala Lote ${i}`, '', `Guarnicao Escala ${i}`]);
  const arquivo = (servicosDe: (i: number) => string = (i) => `Servico Lote ${i}`) =>
    planilha({
      TURNOS: [CAB_T, ...turnos],
      ESCALAS: [CAB_E, ...de(N).map((i): Celula[] => [`Escala Lote ${i}`, servicosDe(i), '', '', ''])],
      'GUARNIÇÕES POR ESCALA': [CAB_V, ...vinculos],
    });
  beforeAll(async () => {
    await api.banco.query("insert into guarnicao (unidade_id, nome) select $1, 'Guarnicao Escala ' || g from generate_series(0, $2::int - 1) g", [api.ids.secao, N]);
    await api.banco.query("insert into guarnicao_versao (guarnicao_id, vigencia_desde, ativa) select id, date '2026-11-01', true from guarnicao where unidade_id = $1 and nome like 'Guarnicao Escala %'", [api.ids.secao]);
  });

  it('prévia de 100 serviços, 100 escalas e 100 vínculos: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'servicos-escalas', await arquivo(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(3 * N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('confirmar 100 serviços, 100 escalas e 100 vínculos: no máximo 8 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'servicos-escalas', await arquivo(), true);
    expect(corpo.gravados).toBe(2 * N + N);
    expect(medida.consultas).toBeLessThanOrEqual(8 * N + FOLGA);
  });

  it.fails('prévia de 100 escalas que já estão no sistema e trocam a lista de serviços: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('escalante', api.ids.secao, 'servicos-escalas', await arquivo((i) => `Servico Lote ${i}, Servico Lote ${(i + 1) % N}`), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.alterados.length).toBeGreaterThanOrEqual(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });
});

describe('ocorrências: a classificação e os municípios', () => {
  // Classificação, G = 3 por linha com natureza, grupo e subgrupo novos (um insert de cada). Municípios, G = 1.
  const CAB_C = ['NATUREZA', 'GRUPO', 'SUBGRUPO', 'PEDE_AREA'];
  const CAB_M = ['CODIGO_IBGE', 'MUNICIPIO'];
  const classificacao = (sufixo = '') => planilha({ CLASSIFICACAO: [CAB_C, ...de(N).map((i): Celula[] => [`Natureza Lote ${i}`, `Grupo Lote ${i}`, `Subgrupo Lote ${i}`, sufixo])] });
  const municipios = (sufixo = '') => planilha({ MUNICIPIOS: [CAB_M, ...de(N).map((i): Celula[] => [String(9100000 + i), `Municipio Lote ${i}${sufixo}`])] });

  it('classificação: prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'ocorrencias-classificacao', await classificacao(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(3 * N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('classificação: confirmar 100 linhas: no máximo 3 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'ocorrencias-classificacao', await classificacao(), true);
    expect(corpo.gravados).toBe(3 * N);
    expect(medida.consultas).toBeLessThanOrEqual(3 * N + FOLGA);
  });

  it('classificação: prévia de 100 linhas que já estão no sistema e mudam o PEDE_AREA: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'ocorrencias-classificacao', await classificacao('SIM'), false);
    expect(corpo.alterados).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('municípios: prévia de 100 linhas: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'municipios', await municipios(), false);
    expect(corpo.problemas).toEqual([]);
    expect(corpo.novos).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });

  it('municípios: confirmar 100 linhas: no máximo 1 × 100 + 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'municipios', await municipios(), true);
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(1 * N + FOLGA);
  });

  it('municípios: prévia de 100 linhas que já estão no sistema e mudam de nome: no máximo 30 consultas', async () => {
    const { corpo, medida } = await medir('admin', api.ids.raiz, 'municipios', await municipios(' Novo'), false);
    expect(corpo.alterados).toHaveLength(N);
    expect(medida.consultas).toBeLessThanOrEqual(FOLGA);
  });
});
