// 6.139: os modos Guarnições e Cotas do Painel do mês, pelo mockup aprovado. Dados fictícios.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { PALETA_DE_COTA, PALETA_DE_GUARNICAO, SEM_FUNCAO } from '@/lib/painel-do-mes-cores';
import { abrir } from './apoio';
import { apiDoPainel, dia, PAINEL } from './apoio-painel-do-mes';
import { fixarHoje } from './relogio-fixo';

fixarHoje();
afterEach(() => localStorage.clear());

const abrirPainel = async () => {
  apiDoPainel();
  const router = abrir('/painel-do-mes?mes=2026-12');
  await waitFor(() => expect(document.querySelector('[data-leitura]')).not.toBeNull());
  return router;
};
const modo = (nome: string) => within(screen.getByRole('group', { name: 'Modo' })).getByRole('button', { name: nome });
const noModo = async (nome: string) => {
  await abrirPainel();
  await userEvent.click(modo(nome));
};
const frase = () => document.querySelector('[data-leitura]') as HTMLElement;
const itens = () => within(screen.getByRole('group', { name: 'Itens no gráfico' })).getAllByRole('button');
const item = (nome: string) => within(screen.getByRole('group', { name: 'Itens no gráfico' })).getByRole('button', { name: new RegExp(`^${nome}`) });
const coluna = (d: number) => document.querySelectorAll<HTMLButtonElement>('button.pm-col')[d - 1]!;
const cor = (e: Element) => (e as HTMLElement).style.getPropertyValue('--c');
const media = () => document.querySelector('.pm-media')!.textContent;
const detalhe = () => screen.getByRole('region', { name: 'Detalhe do dia' });

describe('o modo Guarnições', () => {
  it('"Sem função" vem listrado e por último, e a legenda avisa que o Expediente e o Sobreaviso ficam de fora', async () => {
    await noModo('Guarnições');
    expect(modo('Guarnições')).toHaveAttribute('aria-pressed', 'true');
    expect(itens().map((b) => b.textContent)).toEqual(['ACO 396 h', 'ABT 1.512 h', 'Sem função 396 h']);
    expect(cor(itens()[2]!)).toBe(SEM_FUNCAO);
    expect(itens()[2]!.querySelector('i')).toHaveClass('listrado');
    expect(screen.getByText('Expediente e Sobreaviso não usam guarnição e ficam de fora.')).toBeInTheDocument();
    const fatias = [...coluna(1).querySelectorAll('.pm-fatia')].map((f) => f.getAttribute('data-item'));
    expect(fatias).toEqual(['aco', 'abt', 'sem função']);
  });

  it('a cor da guarnição segue a ordem da meta padrão', async () => {
    await noModo('Guarnições');
    expect(cor(item('ACO'))).toBe(PALETA_DE_GUARNICAO[0]);
    expect(cor(item('ABT'))).toBe(PALETA_DE_GUARNICAO[1]);
    expect(cor(coluna(1).querySelector('[data-item="abt"]')!)).toBe(PALETA_DE_GUARNICAO[1]);
  });

  it('a frase diz qual recebeu mais e quanto ficou sem função; o detalhe conta os militares distintos', async () => {
    await noModo('Guarnições');
    expect(frase()).toHaveTextContent('Dezembro tem 2.304 h nas guarnições ligadas, 74 h por dia em média. A que mais recebeu foi ABT (1.512 h). Ficaram 396 h sem função.');
    await userEvent.click(coluna(12));
    expect(detalhe()).toHaveTextContent('144 h');
    expect(detalhe()).toHaveTextContent('12 militares');
    expect(within(detalhe()).queryByRole('link', { name: 'Cotas do mês' })).toBeNull();
  });
});

