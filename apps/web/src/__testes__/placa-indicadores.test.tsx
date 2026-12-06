import type { OcupanteDaVaga } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlacaDoOcupante } from '@/componentes/escala-do-mes/CardDaGuarnicao';
import { Placa } from '@/componentes/Placa';

// 6.125, Task 2 (escolha 2B do mockup aprovado): o serviço vai num selo no canto de cima, com a cota e também o Pronto; o acúmulo vai num selo cinza no canto de baixo, na linha da matrícula, sem esconder o
// serviço nem a cota. Muda o comportamento: o Pronto passa a aparecer sempre, e o acúmulo deixa de tomar o lugar do serviço.
const ocupante = (extra: Partial<OcupanteDaVaga> = {}): OcupanteDaVaga => ({
  alocacaoId: 'a1', acumuloId: null, acumulaCom: [], militarId: 'm1', posto: 'SD', nomeGuerra: 'MOURA', motorista: false, cnh: [], matricula: '000207-7',
  servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A', ...extra,
});
const SALDO = { id: 's2', nome: 'Saldo', cor: '#C97A00' };
const linhaDe = (texto: string) => screen.getByText(texto).closest('[data-linha]') as HTMLElement;
const seloDoServico = () => document.querySelector('[data-selo-servico]') as HTMLElement;
const seloDoAcumulo = () => document.querySelector('[data-selo-acumulo]') as HTMLElement;

