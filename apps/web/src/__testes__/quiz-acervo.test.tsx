import type { DeficienciasDoQuiz } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi, SO_ESCALAS } from './apoio';

// 6.118, Task 5 (e 6.245.1: o acervo do quiz virou o Acervo das Instruções, testado em acervo.test.tsx): as deficiências no site e o menu do quiz. Só no real. Dados fictícios (D7).
const rotas = { '/api/eu': { status: 200, corpo: EU_EXEMPLO } } as const;

beforeEach(() => {
  sessionStorage.clear();
});
afterEach(() => {
  sessionStorage.clear();
});

describe('o menu do quiz', () => {
  it('o Acervo é item do menu das Instruções para todos que as veem, e leva ao acervo único (/instrucoes/acervo)', async () => {
    simularApi({ ...rotas, '/api/eu': { status: 200, corpo: SO_ESCALAS }, '/api/quiz/salas-abertas': { status: 200, corpo: [] } });
    abrir('/quiz');
    const menu = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(menu).getByRole('link', { name: 'Deficiências' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Acervo' })).toHaveAttribute('href', '/instrucoes/acervo');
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
      if (url.pathname === '/api/quiz/deficiencias') return new Response(JSON.stringify(url.searchParams.get('militarId') === 'm2' ? DE_OUTRO : MINHAS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    return f;
  }

  it('o acerto por tema e o que mais erra; quem cuida da Instrução escolhe de quem', async () => {
    api({ '/api/quiz/deficiencias/militares': { status: 200, corpo: [{ id: 'm2', nome: 'SD BRAVO' }] } });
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
    api({ '/api/quiz/deficiencias/militares': { status: 403, corpo: { erro: 'Você não cuida da Instrução desta unidade.' } } });
    abrir('/quiz/deficiencias');
    expect(await screen.findByRole('heading', { name: 'SD ANDRADE, últimos 3 meses' })).toBeInTheDocument();
    expect(screen.queryByLabelText('De quem')).toBeNull();
  });
});
