import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import type { MeuServico } from 'contratos';
import { describe, expect, it } from 'vitest';
import { ProximosServicos } from '@/componentes/inicio/ProximosServicos';
import { corLegivel } from '@/lib/cores';
import { diaDaSemanaCurto, diaDaSemanaLongo, diaDoMes, emServicoAgora, horarioCurto, rotuloDoCartao } from '@/lib/proximos-servicos';

// 6.55 e 6.102.1: o texto dos próximos serviços e as placas. Datas e nomes fictícios.
const servico = (data: string, extra: Partial<MeuServico> = {}): MeuServico => ({
  alocacaoId: `a-${data}`, data, inicio: '07:00', fim: '19:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada', emRetificacao: false, dosOficiais: false,
  guarnicao: 'ABT', funcao: 'Combatente', composicao: [], ...extra,
});

describe('o texto dos cartões', () => {
  it('o dia da semana, curto e por extenso', () => {
    expect(diaDaSemanaCurto('2026-11-26')).toBe('qui');
    expect(diaDaSemanaCurto('2026-11-28')).toBe('sáb');
    expect(diaDaSemanaCurto('2026-11-29')).toBe('dom');
    expect(diaDaSemanaLongo('2026-11-26')).toBe('quinta');
    expect(diaDaSemanaLongo('2026-11-28')).toBe('sábado');
  });

  it('o dia do mês: "1º" no dia 1, nos outros só o número (a virada de mês)', () => {
    expect(diaDoMes('2026-12-01')).toBe('1º');
    expect(diaDoMes('2026-12-02')).toBe('2');
    expect(diaDoMes('2026-11-30')).toBe('30');
    expect(diaDoMes('2026-11-26')).toBe('26');
  });

  it('o horário: sem minutos, com minutos, fim à meia-noite e turno que vira o dia', () => {
    expect(horarioCurto('07:00', '19:00')).toBe('7h às 19h');
    expect(horarioCurto('07:30', '19:30')).toBe('7h30 às 19h30');
    expect(horarioCurto('16:00', '00:00')).toBe('16h às 24h');
    expect(horarioCurto('19:00', '07:00')).toBe('19h às 7h');
    expect(horarioCurto('08:05', '17:00')).toBe('8h05 às 17h');
    // o dia todo: do meio-dia da meia-noite à meia-noite seguinte (pool 36 g)
    expect(horarioCurto('00:00', '00:00')).toBe('0h às 24h');
  });

  it('o rótulo de leitura de tela: dia da semana por extenso, dia, serviço e horário', () => {
    expect(rotuloDoCartao(servico('2026-11-26'))).toBe('quinta, 26, Pronto, das 7h às 19h');
    expect(rotuloDoCartao(servico('2026-12-01', { servico: 'JES', inicio: '08:00', fim: '17:00' }))).toBe('terça, 1º, JES, das 8h às 17h');
  });
});

const em = (iso: string) => new Date(`${iso}-03:00`);

describe('em serviço agora (6.102.1)', () => {
  const dia = { data: '2026-12-02', inicio: '07:00', fim: '19:00' };

  it('acende o serviço em andamento', () => {
    expect(emServicoAgora(dia, em('2026-12-02T10:00:00'))).toBe(true);
    expect(emServicoAgora(dia, em('2026-12-02T07:00:00'))).toBe(true);
  });

  it('não acende antes do início nem no fim', () => {
    expect(emServicoAgora(dia, em('2026-12-02T06:59:00'))).toBe(false);
    expect(emServicoAgora(dia, em('2026-12-02T19:00:00'))).toBe(false);
  });

  it('acende o serviço que começou ontem e ainda não acabou', () => {
    const noite = { data: '2026-12-01', inicio: '19:00', fim: '07:00' };
    expect(emServicoAgora(noite, em('2026-12-02T02:00:00'))).toBe(true);
    expect(emServicoAgora(noite, em('2026-12-02T07:00:00'))).toBe(false);
  });

  it('o de 24 h, das 07:00 às 07:00, vale até as 07:00 do dia seguinte', () => {
    const inteiro = { data: '2026-12-01', inicio: '07:00', fim: '07:00' };
    expect(emServicoAgora(inteiro, em('2026-12-02T06:59:00'))).toBe(true);
    expect(emServicoAgora(inteiro, em('2026-12-02T07:00:00'))).toBe(false);
    expect(emServicoAgora(inteiro, em('2026-12-01T06:59:00'))).toBe(false);
  });
});