describe('os indicadores da placa (6.125, escolha 2B)', () => {
  it('o Pronto aparece em toda placa de serviço do Pronto', () => {
    const { unmount } = render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} />);
    expect(within(seloDoServico()).getByText('Pronto')).toBeInTheDocument();
    unmount();
    // e na placa da Escala do mês, que é a que o escalante vê
    render(<PlacaDoOcupante o={ocupante()} vaga="Motorista da ABT" />);
    expect(within(seloDoServico()).getByText('Pronto')).toBeInTheDocument();
  });

  it('o selo do serviço: 20 px, borda e fundo de etiqueta, quadradinho na cor do cadastro e a cota em negrito ao lado do nome', () => {
    render(<PlacaDoOcupante o={ocupante({ servico: SALDO, saldos: { feitos: 2, total: 6 } })} vaga="Combatente da ABT" />);
    const selo = seloDoServico();
    expect(selo).toHaveClass('min-h-5', 'rounded-sm', 'border', 'border-linha', 'bg-superficie', 'text-tinta', 'font-medium');
    // o nome pode quebrar em duas linhas (nada é cortado): entrelinha de 14 px, como no selo do acúmulo, e não coladas
    expect(selo).toHaveClass('leading-3.5');
    expect(selo).not.toHaveClass('leading-none');
    const quadradinho = selo.querySelector('[data-quadradinho]') as HTMLElement;
    expect(quadradinho).toHaveClass('size-[7px]', 'rounded-xs');
    expect(quadradinho.style.backgroundColor).toBe('rgb(201, 122, 0)');
    expect(within(selo).getByText('Saldo')).toBeInTheDocument();
    const cota = within(selo).getByText('2/6');
    // a cota não aumenta o selo: a entrelinha dela é a do texto do selo (20 px de altura no total)
    expect(cota).toHaveClass('font-bold', 'text-tinta', 'leading-none');
    // o canto de cima: na linha da patente, à direita
    expect(linhaDe('Saldo')).toHaveClass('order-2', 'ml-auto');
    expect(linhaDe('SD')).toHaveClass('order-1');
  });

  it('acima do total a cota continua âmbar, mesmo no selo (a regra da cota não muda)', () => {
    render(<PlacaDoOcupante o={ocupante({ servico: SALDO, saldos: { feitos: 7, total: 6 } })} vaga="Combatente da ABT" />);
    expect(within(seloDoServico()).getByText('7/6')).toHaveClass('text-pendencia', 'font-bold');
  });

  it('com acúmulo, o serviço e a cota continuam visíveis', () => {
    render(<PlacaDoOcupante o={ocupante({ servico: SALDO, saldos: { feitos: 2, total: 6 }, acumulaCom: ['Chefe ABT'] })} vaga="Combatente da ABT" />);
    expect(within(seloDoServico()).getByText('Saldo')).toBeInTheDocument();
    expect(within(seloDoServico()).getByText('2/6')).toBeInTheDocument();
    // e o acúmulo não toma mais o lugar do serviço: o "acumula com" não está na linha da patente
    expect(linhaDe('Saldo')).not.toHaveTextContent('acumula');
    expect(seloDoServico().closest('[data-linha]')).not.toBe(seloDoAcumulo().closest('[data-linha]'));
  });

  it('o Pronto também fica visível com acúmulo', () => {
    render(<PlacaDoOcupante o={ocupante({ acumulaCom: ['Combatente Incêndio'] })} vaga="Motorista da ABT" />);
    expect(within(seloDoServico()).getByText('Pronto')).toBeInTheDocument();
    expect(seloDoAcumulo()).toBeInTheDocument();
  });

  it('o acúmulo aparece num selo cinza no canto de baixo, na linha da matrícula, com o ícone de copiar', () => {
    render(<PlacaDoOcupante o={ocupante({ acumulaCom: ['Chefe ABT'] })} vaga="Motorista da ABT" />);
    const selo = seloDoAcumulo();
    // 4 px até a borda de baixo da placa (2 px da placa e mais 2 px do selo), como no mockup
    expect(selo).toHaveClass('bg-selo-acumulo', 'text-tinta', 'rounded-sm', 'ml-auto', 'mb-0.5', 'min-h-5', 'px-1.5');
    // a borda de 1 px é transparente (o selo tem 1 px de cada lado, como o do serviço, e o texto quebra dentro dele)
    expect(selo).toHaveClass('border', 'border-transparent');
    // a mesma linha da matrícula, à direita dela
    const matricula = linhaDe('000207-7');
    expect(matricula.contains(selo)).toBe(true);
    expect(matricula).toHaveClass('order-5');
    const icone = selo.querySelector('svg') as SVGElement;
    expect(icone).toHaveClass('size-[11px]', 'text-apagado', 'mt-[3px]');
    expect(icone.getAttribute('aria-hidden')).toBe('true');
    // o leitor de tela ouve "acumula com Chefe ABT"; a dica da placa diz o mesmo
    expect(selo.textContent).toBe('acumula com Chefe ABT');
    expect(within(selo).getByText('acumula com')).toHaveClass('sr-only');
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD MOURA, 000207-7, Pronto, acumula com Chefe ABT');
  });

  it('as vagas do acúmulo se juntam com "e": "acumula com Chefe ABT e Combatente Incêndio"', () => {
    render(<PlacaDoOcupante o={ocupante({ acumulaCom: ['Chefe ABT', 'Combatente Incêndio'] })} vaga="Motorista da ABT" />);
    expect(seloDoAcumulo().textContent).toBe('acumula com Chefe ABT e Combatente Incêndio');
  });

  it('sem acúmulo não há selo cinza, e sem serviço (ou "sem nome do serviço") não há selo do serviço', () => {
    const { rerender } = render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'JES', cor: '#6E56A8' }} />);
    expect(seloDoAcumulo()).toBeNull();
    rerender(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'JES', cor: '#6E56A8' }} semNomeDoServico />);
    expect(seloDoServico()).toBeNull();
    // a faixa na cor do cadastro continua
    expect((document.querySelector('[data-faixa-servico]') as HTMLElement).style.backgroundColor).toBe('rgb(110, 86, 168)');
    rerender(<Placa patente="SD" nome="ALFA" matricula="100001-1" />);
    expect(seloDoServico()).toBeNull();
  });

  it('o acúmulo sem matrícula nem horário ainda tem a sua linha embaixo', () => {
    render(<Placa patente="SD" nome="ALFA" acumulaCom="Chefe ABT" />);
    expect(seloDoAcumulo().closest('[data-linha]')).toHaveClass('order-5', 'basis-full');
  });

  // visto no trecho da linha do tempo: abaixo de 14 rem o serviço e o acúmulo não ocupam linha
  it('na placa estreita (servicoSoSeAmplo) os dois selos só aparecem a partir de 14 rem', () => {
    render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'JES', cor: '#6E56A8' }} acumulaCom="Chefe ABT" servicoSoSeAmplo />);
    expect(linhaDe('JES')).toHaveClass('hidden', '@min-[14rem]:flex');
    expect(seloDoAcumulo()).toHaveClass('hidden', '@min-[14rem]:inline-flex');
  });

  // Review Focus 2: Pronto, cota e acúmulo ao mesmo tempo a 390 px: os selos cabem, nada se corta, e o serviço continua legível. Em jsdom não há layout: o teste pina o que faz caber (as linhas quebram, o
  // texto dos selos quebra dentro deles e cresce para baixo, nada é cortado com reticências); a medida de verdade é a conferência no navegador, a 390 px.
  it('Review Focus 2: serviço, cota e acúmulo juntos quebram dentro dos selos, sem reticências, sem corte e sem rolar para o lado', () => {
    render(
      <div style={{ width: '9rem' }}>
        <PlacaDoOcupante o={ocupante({ servico: { ...SALDO, nome: 'Diária de reforço operacional' }, saldos: { feitos: 2, total: 6 }, acumulaCom: ['Chefe de Guarnição ABT e Combatente Incêndio'] })} vaga="Combatente da ABT" acoes={[{ rotulo: 'Remover da vaga', aoEscolher: () => {} }]} />
      </div>,
    );
    const placa = document.querySelector('[data-placa]') as HTMLElement;
    expect([placa, ...placa.querySelectorAll('*')].filter((e) => /\btruncate\b|text-ellipsis|line-clamp|whitespace-nowrap/.test(e.getAttribute('class') ?? ''))).toEqual([]);
    expect(placa.querySelector('[data-linhas]')).toHaveClass('flex-wrap');
    for (const selo of [seloDoServico(), seloDoAcumulo()]) expect(selo).toHaveClass('min-w-0', 'max-w-full');
    for (const t of ['Diária de reforço operacional', 'Chefe de Guarnição ABT e Combatente Incêndio']) expect(screen.getByText(t)).toHaveClass('break-words');
    // os três selos estão todos lá
    expect(within(seloDoServico()).getByText('2/6')).toBeInTheDocument();
    expect(seloDoAcumulo()).toBeInTheDocument();
  });
});
