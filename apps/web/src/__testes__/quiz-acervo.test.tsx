import type { BaralhoDeBaixo, BaralhoDoQuiz, CartaoDoQuiz, DeficienciasDoQuiz, PreviaDaPlanilha, TemaDoQuiz, TemaDoQuizComBaralhos } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi, SO_ESCALAS } from './apoio';

// 6.118, Task 5: o acervo, a planilha e as deficiências no site. Só no Laboratório. Dados fictícios (D7).
const TEMAS: TemaDoQuiz[] = [
  { id: 't1', nome: 'Salvamento', temaPaiId: null, baralhos: 2 },
  { id: 't2', nome: 'Salvamento aquático', temaPaiId: 't1', baralhos: 0 },
  { id: 't3', nome: 'Incêndio', temaPaiId: null, baralhos: 0 },
];
const baralho = (id: string, nome: string, extra: Partial<BaralhoDoQuiz> = {}): BaralhoDoQuiz => ({ id, temaId: 't1', nome, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', cartoes: 12, copia: null, usadoEm: null, ...extra });
const TEMA: TemaDoQuizComBaralhos = {
  id: 't1', nome: 'Salvamento', temaPaiId: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', podeMexer: true,
  baralhos: [baralho('b1', 'Abordagem da vítima', { usadoEm: '2026-11-30' }), baralho('b2', 'Equipamentos', { cartoes: 1, copia: { de: '3ª SB', em: '2026-11-27' } })],
};
const DE_BAIXO: BaralhoDeBaixo[] = [{ id: 'b9', nome: 'Nós e amarrações', cartoes: 6, unidadeSigla: '2ª SB', tema: 'Salvamento', mesmoTema: true, jaCopiado: false }];
const CARTOES: CartaoDoQuiz[] = [{ id: 'c1', ordem: 1, pergunta: 'O que levar na aproximação?', tipo: 'multipla', a: 'Nada', b: 'Um flutuador', c: null, d: null, certa: 'B', tempoSegundos: 20 }];

const rotas = {
  '/api/eu': { status: 200, corpo: EU_EXEMPLO },
  '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
  '/api/laboratorio/eu': { status: 200, corpo: { perfilId: 'p-aux', nome: 'Auxiliar de teste', nivel: 'escalante' } },
  '/api/lab/quiz/temas': { status: 200, corpo: TEMAS },
  '/api/lab/quiz/temas/t1': { status: 200, corpo: TEMA },
  '/api/lab/quiz/baralhos-de-baixo': { status: 200, corpo: DE_BAIXO },
  '/api/lab/quiz/baralhos/b1': { status: 200, corpo: { baralho: TEMA.baralhos[0], cartoes: CARTOES } },
} as const;

beforeEach(() => {
  sessionStorage.clear();
  entrarNoModo();
});
afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
});

const doBaralho = async (nome: string) => (await screen.findByRole('heading', { name: nome })).closest('li')!;