/** A faixa sozinha, com um roteador de memória (ela tem um link). */
const emRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const desenhar = async (servicos: MeuServico[], agora = em('2026-11-20T10:00:00')) => {
  const raiz = createRootRoute({ component: () => <ProximosServicos servicos={servicos} agora={agora} /> });
  render(<RouterProvider router={createRouter({ routeTree: raiz, history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);
  return screen.findByRole('region', { name: 'Seus próximos serviços' });
};

describe('as placas', () => {
  const placaDe = (secao: HTMLElement, rotulo: string) => within(secao).getByRole('button', { name: `${rotulo}. Abrir o serviço` });

  it('mostra o título, uma placa por serviço com o rótulo de leitura e as quatro informações', async () => {
    const secao = await desenhar([servico('2026-11-26'), servico('2026-12-01', { inicio: '19:00', fim: '07:00', turno: 'A' })]);
    expect(within(secao).getByRole('heading', { name: 'Seus próximos serviços' })).toBeInTheDocument();
    const lista = within(secao).getByRole('list');
    // o título é lido uma vez só: a seção leva o nome e a lista não repete (pool 36 f)
    expect(lista).not.toHaveAttribute('aria-labelledby');
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    const primeiro = placaDe(secao, 'quinta, 26, Pronto, das 7h às 19h');
    for (const texto of ['qui', '26', 'Pronto', '7h às 19h']) expect(primeiro).toHaveTextContent(texto);
    expect(placaDe(secao, 'terça, 1º, Pronto, das 19h às 7h')).toHaveTextContent('1º');
    // o rótulo é um texto só para a leitura de tela (o nome do botão); o desenho da placa fica escondido dela
    expect(primeiro.querySelector('[aria-hidden]')).not.toBeNull();
    expect(within(primeiro).getByText('26').className).toMatch(/font-numero/);
  });

  it('o fio de cima de cada placa é a cor do serviço (a ajustada para leitura, 6.246), sobre o casco; nenhuma tem o contorno branco', async () => {
    const secao = await desenhar([servico('2026-11-26', { cor: '#3C5F9C' }), servico('2026-11-27')]);
    const [um, dois] = within(secao).getAllByRole('button', { name: /Abrir o serviço$/ });
    expect(um!.querySelector<HTMLElement>('[data-fio]')!.style.backgroundColor).toBe(emRgb(corLegivel('#3C5F9C').fundo));
    expect(um!.style.background).toBe('');
    for (const placa of [um!, dois!]) expect(placa.className).not.toMatch(/ring-/);
    expect(um!.className).toMatch(/bg-superficie/);
  });

  it('só a placa em andamento acende', async () => {
    const secao = await desenhar([servico('2026-12-01', { inicio: '19:00', fim: '07:00' }), servico('2026-12-02')], em('2026-12-02T02:00:00'));
    expect(within(secao).getAllByText('Em serviço agora')).toHaveLength(1);
    const [acesa, apagada] = within(secao).getAllByRole('button', { name: /Abrir o serviço$/ });
    expect(within(acesa!).getByText('Em serviço agora')).toBeInTheDocument();
    expect(acesa!.className).toMatch(/placa-acesa/);
    expect(apagada!.className).not.toMatch(/placa-acesa/);
    expect(acesa).toHaveAccessibleName('terça, 1º, Pronto, das 19h às 7h, em serviço agora. Abrir o serviço');
    // a lâmpada pulsa só com movimento permitido
    expect(acesa!.querySelector('[data-lampada]')!.className).toMatch(/motion-safe:animate-lampada/);
  });

  it('a placa de uma escala em prévia diz que é prévia; a publicada, não', async () => {
    const secao = await desenhar([servico('2026-11-26', { estado: 'previa' }), servico('2026-11-27')]);
    const [previa, publicada] = within(secao).getAllByRole('button', { name: /Abrir o serviço$/ });
    expect(within(previa!).getByText('Em prévia')).toBeInTheDocument();
    expect(previa).toHaveAccessibleName('quinta, 26, Pronto, das 7h às 19h, em prévia, pode mudar. Abrir o serviço');
    expect(within(publicada!).queryByText('Em prévia')).toBeNull();
    expect(publicada).toHaveAccessibleName('sexta, 27, Pronto, das 7h às 19h. Abrir o serviço');
  });

  it('a faixa leva para a minha escala', async () => {
    const secao = await desenhar([servico('2026-11-26')]);
    expect(within(secao).getByRole('link', { name: 'Ver a minha escala' })).toHaveAttribute('href', '/minha-escala');
  });

  it('o nome comprido é cortado com reticências e a placa tem largura fixa', async () => {
    const secao = await desenhar([servico('2026-11-26', { servico: 'Operação Verão Litoral Sul' })]);
    const item = within(secao).getByRole('listitem');
    const placa = within(item).getByRole('button');
    expect(placa.className).toMatch(/w-\[136px\]/);
    expect(item.className).toMatch(/flex-none/);
    expect(within(placa).getByText('Operação Verão Litoral Sul').className).toMatch(/truncate/);
  });

  it('a fila rola de lado, sem barra de rolagem visível no celular', async () => {
    const secao = await desenhar([servico('2026-11-26')]);
    const lista = within(secao).getByRole('list');
    expect(lista.className).toMatch(/overflow-x-auto/);
    // a barra só some no celular; no computador ela aparece (pool 36 e)
    expect(lista.className).toMatch(/max-md:\[scrollbar-width:none\]/);
    expect(lista.className).toMatch(/max-md:\[&::-webkit-scrollbar\]:hidden/);
    expect(lista.className).not.toMatch(/(^| )\[scrollbar-width:none\]/);
  });

  it('só desenha até seis, mesmo que cheguem mais', async () => {
    const secao = await desenhar(Array.from({ length: 7 }, (_, i) => servico(`2026-11-${String(20 + i).padStart(2, '0')}`)));
    expect(within(secao).getAllByRole('listitem')).toHaveLength(6);
  });

  it('sem serviço, diz que não há nenhum marcado, no lugar das placas', async () => {
    const secao = await desenhar([]);
    expect(within(secao).getByText('Nenhum serviço marcado para você.')).toBeInTheDocument();
    expect(within(secao).queryByRole('listitem')).toBeNull();
  });
});
