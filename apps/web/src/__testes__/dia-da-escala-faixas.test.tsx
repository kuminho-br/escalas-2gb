import type { CardDaGuarnicao, DiaDaEscala, FaixaDoDia } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DiaDaEscalaVista } from '@/componentes/escala-do-mes/DiaDaEscala';

// 6.125, Task 4 (escolha 4C do mockup aprovado): nenhuma linha tracejada entre os turnos. O cabeçalho de cada turno (horário, letra, serviços e "N removidos") é uma faixa cinza, igual com os turnos
// empilhados ou lado a lado. Só aparência: a tela não confere onde cada turno caiu.
const card = (id: string): CardDaGuarnicao => ({ guarnicaoId: id, nome: `Guarnição ${id}`, viatura: null, prioridade: 1, completa: true, faltam: [], funcoes: [] });
const faixa = (inicio: string, fim: string, letra: 'A' | 'B' | 'C', guarnicoes: CardDaGuarnicao[], removidos: FaixaDoDia['removidos'] = []): FaixaDoDia => ({
  inicio, fim, noturna: inicio >= '20:00', turnos: [{ turnoId: `t-${letra}`, servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra }], guarnicoes, semPosto: [], removidos,
});
const dia = (faixas: FaixaDoDia[]): DiaDaEscala => ({ data: '2026-12-01', diaDaSemana: 2, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
const cabecalhos = () => [...document.querySelectorAll('[data-cabecalho-do-turno]')] as HTMLElement[];
const ESTILO_DE_LINHA = /border-dashed|border-t-\[|border-l-\[|xl:border|border-encaixe/;

describe('os turnos separados por faixas (6.125, escolha 4C)', () => {
  it('não há linha tracejada entre os turnos: nem com os turnos empilhados, nem lado a lado', () => {
    // empilhados: dois turnos com mais de uma guarnição ocupam a linha inteira
    const { unmount } = render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [card('1'), card('2')]), faixa('20:00', '08:00', 'B', [card('3'), card('4')])])} soVazias={false} />);
    for (const f of document.querySelectorAll('[data-faixa]')) expect(f.getAttribute('class')).not.toMatch(ESTILO_DE_LINHA);
    expect(document.querySelectorAll('[data-faixa]')).toHaveLength(2);
    unmount();
    // lado a lado: três turnos de uma guarnição só
    render(<DiaDaEscalaVista dia={dia([faixa('00:00', '08:00', 'A', [card('1')]), faixa('08:00', '16:00', 'B', [card('2')]), faixa('16:00', '00:00', 'C', [card('3')])])} soVazias={false} />);
    for (const f of document.querySelectorAll('[data-faixa]')) expect(f.getAttribute('class')).not.toMatch(ESTILO_DE_LINHA);
    expect(document.querySelectorAll('[data-faixa]')).toHaveLength(3);
    // nem no dia inteiro
    const secao = screen.getByRole('region', { name: 'Dia 1' });
    expect([secao, ...secao.querySelectorAll('*')].filter((e) => /border-dashed/.test(e.getAttribute('class') ?? '') && !e.matches('[data-barra-do-dia]'))).toEqual([]);
  });

  it('o cabeçalho de cada turno é uma faixa cinza, empilhado ou lado a lado', () => {
    const { unmount } = render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [card('1'), card('2')]), faixa('20:00', '08:00', 'B', [card('3'), card('4')])])} soVazias={false} />);
    expect(cabecalhos()).toHaveLength(2);
    unmount();
    render(<DiaDaEscalaVista dia={dia([faixa('00:00', '08:00', 'A', [card('1')]), faixa('08:00', '16:00', 'B', [card('2')]), faixa('16:00', '00:00', 'C', [card('3')])])} soVazias={false} />);
    expect(cabecalhos()).toHaveLength(3);
    // a mesma faixa em todos: fundo cinza do mockup, 8 px dos lados, 6 px em cima e embaixo e cantos de controle (6 px)
    for (const c of cabecalhos()) expect(c).toHaveClass('bg-faixa-do-turno', 'rounded-controle', 'px-2', 'py-1.5');
  });

  it('a faixa guarda o horário, a letra, as etiquetas dos serviços e o "N removidos": tudo no mesmo cabeçalho, com o texto de hoje (14 px, 600, letra condensada)', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [card('1')], [{ remocaoId: 'r1', militarId: 'm1', nomeGuerra: 'ALVES', servico: 'Pronto' }])])} soVazias={false} aoDesfazer={() => {}} />);
    const cab = cabecalhos()[0]!;
    expect(cab).toHaveClass('font-cond', 'text-sm', 'font-semibold', 'flex', 'flex-wrap', 'items-center', 'gap-x-2', 'gap-y-1');
    expect(within(cab).getByText('8h às 20h')).toBeInTheDocument();
    expect(within(cab).getByText('A')).toHaveClass('font-normal', 'text-apagado');
    expect(within(cab).getByText('Pronto').closest('[data-etiqueta]')).not.toBeNull();
    expect(within(cab).getByRole('button', { name: '1 removido' })).toBeInTheDocument();
  });

  // Review Focus 5: um turno só
  it('Review Focus 5: o dia com um turno só tem a mesma faixa cinza, sem divisória', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [card('1'), card('2')])])} soVazias={false} />);
    expect(cabecalhos()).toHaveLength(1);
    expect(cabecalhos()[0]).toHaveClass('bg-faixa-do-turno', 'rounded-controle', 'px-2', 'py-1.5');
    expect(document.querySelector('[data-faixa]')!.getAttribute('class')).not.toMatch(ESTILO_DE_LINHA);
  });

  // visto na conferência com o mockup: com três turnos lado a lado, o turno mais baixo esticava (a grade dos itens estica todos à altura do mais alto) e a faixa cinza do cabeçalho crescia junto
  it('a faixa não estica com o turno vizinho mais alto: o conteúdo do turno começa no alto (content-start), como o `align-content:start` do mockup', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('00:00', '08:00', 'A', []), faixa('08:00', '16:00', 'B', [card('2'), card('3')]), faixa('16:00', '00:00', 'C', [card('4')])])} soVazias={false} />);
    for (const c of cabecalhos()) expect(c.parentElement).toHaveClass('grid', 'content-start', 'gap-2');
  });

  it('o espaço entre os turnos é o de antes (16 px): a grade do dia mantém o intervalo', () => {
    render(<DiaDaEscalaVista dia={dia([faixa('08:00', '20:00', 'A', [card('1')]), faixa('20:00', '08:00', 'B', [card('2')])])} soVazias={false} />);
    expect(document.querySelector('[data-faixas-do-dia]')).toHaveClass('gap-4');
  });
});