describe('o acervo', () => {
  it('os temas em árvore e os baralhos com a origem e o uso', async () => {
    simularApi(rotas);
    abrir('/quiz/acervo');
    const temas = await screen.findByRole('navigation', { name: 'Temas' });
    expect(within(temas).getAllByRole('link').map((l) => l.textContent)).toEqual(['Incêndio0', 'Salvamento2', 'Salvamento aquático0']);
    await userEvent.click(within(temas).getByRole('link', { name: /^Salvamento\s*2$/ }));
    const abordagem = await doBaralho('Abordagem da vítima');
    expect(abordagem).toHaveTextContent('12 perguntas, 1ª SB');
    expect(abordagem).toHaveTextContent('Usado em 30/11');
    const equipamentos = await doBaralho('Equipamentos');
    expect(equipamentos).toHaveTextContent('1 pergunta, cópia da 3ª SB, 27/11');
  });

  it('cria um tema dentro de outro', async () => {
    const f = simularApi({ ...rotas, 'POST /api/lab/quiz/temas': { status: 201, corpo: { id: 't4' } } });
    abrir('/quiz/acervo?tema=t1');
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tema' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Nome do tema'), 'Salvamento em altura');
    await userEvent.selectOptions(within(janela).getByLabelText('Dentro de'), 't1');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar o tema' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/lab/quiz/temas')).toEqual({ nome: 'Salvamento em altura', temaPaiId: 't1', unidadeId: 'u-1sb' }));
  });

  it('cria um baralho no tema', async () => {
    const f = simularApi({ ...rotas, 'POST /api/lab/quiz/baralhos': { status: 201, corpo: { id: 'b3' } } });
    abrir('/quiz/acervo?tema=t1');
    await userEvent.click(await screen.findByRole('button', { name: 'Novo baralho' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Nome do baralho'), 'Sinais de afogamento');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar o baralho' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/lab/quiz/baralhos')).toEqual({ temaId: 't1', nome: 'Sinais de afogamento' }));
  });

  it('"Ver e pegar" mostra os baralhos de baixo e faz a cópia no tema', async () => {
    const f = simularApi({ ...rotas, 'POST /api/lab/quiz/baralhos/b9/copiar': { status: 201, corpo: { id: 'b10' } } });
    abrir('/quiz/acervo?tema=t1');
    expect(await screen.findByText('Das unidades de baixo: 1 baralho.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver e pegar' }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByRole('listitem')).toHaveTextContent('Nós e amarrações');
    expect(within(janela).getByRole('listitem')).toHaveTextContent('6 perguntas, 2ª SB');
    await userEvent.click(within(janela).getByRole('button', { name: 'Pegar Nós e amarrações, da 2ª SB' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/lab/quiz/baralhos/b9/copiar')).toEqual({ temaId: 't1' }));
    expect(await screen.findByText('Cópia criada em Salvamento.')).toBeInTheDocument();
  });

  it('"Carregar planilha" mostra a prévia e grava as prontas', async () => {
    const PREVIA: PreviaDaPlanilha = {
      linhas: [
        { linha: 2, pergunta: 'Ao avistar a vítima, o que vem primeiro?', certa: 'B', tempo: '20', erro: null },
        { linha: 4, pergunta: 'O que levar na aproximação?', certa: 'E', tempo: '20', erro: 'A certa é "E", mas só existem A a D.' },
      ],
      prontas: 1, comErro: 1,
    };
    const f = simularApi({ ...rotas, 'POST /api/lab/quiz/baralhos/b1/planilha/previa': { status: 200, corpo: PREVIA }, 'POST /api/lab/quiz/baralhos/b1/planilha/gravar': { status: 200, corpo: { gravados: 1 } } });
    abrir('/quiz/acervo?tema=t1');
    await userEvent.click(within(await doBaralho('Abordagem da vítima')).getByRole('button', { name: 'Carregar planilha' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.upload(within(janela).getByLabelText('Arquivo da planilha (.xlsx)'), new File(['x'], 'perguntas.xlsx'));
    await userEvent.click(within(janela).getByRole('button', { name: 'Ver a prévia' }));
    expect(await within(janela).findByText('2 linhas: 1 pronta, 1 com erro.')).toBeInTheDocument();
    const linhas = within(within(janela).getByRole('table')).getAllByRole('row');
    expect(linhas[2]).toHaveTextContent('A certa é "E", mas só existem A a D.');
    await userEvent.click(within(janela).getByRole('button', { name: 'Gravar a 1 pronta' }));
    expect(await screen.findByText('1 pergunta gravada.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/lab/quiz/baralhos/b1/planilha/gravar')).toBe(1);
  });

  it('"Ver perguntas" mostra a certa; dá para pôr e tirar pergunta', async () => {
    const f = simularApi({ ...rotas, 'POST /api/lab/quiz/baralhos/b1/cartoes': { status: 201, corpo: { id: 'c2' } }, 'DELETE /api/lab/quiz/cartoes/c1': { status: 204 } });
    abrir('/quiz/acervo?tema=t1');
    const abordagem = await doBaralho('Abordagem da vítima');
    await userEvent.click(within(abordagem).getByRole('button', { name: 'Ver perguntas' }));
    expect(await within(abordagem).findByText('Certa: B, Um flutuador. 20 s.')).toBeInTheDocument();
    await userEvent.click(within(abordagem).getByRole('button', { name: 'Nova pergunta' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Pergunta'), 'A vítima em pânico é abordada de frente.');
    await userEvent.type(within(janela).getByLabelText('A'), 'Verdadeiro');
    await userEvent.type(within(janela).getByLabelText('B'), 'Falso');
    await userEvent.selectOptions(within(janela).getByLabelText('Certa'), 'B');
    await userEvent.clear(within(janela).getByLabelText('Tempo (segundos)'));
    await userEvent.type(within(janela).getByLabelText('Tempo (segundos)'), '15');
    await userEvent.click(within(janela).getByRole('button', { name: 'Gravar a pergunta' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/lab/quiz/baralhos/b1/cartoes')).toEqual({ pergunta: 'A vítima em pânico é abordada de frente.', a: 'Verdadeiro', b: 'Falso', c: null, d: null, certa: 'B', tempoSegundos: 15 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(within(abordagem).getByRole('button', { name: 'Tirar a pergunta "O que levar na aproximação?"' }));
    await responderConfirmacao('Tirar');
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/lab/quiz/cartoes/c1')).toBe(1));
  });

  it('o Acervo aparece no menu só para quem cuida da Instrução', async () => {
    simularApi({ ...rotas, '/api/eu': { status: 200, corpo: SO_ESCALAS }, '/api/lab/eu': { status: 200, corpo: SO_ESCALAS }, '/api/lab/quiz/salas-abertas': { status: 200, corpo: [] } });
    abrir('/quiz');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(menu).getByRole('link', { name: 'Deficiências' })).toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Acervo' })).toBeNull();
  });
});

describe('as deficiências', () => {
  const MINHAS: DeficienciasDoQuiz = {
    militar: { id: 'm1', nome: 'SD ANDRADE' }, meses: 3,
    porTema: [{ tema: 'Desencarceramento', acerto: 38, respostas: 8 }, { tema: 'Salvamento', acerto: 71, respostas: 7 }],
    maisErra: [{ pergunta: 'Qual a sequência de estabilização do veículo?', tema: 'Desencarceramento', errou: 3, de: 3 }],
  };
  const DE_OUTRO: DeficienciasDoQuiz = { militar: { id: 'm2', nome: 'SD BRAVO' }, meses: 3, porTema: [], maisErra: [] };

  /** As minhas ou, com `?militarId=m2`, as do outro (o `simularApi` não olha a query). */
  function api(extra: Parameters<typeof simularApi>[0]) {
    const f = simularApi({ ...rotas, ...extra });
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      if (url.pathname === '/api/lab/quiz/deficiencias') return new Response(JSON.stringify(url.searchParams.get('militarId') === 'm2' ? DE_OUTRO : MINHAS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    return f;
  }

  it('o acerto por tema e o que mais erra; quem cuida da Instrução escolhe de quem', async () => {
    api({ '/api/lab/quiz/deficiencias/militares': { status: 200, corpo: [{ id: 'm2', nome: 'SD BRAVO' }] } });
    abrir('/quiz/deficiencias');
    expect(await screen.findByRole('heading', { name: 'SD ANDRADE, últimos 3 meses' })).toBeInTheDocument();
    const temas = within(screen.getByRole('list', { name: 'Acerto por tema' })).getAllByRole('listitem');
    expect(temas.map((x) => x.textContent)).toEqual(['Desencarceramento38%', 'Salvamento71%']);
    expect(within(screen.getByRole('list', { name: 'O que mais erra' })).getByRole('listitem')).toHaveTextContent('Desencarceramento, errou 3 de 3');
    await userEvent.selectOptions(await screen.findByLabelText('De quem'), 'm2');
    expect(await screen.findByRole('heading', { name: 'SD BRAVO, últimos 3 meses' })).toBeInTheDocument();
    expect(screen.getByText('Nenhuma resposta nos últimos 3 meses.')).toBeInTheDocument();
  });

  it('quem não cuida da Instrução vê só as dele, sem escolher', async () => {
    api({ '/api/lab/quiz/deficiencias/militares': { status: 403, corpo: { erro: 'Você não cuida da Instrução desta unidade.' } } });
    abrir('/quiz/deficiencias');
    expect(await screen.findByRole('heading', { name: 'SD ANDRADE, últimos 3 meses' })).toBeInTheDocument();
    expect(screen.queryByLabelText('De quem')).toBeNull();
  });
});
