// 6.139: o Painel do mês no celular e o que responde ao toque, pelo mockup aprovado. Dados fictícios.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir } from './apoio';
import { apiDoPainel, PAINEL } from './apoio-painel-do-mes';
import { fixarHoje } from './relogio-fixo';

fixarHoje();
const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
  localStorage.clear();
});
const noCelular = () => {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
};

const JANEIRO = { ...PAINEL, mes: '2027-01', feriados: [], dias: PAINEL.dias.map((d) => ({ ...d, data: d.data.replace('2026-12', '2027-01') })) };
const abrirPainel = async () => {
  apiDoPainel(PAINEL, { 'GET /api/unidades/u-1sb/painel-do-mes/2027-01': { status: 200, corpo: JANEIRO } });
  abrir('/painel-do-mes?mes=2026-12');
  await waitFor(() => expect(document.querySelector('[data-leitura]')).not.toBeNull());
};
const linhas = () => [...document.querySelectorAll<HTMLButtonElement>('button.pm-linha')];
const coluna = (d: number) => document.querySelectorAll<HTMLButtonElement>('button.pm-col')[d - 1]!;
const item = (nome: string) => within(screen.getByRole('group', { name: 'Itens no gráfico' })).getByRole('button', { name: new RegExp(`^${nome}`) });
const apagadas = () => new Set([...document.querySelectorAll('.apagada')].map((e) => e.getAttribute('data-item')));

describe('no celular', () => {
  it('há uma linha por dia (as barras deitadas), com a média e os dias marcados', async () => {
    noCelular();
    await abrirPainel();
    expect(document.querySelectorAll('button.pm-col')).toHaveLength(0);
    expect(linhas()).toHaveLength(31);
    expect(linhas()[11]).toHaveAccessibleName('Sábado 12, 144 h');
    expect(linhas()[11]).toHaveClass('pico', 'fds');
    expect(linhas()[23]).toHaveClass('vale');
    expect(linhas()[7]!.querySelector('.pt')).toHaveAttribute('title', 'Nossa Senhora da Conceição');
    expect(linhas()[0]!.querySelector('.med')).not.toBeNull();
    const jes = linhas()[11]!.querySelector<HTMLElement>('[data-item="jes"]')!;
    expect(jes.style.getPropertyValue('--c')).toBe('#6E56A8');
    expect(Number.parseFloat(jes.style.getPropertyValue('--w'))).toBeGreaterThan(0);
    expect(document.querySelector('.pm-pe')).toHaveTextContent('Dia de serviço: das 08h às 08h.');
  });

  it('o detalhe do dia sobe numa folha, que o toque no véu e "Fechar" tiram', async () => {
    noCelular();
    await abrirPainel();
    await userEvent.click(linhas()[11]!);
    const folha = screen.getByRole('dialog', { name: 'Detalhe do dia' });
    expect(folha).toHaveAttribute('data-folha-de-baixo');
    expect(folha).toHaveTextContent('144 h');
    expect(within(folha).getByRole('link', { name: 'Ver na Grade' })).toBeInTheDocument();
    await userEvent.click(document.querySelector('.pm-veu')!);
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(linhas()[11]!);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('no tablet (de 768 a 1023 px)', () => {
  it('o gráfico de colunas não cabe: valem as barras deitadas e a folha', async () => {
    // nem celular (max-width: 767px) nem largura para as colunas (min-width: 1024px)
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    await abrirPainel();
    expect(document.querySelectorAll('button.pm-col')).toHaveLength(0);
    expect(linhas()).toHaveLength(31);
    await userEvent.click(linhas()[11]!);
    expect(screen.getByRole('dialog', { name: 'Detalhe do dia' })).toHaveTextContent('144 h');
  });
});

describe('o que responde ao toque', () => {
  it('passar o mouse num item da legenda esmaece os outros o mês inteiro', async () => {
    await abrirPainel();
    expect(apagadas().size).toBe(0);
    await userEvent.hover(item('JES'));
    expect(apagadas()).toEqual(new Set(['pronto', 'expediente', 'sobreaviso']));
    expect(coluna(1).querySelector('[data-item="jes"]')).not.toHaveClass('apagada');
    await userEvent.unhover(item('JES'));
    expect(apagadas().size).toBe(0);
  });

  it('passar o mouse numa coluna mostra a dica com o dia, o total, os militares e os itens', async () => {
    await abrirPainel();
    await userEvent.hover(coluna(12));
    const dica = screen.getByRole('tooltip');
    expect(dica).toHaveTextContent('Sábado 12');
    expect(dica).toHaveTextContent('144 h em 12 militares');
    expect(within(dica).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Pronto96 h', 'JES48 h']);
    await userEvent.unhover(coluna(12));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('a linha da média pulsa quando muda de altura, e não ao abrir', async () => {
    await abrirPainel();
    expect(document.querySelector('.pm-media span')).not.toHaveClass('pulsa');
    await userEvent.click(item('JES'));
    expect(document.querySelector('.pm-media span')).toHaveClass('pulsa');
  });

  it('trocar de mês faz o gráfico entrar pelo lado da seta', async () => {
    await abrirPainel();
    expect(document.querySelector('.pm-cols')!.className).not.toMatch(/desliza/);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(document.querySelector('[data-leitura]')).toHaveTextContent('Janeiro'));
    expect(document.querySelector('.pm-cols')).toHaveClass('pm-desliza-esq');
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(document.querySelector('[data-leitura]')).toHaveTextContent('Dezembro'));
    expect(document.querySelector('.pm-cols')).toHaveClass('pm-desliza-dir');
    // trocar de modo depois não desliza de novo: as colunas só crescem do chão
    await userEvent.click(within(screen.getByRole('group', { name: 'Modo' })).getByRole('button', { name: 'Guarnições' }));
    expect(document.querySelector('.pm-cols')!.className).not.toMatch(/desliza/);
  });

  it('com "menos movimento", nenhuma animação nem transição roda', async () => {
    const css = readFileSync(join(__dirname, '..', 'estilo-painel-do-mes.css'), 'utf8');
    const bloco = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(bloco).toContain('.pm *, .pm *::before, .pm *::after');
    expect(bloco).toContain('animation: none !important; transition: none !important;');
    // tudo o que se mexe está dentro de `.pm`, que a regra cobre
    noCelular();
    await abrirPainel();
    await userEvent.click(linhas()[11]!);
    for (const seletor of ['.pm-lista', '.pm-folha', '.pm-painel', '.pm-linha']) expect(document.querySelector(seletor)!.closest('.pm'), seletor).not.toBeNull();
  });
});
