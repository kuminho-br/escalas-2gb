import type { PreviaDaPlanilha } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiDeTeste } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.118, Task 2: a carga das perguntas por planilha, com a prévia linha a linha. Perguntas de exemplo.
let api: ApiDeTeste;
let baralho: string;
const CAB = ['PERGUNTA', 'A', 'B', 'C', 'D', 'CERTA', 'TEMPO'];
const boa = (n: number) => [`Pergunta de exemplo ${n}?`, 'Sim', 'Não', 'Talvez', 'Nunca', 'B', 20];
const enviar = async (linhas: (string | number | null)[][], passo: 'previa' | 'gravar', cab: (string | number)[] = CAB) =>
  api.pedir('escalante', 'POST', `/api/quiz/baralhos/${baralho}/planilha/${passo}`, formulario(await planilha({ PERGUNTAS: [cab, ...linhas] })));
const cartoes = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from quiz_cartao where baralho_id = $1', [baralho])).rows[0]!.n;

beforeAll(async () => {
  api = await apiComQuiz();
  const t = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/acervo/pastas`, { nome: 'Salvamento', pastaPaiId: null })).json()) as { id: string }).id;
  baralho = ((await (await api.pedir('escalante', 'POST', '/api/quiz/baralhos', { pastaId: t, nome: 'Planilha', unidadeId: api.ids.secao })).json()) as { id: string }).id;
});
afterAll(async () => {
  await api.fechar();
});

describe('a planilha das perguntas', () => {
  it('12 linhas, uma com a certa "E": a prévia diz 11 prontas e o erro da linha 4, e não grava', async () => {
    const linhas = Array.from({ length: 12 }, (_, i) => boa(i + 1));
    linhas[2] = ['O que levar na aproximação?', 'Nada', 'O rádio', 'Um flutuador', 'A prancha', 'E', 20];
    const r = await enviar(linhas, 'previa');
    expect(r.status).toBe(200);
    const previa = (await r.json()) as PreviaDaPlanilha;
    expect([previa.prontas, previa.comErro, previa.linhas.length]).toEqual([11, 1, 12]);
    expect(previa.linhas.find((l) => l.linha === 4)).toEqual({ linha: 4, pergunta: 'O que levar na aproximação?', certa: 'E', tempo: '20', erro: 'A certa é "E", mas só existem A a D.' });
    expect(previa.linhas.filter((l) => l.erro === null)).toHaveLength(11);
    expect(await cartoes()).toBe(0);
    const g = await enviar(linhas, 'gravar');
    expect(g.status).toBe(200);
    expect(await g.json()).toEqual({ gravados: 11 });
    expect(await cartoes()).toBe(11);
  });

  it('o verdadeiro ou falso, e cada erro com a sua frase', async () => {
    const r = await enviar([
      ['A vítima deve ser abordada de frente.', 'Verdadeiro', 'Falso', '', '', 'b', 15],
      ['', 'a', 'b', '', '', 'A', 20],
      ['Sem alternativa B', 'só A', '', '', '', 'A', 20],
      ['D sem C', 'a', 'b', '', 'd', 'A', 20],
      ['Certa vazia', 'a', 'b', '', '', '', 20],
      ['Certa fora, com duas', 'a', 'b', '', '', 'C', 20],
      ['Tempo curto', 'a', 'b', '', '', 'A', 3],
      ['Tempo não é número', 'a', 'b', '', '', 'A', 'vinte'],
    ], 'previa');
    const previa = (await r.json()) as PreviaDaPlanilha;
    expect(previa.linhas.map((l) => l.erro)).toEqual([
      null,
      'Falta a pergunta.',
      'Preencha as alternativas A e B.',
      'Preencha a C antes da D.',
      'Falta a letra da certa.',
      'A certa é "C", mas só existem A e B.',
      'O tempo precisa ser um número inteiro de 5 a 120 segundos.',
      'O tempo precisa ser um número inteiro de 5 a 120 segundos.',
    ]);
    const antes = await cartoes();
    await enviar([['A vítima deve ser abordada de frente.', 'Verdadeiro', 'Falso', '', '', 'b', 15]], 'gravar');
    expect(await cartoes()).toBe(antes + 1);
    expect((await api.banco.query<{ tipo: string; certa: string }>('select tipo, certa from quiz_cartao where baralho_id = $1 order by ordem desc limit 1', [baralho])).rows[0]).toEqual({ tipo: 'vf', certa: 'B' });
  });

  it('sem a coluna C, o sistema diz qual falta (e não confunde com CERTA)', async () => {
    const r = await enviar([['x', 'a', 'b', 'd', 'A', 20]], 'previa', ['PERGUNTA', 'A', 'B', 'D', 'CERTA', 'TEMPO']);
    expect([r.status, ((await r.json()) as { erro: string }).erro]).toEqual([400, 'Falta a coluna C na aba PERGUNTAS. Baixe o modelo e preencha nele.']);
  });

  it('o modelo traz a aba PERGUNTAS com as colunas e a aba de ajuda', async () => {
    const r = await api.pedir('escalante', 'GET', '/api/quiz/modelo.xlsx');
    expect(r.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await r.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual(['PERGUNTAS', 'AJUDA']);
    expect((wb.getWorksheet('PERGUNTAS')!.getRow(1).values as string[]).slice(1)).toEqual(CAB);
  });
});
