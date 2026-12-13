import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardarPesquisa, lerUltimas } from '@/lib/ultimas-pesquisas';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.102.8, Tarefa 2: as últimas pesquisas da tela inicial. Até 4 atalhos, o mais recente primeiro, sem repetir, no navegador (localStorage, chave `busca-da-inicial:<id da conta>`).
const CONTA = 'u1';
const CHAVE = `busca-da-inicial:${CONTA}`;
const ROTULO = 'Buscar militar, escala, documento ou sistema';
const gravadas = () => JSON.parse(localStorage.getItem(CHAVE) ?? 'null');

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('a memória das últimas pesquisas', () => {
  it('guardar 5 textos deixa os 4 últimos, o mais recente primeiro', () => {
    for (const t of ['um', 'dois', 'tres', 'quatro', 'cinco']) guardarPesquisa(CONTA, t);
    expect(lerUltimas(CONTA)).toEqual(['cinco', 'quatro', 'tres', 'dois']);
    expect(gravadas()).toEqual(['cinco', 'quatro', 'tres', 'dois']);
  });

  it('o texto repetido sobe para o começo e não se repete, mesmo com outra caixa ou sem acento', () => {
    for (const t of ['escala', 'SEI', 'falcão']) guardarPesquisa(CONTA, t);
    guardarPesquisa(CONTA, 'FALCAO');
    guardarPesquisa(CONTA, 'sei');
    expect(lerUltimas(CONTA)).toEqual(['sei', 'FALCAO', 'escala']);
  });

  it('guarda o texto sem os espaços das pontas e ignora o texto vazio', () => {
    guardarPesquisa(CONTA, '  defen  ');
    guardarPesquisa(CONTA, '   ');
    guardarPesquisa(CONTA, '');
    expect(lerUltimas(CONTA)).toEqual(['defen']);
  });

  it('cada conta tem as suas', () => {
    guardarPesquisa('u1', 'defen');
    guardarPesquisa('u2', 'sei');
    expect(lerUltimas('u1')).toEqual(['defen']);
    expect(lerUltimas('u2')).toEqual(['sei']);
  });

  it('o que está guardado e não é uma lista de textos conta como vazio', () => {
    for (const lixo of ['isto não é json', '{"a":1}', '[1,2,{"x":1}]', 'null']) {
      localStorage.setItem(CHAVE, lixo);
      expect(lerUltimas(CONTA), lixo).toEqual([]);
    }
    localStorage.setItem(CHAVE, JSON.stringify(['a', 7, 'b', '', 'c', 'd', 'e']));
    expect(lerUltimas(CONTA)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('o texto comprido é cortado em 80 letras', () => {
    guardarPesquisa(CONTA, 'x'.repeat(200));
    expect(lerUltimas(CONTA)[0]).toHaveLength(80);
  });

  // Review Focus 4
  it('com o armazenamento bloqueado, ler devolve [] e guardar não quebra', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    expect(lerUltimas(CONTA)).toEqual([]);
    expect(() => guardarPesquisa(CONTA, 'defen')).not.toThrow();
  });

  it('se nem o `localStorage` existe (a janela o recusa), também não quebra', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    expect(lerUltimas(CONTA)).toEqual([]);
    expect(() => guardarPesquisa(CONTA, 'defen')).not.toThrow();
  });
});

describe('a linha "Últimas pesquisas" na foto da tela inicial', () => {
  const abrirBusca = async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    const router = abrir('/');
    const caixa = await screen.findByRole('combobox', { name: ROTULO });
    return { router, caixa };
  };
  const linha = () => screen.queryByRole('group', { name: 'Últimas pesquisas' });
  const atalhos = () => within(linha()!).getAllByRole('button').map((b) => b.textContent);

  it('sem pesquisa guardada, a linha não aparece', async () => {
    await abrirBusca();
    expect(linha()).toBeNull();
    expect(screen.queryByText('Últimas pesquisas')).toBeNull();
  });

  it('com pesquisas guardadas, mostra até 4 atalhos, a mais recente primeiro', async () => {
    localStorage.setItem(CHAVE, JSON.stringify(['defen', 'sei', 'falcão', 'escala', 'quinta']));
    await abrirBusca();
    expect(atalhos()).toEqual(['defen', 'sei', 'falcão', 'escala']);
  });

  it('clicar num atalho põe o texto na busca, abre a lista e leva o foco à caixa', async () => {
    localStorage.setItem(CHAVE, JSON.stringify(['defen', 'esc']));
    const { caixa } = await abrirBusca();
    await userEvent.click(within(linha()!).getByRole('button', { name: 'esc' }));
    expect(caixa).toHaveValue('esc');
    expect(caixa).toHaveFocus();
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expect(caixa).toHaveAttribute('aria-expanded', 'true');
  });

  it('escolher um resultado guarda o texto buscado; só digitar, não', async () => {
    const { caixa, router } = await abrirBusca();
    await userEvent.type(caixa, 'es');
    await screen.findByRole('listbox');
    expect(gravadas()).toBeNull();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/'));
    expect(gravadas()).toEqual(['es']);
  });

  it('escolher com o clique também guarda, e o texto vai sem os espaços das pontas', async () => {
    const { caixa, router } = await abrirBusca();
    await userEvent.type(caixa, ' es ');
    await userEvent.click((await screen.findAllByRole('option'))[0]!);
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/'));
    expect(gravadas()).toEqual(['es']);
  });

  // Review Focus 4: a busca funciona e a linha some
  it('com o armazenamento bloqueado, a busca funciona e a linha das últimas some', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    const { caixa, router } = await abrirBusca();
    expect(linha()).toBeNull();
    await userEvent.type(caixa, 'es');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/'));
  });

  // Review Focus 5: o celular (jsdom não desenha: confere as classes que fazem a linha rolar para o lado e a caixa ter 50 px, sem "Ctrl K")
  it('no celular a linha rola para o lado e a busca tem 50 px, sem "Ctrl K"', async () => {
    localStorage.setItem(CHAVE, JSON.stringify(['defen', 'sei']));
    const { caixa } = await abrirBusca();
    const trilho = within(linha()!).getAllByRole('button')[0]!.parentElement!;
    expect(trilho).toHaveClass('max-md:overflow-x-auto');
    // numa coluna que quebra, a linha mede pelo conteúdo e a página ganha rolagem lateral (visto a 390 px): no celular a coluna não quebra
    expect(linha()).toHaveClass('max-md:flex-col', 'max-md:flex-nowrap');
    for (const b of within(linha()!).getAllByRole('button')) expect(b, b.textContent ?? '').toHaveClass('shrink-0', 'whitespace-nowrap');
    const caixaDeBusca = caixa.closest('label')!;
    expect(caixaDeBusca).toHaveClass('h-[50px]', 'md:h-14');
    expect(screen.getByText('Ctrl K')).toHaveClass('hidden', 'md:inline');
  });

  it('o atalho de um texto comprido mostra o texto inteiro na dica', async () => {
    const longo = 'Escala Defensoria Pública de dezembro de dois mil e vinte e seis';
    localStorage.setItem(CHAVE, JSON.stringify([longo]));
    await abrirBusca();
    expect(within(linha()!).getByRole('button', { name: longo })).toHaveAttribute('title', longo);
  });
});
