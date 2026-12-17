// 6.252: o modo Funções do Painel do mês (item 227). Dados fictícios (apoio-painel-do-mes): a ABT tem Motorista e Chefe; a ACO, só Motorista; "Sem função" não tem guarnição.
// Total do mês, todas as guarnições: Motorista 1.152 h, Chefe 756 h, Sem função 396 h (2.304 h); no dia 12, 72 + 36 + 36 = 144 h.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PALETA_DE_GUARNICAO, SEM_FUNCAO } from '@/lib/painel-do-mes-cores';
import { abrir } from './apoio';
import { apiDoPainel, PAINEL, VAZIO } from './apoio-painel-do-mes';
import { fixarHoje } from './relogio-fixo';

fixarHoje();
const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
  localStorage.clear();
});

const abrirPainel = async (painel = PAINEL) => {
  apiDoPainel(painel);
  abrir('/painel-do-mes?mes=2026-12');
  await waitFor(() => expect(document.querySelector('[data-leitura]')).not.toBeNull());
};
const modo = (nome: string) => within(screen.getByRole('group', { name: 'Modo' })).getByRole('button', { name: nome });
const noModoFuncoes = async (painel = PAINEL) => {
  await abrirPainel(painel);
  await userEvent.click(modo('Funções'));
};
const frase = () => document.querySelector('[data-leitura]') as HTMLElement;
const legenda = () => within(screen.getByRole('group', { name: 'Itens no gráfico' }));
const itens = () => legenda().getAllByRole('button').map((b) => b.textContent);
const item = (nome: string) => legenda().getByRole('button', { name: new RegExp(`^${nome}`) });
const coluna = (d: number) => document.querySelectorAll<HTMLButtonElement>('button.pm-col')[d - 1]!;
const cor = (e: Element) => (e as HTMLElement).style.getPropertyValue('--c');
const seletor = () => screen.getByRole('combobox', { name: 'Guarnição' });
const detalhe = () => screen.getByRole('region', { name: 'Detalhe do dia' });