describe('o modo Cotas', () => {
  it('Horas | Cotas começa em horas e troca a medida; a cor segue a prioridade', async () => {
    await noModo('Cotas');
    const medida = within(screen.getByRole('group', { name: 'Medir em' }));
    expect(medida.getByRole('button', { name: 'Horas' })).toHaveAttribute('aria-pressed', 'true');
    expect(cor(item('Bioma'))).toBe(PALETA_DE_COTA[0]);
    expect(cor(item('JES'))).toBe(PALETA_DE_COTA[1]);
    expect(item('JES')).toHaveTextContent('JES 33 de 48');
    expect(item('JES')).toHaveAttribute('title', '48 cotas no mês');
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 64 h');
    await userEvent.click(medida.getByRole('button', { name: 'Cotas' }));
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 6 cotas');
    expect(frase()).toHaveTextContent('Dezembro usou 35 das 60 cotas ligadas (58%): Bioma 2 de 12, JES 33 de 48.');
  });

  it('a linha vira o ritmo (a quantidade do mês dividida pelos dias)', async () => {
    await noModo('Cotas');
    // 12 × 8 h + 48 × 12 h = 672 h em 31 dias
    expect(media()).toBe('ritmo 22 h');
    await userEvent.click(within(screen.getByRole('group', { name: 'Medir em' })).getByRole('button', { name: 'Cotas' }));
    expect(media()).toBe('ritmo 1,9/dia');
    expect(document.querySelector('.pm-pe')).toHaveTextContent('ritmo: a quantidade do mês dividida pelos dias');
    await userEvent.click(item('Bioma'));
    expect(media()).toBe('ritmo 1,5/dia');
  });

  it('os dias com meta ganham o tracinho na altura da meta', async () => {
    await noModo('Cotas');
    expect(coluna(12).querySelector('.pm-meta')).toHaveAttribute('title', 'meta do dia: 48 h');
    expect(coluna(11).querySelector('.pm-meta')).toBeNull();
    expect(document.querySelector('.pm-pe')).toHaveTextContent('meta do dia da cota');
  });

  it('o detalhe do dia tem o atalho "Cotas do mês", que abre as cotas no mesmo mês', async () => {
    await noModo('Cotas');
    await userEvent.click(coluna(12));
    expect(detalhe()).toHaveTextContent('JES48 h · 4 cotas · meta do dia 4');
    expect(detalhe()).toHaveTextContent('Uma vaga preenchida consome uma cota (RN-33).');
    expect(within(detalhe()).getByRole('link', { name: 'Cotas do mês' })).toHaveAttribute('href', '/cotas?mes=2026-12');
    expect(PAINEL.cotas[1]!.metas[0]!.data).toBe(dia(12));
  });

  it('a frase muda com o modo', async () => {
    await noModo('Cotas');
    expect(frase()).toHaveTextContent('Dezembro usou 412 h das 672 h de cotas ligadas (61%): Bioma 16 de 96, JES 396 de 576. O dia que mais usou foi sáb 12 (64 h); o que menos, qui 24 (0 h).');
    await userEvent.click(modo('Serviços'));
    expect(frase()).toHaveTextContent('Dezembro tem 2.628 h lançadas');
  });
});

describe('as escolhas de cada modo', () => {
  it('trocar de modo guarda no aparelho o modo, a medida e os itens ligados de cada modo', async () => {
    await abrirPainel();
    await userEvent.click(item('JES'));
    await userEvent.click(modo('Cotas'));
    expect(item('JES')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(item('Bioma'));
    await userEvent.click(within(screen.getByRole('group', { name: 'Medir em' })).getByRole('button', { name: 'Cotas' }));
    cleanup();
    await abrirPainel();
    expect(modo('Cotas')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Bioma')).toHaveAttribute('aria-pressed', 'false');
    expect(within(screen.getByRole('group', { name: 'Medir em' })).getByRole('button', { name: 'Cotas' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(modo('Serviços'));
    expect(item('JES')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(modo('Guarnições'));
    expect(item('ABT')).toHaveAttribute('aria-pressed', 'true');
  });
});