describe('o modo Funções', () => {
  it('aparece depois de Cotas, e o seletor de guarnição só existe nele, aberto em "Todas"', async () => {
    await abrirPainel();
    expect(within(screen.getByRole('group', { name: 'Modo' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Serviços', 'Guarnições', 'Cotas', 'Funções']);
    expect(screen.queryByRole('combobox', { name: 'Guarnição' })).toBeNull();
    await userEvent.click(modo('Funções'));
    expect(modo('Funções')).toHaveAttribute('aria-pressed', 'true');
    expect(seletor()).toHaveValue('');
    expect(within(seletor()).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todas', 'ACO', 'ABT']);
    await userEvent.click(modo('Guarnições'));
    expect(screen.queryByRole('combobox', { name: 'Guarnição' })).toBeNull();
  });

  it('a legenda lista as funções, cada uma com as horas do mês, e "Sem função" vem listrado e por último', async () => {
    await noModoFuncoes();
    expect(itens()).toEqual(['Chefe 756 h', 'Motorista 1.152 h', 'Sem função 396 h']);
    expect(cor(item('Chefe'))).toBe(PALETA_DE_GUARNICAO[0]);
    expect(cor(item('Motorista'))).toBe(PALETA_DE_GUARNICAO[1]);
    expect(cor(item('Sem função'))).toBe(SEM_FUNCAO);
    expect(item('Sem função').querySelector('i')).toHaveClass('listrado');
    // a legenda diz o que fica de fora, como no modo Guarnições
    expect(screen.getByText('Expediente e Sobreaviso não usam guarnição e ficam de fora.')).toBeInTheDocument();
  });

  it('com "Todas" a função soma as guarnições: o dia 12 tem Motorista 72 h (36 da ABT e 36 da ACO)', async () => {
    await noModoFuncoes();
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 144 h');
    await userEvent.click(coluna(12));
    const regiao = within(detalhe());
    expect(regiao.getByText('Motorista').closest('li')).toHaveTextContent('72 h · 6 militares');
    expect(regiao.getByText('Chefe').closest('li')).toHaveTextContent('36 h · 3 militares');
    expect(regiao.getByText('Sem função').closest('li')).toHaveTextContent('36 h · 3 militares');
  });

  it('escolhendo uma guarnição, a função conta só a dela e as que ela não tem somem da legenda', async () => {
    await noModoFuncoes();
    await userEvent.selectOptions(seletor(), 'ACO');
    expect(itens()).toEqual(['Motorista 396 h', 'Sem função 0 h']);
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 36 h');
    await userEvent.selectOptions(seletor(), 'ABT');
    expect(itens()).toEqual(['Chefe 756 h', 'Motorista 756 h', 'Sem função 0 h']);
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 72 h');
  });

  it('desligar uma função tira a barra dela e muda o dia; ligar de novo devolve', async () => {
    await noModoFuncoes();
    await userEvent.click(item('Motorista'));
    expect(item('Motorista')).toHaveAttribute('aria-pressed', 'false');
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 72 h');
    expect(frase()).toHaveTextContent('Dezembro tem 1.152 h escaladas nas funções ligadas. A que mais teve foi Chefe (756 h). Ficaram 396 h sem função.');
    await userEvent.click(item('Motorista'));
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 144 h');
  });

  it('a troca de guarnição com a função desligada não quebra: a que some deixa de contar, e a escolha volta quando ela existe', async () => {
    await noModoFuncoes();
    await userEvent.click(item('Chefe'));
    await userEvent.selectOptions(seletor(), 'ACO');
    // o Chefe não existe na ACO: a legenda não o tem, e o dia conta as que estão ligadas
    expect(itens()).toEqual(['Motorista 396 h', 'Sem função 0 h']);
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 36 h');
    await userEvent.selectOptions(seletor(), '');
    expect(item('Chefe')).toHaveAttribute('aria-pressed', 'false');
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 108 h');
  });

  it('não desenha a média nem o dia mais cheio e o mais vazio, e a frase só diz o que está escalado', async () => {
    await noModoFuncoes();
    expect(frase()).toHaveTextContent('Dezembro tem 2.304 h escaladas nas funções ligadas. A que mais teve foi Motorista (1.152 h). Ficaram 396 h sem função.');
    expect(frase().textContent).not.toMatch(/média|mais cheio|mais vazio|mínimo/);
    expect(document.querySelector('.pm-media')).toBeNull();
    expect(document.querySelector('.pico, .vale')).toBeNull();
    expect(document.querySelector('.pm-pe')!.textContent).not.toMatch(/média/);
    await userEvent.click(coluna(12));
    expect(detalhe().textContent).not.toMatch(/da média|do ritmo/);
  });

  it('o mês sem nenhuma escalação deixa a legenda com zero horas e nenhuma barra', async () => {
    await noModoFuncoes(VAZIO);
    expect(itens()).toEqual(['Sem função 0 h']);
    expect(document.querySelectorAll('button.pm-col')).toHaveLength(0);
    expect(screen.getByText('Nada lançado neste mês')).toBeInTheDocument();
  });

  it('o dia sem ninguém fica sem barra', async () => {
    const semDia5 = { ...PAINEL, dias: PAINEL.dias.map((d) => (d.data.endsWith('-05') ? { ...d, porFuncao: [] } : d)) };
    await noModoFuncoes(semDia5);
    expect(coluna(5).style.getPropertyValue('--h-barra')).toBe('0%');
    expect([...coluna(5).querySelectorAll<HTMLElement>('.pm-fatia')].every((f) => f.style.height === '0%')).toBe(true);
    expect(coluna(6).style.getPropertyValue('--h-barra')).not.toBe('0%');
  });

  it('a função da legenda acende a barra dela (as outras esmaecem), como as outras chaves', async () => {
    await noModoFuncoes();
    expect([...coluna(1).querySelectorAll('.pm-fatia')].map((f) => f.getAttribute('data-item'))).toEqual(['chefe', 'motorista', 'sem função']);
    await userEvent.hover(item('Chefe'));
    expect(new Set([...document.querySelectorAll('.apagada')].map((e) => e.getAttribute('data-item')))).toEqual(new Set(['motorista', 'sem função']));
  });
});

describe('as escolhas do modo Funções', () => {
  it('o aparelho lembra o modo, a guarnição e as funções ligadas', async () => {
    await noModoFuncoes();
    await userEvent.selectOptions(seletor(), 'ABT');
    await userEvent.click(item('Chefe'));
    cleanup();
    await abrirPainel();
    expect(modo('Funções')).toHaveAttribute('aria-pressed', 'true');
    expect(seletor()).toHaveDisplayValue('ABT');
    expect(item('Chefe')).toHaveAttribute('aria-pressed', 'false');
    expect(item('Motorista')).toHaveAttribute('aria-pressed', 'true');
  });

  it('as escolhas guardadas antes do modo Funções (sem ele) abrem com "Todas" e as funções ligadas', async () => {
    localStorage.setItem('painel-do-mes:u1', JSON.stringify({ modo: 'guarnicoes', medida: 'horas', ligados: { servicos: {}, guarnicoes: { abt: false }, cotas: {} }, estados: { rascunho: true, previa: true, publicada: true, retificada: true } }));
    await abrirPainel();
    expect(modo('Guarnições')).toHaveAttribute('aria-pressed', 'true');
    expect(item('ABT')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(modo('Funções'));
    expect(seletor()).toHaveValue('');
    expect(itens()).toEqual(['Chefe 756 h', 'Motorista 1.152 h', 'Sem função 396 h']);
    expect(legenda().getAllByRole('button').every((b) => b.getAttribute('aria-pressed') === 'true')).toBe(true);
  });

  it('uma guarnição guardada que não existe neste mês vale como "Todas"', async () => {
    localStorage.setItem('painel-do-mes:u1', JSON.stringify({ modo: 'funcoes', guarnicaoDasFuncoes: 'extinta' }));
    await abrirPainel();
    expect(seletor()).toHaveValue('');
    expect(itens()).toEqual(['Chefe 756 h', 'Motorista 1.152 h', 'Sem função 396 h']);
  });
});

describe('o modo Funções no celular', () => {
  it('as barras ficam deitadas, sem a marca da média, e tocar num dia abre o detalhe na folha', async () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    await noModoFuncoes();
    expect(document.querySelectorAll('button.pm-col')).toHaveLength(0);
    const linhas = [...document.querySelectorAll<HTMLButtonElement>('button.pm-linha')];
    expect(linhas).toHaveLength(31);
    expect(document.querySelector('.pm-linha .med')).toBeNull();
    expect(document.querySelector('.pm-linha.pico, .pm-linha.vale')).toBeNull();
    await userEvent.click(linhas[11]!);
    const folha = await screen.findByRole('dialog');
    expect(within(folha).getByText('Motorista').closest('li')).toHaveTextContent('72 h · 6 militares');
  });
});
