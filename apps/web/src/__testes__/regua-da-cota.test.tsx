import type { Cota, DiaDaCota } from 'contratos';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { corLegivel } from '@/lib/cores';
import { medidasDaRegua, textosDaRegua } from '@/lib/regua-da-cota';
import { ReguaDaCota } from '@/componentes/cotas/ReguaDaCota';

// 6.297: a régua da cota (prancha da DESIGN, 22/12/2026). Serviços e números fictícios.
const dia = (n: number, minimo = 1, maximo: number | null = null): DiaDaCota => ({ data: `2026-12-${String(n).padStart(2, '0')}`, minimo, maximo });
/** os dias de 1 a `n`, cada um com a reserva `minimo` */
const dias = (n: number, minimo: number) => Array.from({ length: n }, (_, i) => dia(i + 1, minimo));
const cota = (c: Partial<Cota>): Cota => {
  const quantidade = c.quantidade ?? 150;
  return {
    id: 'c1', mes: '2026-12', servicoId: 'sv-bioma', quantidade, prioridade: 4, servico: 'Bioma', cor: '#C08A1E', distribuidas: 26, usadaPeloSeguinte: 0, dias: [], acumula: true,
    sobra: null, disponivel: quantidade + (c.sobra?.quantidade ?? 0), ...c,
  };
};
const hexParaRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const DE_NOVEMBRO = { quantidade: 6, mes: '2026-11' };

describe('medidasDaRegua', () => {
  it('150 do mês com 6 de novembro, 26 escalados e reserva de 26 em 13 dias', () => {
    const m = medidasDaRegua(cota({ sobra: DE_NOVEMBRO, dias: dias(13, 2) }));
    expect(m).toEqual({ escalados: 26, doMes: 150, sobra: 6, sobraDe: 'novembro', disponivel: 156, somaDasMetas: 26, diasComMeta: 13, diasSemCota: 0, soSobra: false });
  });

  it('os escalados são as distribuídas mais o que o mês seguinte já usou da sobra (a mesma conta de restantesPorServico)', () => {
    expect(medidasDaRegua(cota({ quantidade: 166, distribuidas: 165, usadaPeloSeguinte: 1 })).escalados).toBe(166);
  });

  it('o dia sem cota (máximo 0) conta em diasSemCota, nunca em diasComMeta nem na soma', () => {
    const m = medidasDaRegua(cota({ dias: [dia(1, 3), dia(2, 0, 0), dia(3, 0, 0)] }));
    expect(m).toMatchObject({ somaDasMetas: 3, diasComMeta: 1, diasSemCota: 2 });
  });

  it('quantidade 0 com sobra é "só a sobra"; sem sobra, não', () => {
    expect(medidasDaRegua(cota({ quantidade: 0, sobra: DE_NOVEMBRO })).soSobra).toBe(true);
    expect(medidasDaRegua(cota({ quantidade: 0 })).soSobra).toBe(false);
    expect(medidasDaRegua(cota({ quantidade: 150, sobra: DE_NOVEMBRO })).soSobra).toBe(false);
  });
});

describe('textosDaRegua', () => {
  it('"26 de 156 escalados", "150 do mês + 6 de novembro" e "reserva de 26 em 13 dias"', () => {
    expect(textosDaRegua(medidasDaRegua(cota({ sobra: DE_NOVEMBRO, dias: dias(13, 2) })))).toEqual({ escalados: '26 de 156 escalados', origem: '150 do mês + 6 de novembro', metas: 'reserva de 26 em 13 dias' });
  });

  it('sem sobra, a origem fica vazia', () => {
    expect(textosDaRegua(medidasDaRegua(cota({}))).origem).toBe('');
  });

  it('com dias sem cota: "reserva de 26 em 13 dias, 2 sem cota"; com um dia só: "em 1 dia"', () => {
    expect(textosDaRegua(medidasDaRegua(cota({ dias: [...dias(13, 2), dia(20, 0, 0), dia(21, 0, 0)] }))).metas).toBe('reserva de 26 em 13 dias, 2 sem cota');
    expect(textosDaRegua(medidasDaRegua(cota({ dias: [dia(5, 8)] }))).metas).toBe('reserva de 8 em 1 dia');
  });

  it('só dias sem cota, sem nenhuma reserva: não fala de "reserva de 0 em 0 dias"', () => {
    expect(textosDaRegua(medidasDaRegua(cota({ dias: [dia(20, 0, 0)] }))).metas).toBe('só o total, 1 sem cota');
  });

  it('sem dias: "só o total, qualquer dia"', () => {
    expect(textosDaRegua(medidasDaRegua(cota({}))).metas).toBe('só o total, qualquer dia');
  });

  it('quantidade 0 sem sobra: "0 do mês, sem sobra: a cota não aceita reservas"', () => {
    const t = textosDaRegua(medidasDaRegua(cota({ quantidade: 0, distribuidas: 0 })));
    expect(t).toEqual({ escalados: '0 do mês, sem sobra: a cota não aceita reservas', origem: '', metas: '' });
  });

  it('quantidade 0 com sobra: a origem diz "0 do mês + 6 de novembro"', () => {
    expect(textosDaRegua(medidasDaRegua(cota({ quantidade: 0, distribuidas: 2, sobra: DE_NOVEMBRO }))).origem).toBe('0 do mês + 6 de novembro');
  });
});

describe('<ReguaDaCota>', () => {
  it('é uma imagem para o leitor de tela, com o texto inteiro no rótulo', () => {
    render(<ReguaDaCota cota={cota({ sobra: DE_NOVEMBRO, dias: dias(13, 2) })} />);
    expect(screen.getByRole('img', { name: '26 de 156 escalados, 150 do mês + 6 de novembro, reserva de 26 em 13 dias' })).toBeInTheDocument();
  });

  it('o texto ao lado diz o mesmo, em palavras, e o leitor de tela não o lê duas vezes', () => {
    const { container } = render(<ReguaDaCota cota={cota({ sobra: DE_NOVEMBRO, dias: dias(13, 2) })} />);
    const texto = container.querySelector('[data-regua-texto]')!;
    expect(texto).toHaveTextContent(/^26 de 156 escalados/);
    expect(texto).toHaveTextContent('150 do mês + 6 de novembro');
    expect(texto).toHaveTextContent('reserva de 26 em 13 dias');
    expect(texto).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('150 do mês + 6 de novembro')).toBeInTheDocument();
  });

  it('o cheio usa a cor do serviço ajustada para contraste, e o comprimento é o disponível', () => {
    const { container } = render(<ReguaDaCota cota={cota({ cor: '#3C78D8', quantidade: 40, distribuidas: 10, disponivel: 40 })} />);
    const cheio = container.querySelector<HTMLElement>('[data-regua-cheio]')!;
    expect(cheio.style.width).toBe('25%');
    const ajustada = corLegivel('#3C78D8').fundo;
    expect(ajustada).not.toBe('#3C78D8');
    expect(cheio.style.backgroundColor).toBe(hexParaRgb(ajustada));
  });

  it('a sobra vem listrada no fim: começa onde acaba a quantidade do mês', () => {
    const { container } = render(<ReguaDaCota cota={cota({ quantidade: 150, sobra: DE_NOVEMBRO })} />);
    const sobra = container.querySelector<HTMLElement>('[data-regua-sobra]')!;
    expect(parseFloat(sobra.style.left)).toBeCloseTo((150 / 156) * 100, 1);
    expect(parseFloat(sobra.style.width)).toBeCloseTo((6 / 156) * 100, 1);
  });

  it('sem sobra não há faixa listrada, e sem dias com meta não há o fio das reservas', () => {
    const { container } = render(<ReguaDaCota cota={cota({})} />);
    expect(container.querySelector('[data-regua-sobra]')).toBeNull();
    expect(container.querySelector('[data-regua-metas]')).toBeNull();
  });

  it('o fio das reservas vai até a soma das reservas', () => {
    const { container } = render(<ReguaDaCota cota={cota({ quantidade: 40, disponivel: 40, dias: dias(5, 2) })} />);
    expect(container.querySelector<HTMLElement>('[data-regua-metas]')!.style.width).toBe('25%');
  });

  it('passou do disponível: a régua enche, o rótulo avisa e o texto fica em alerta', () => {
    const { container } = render(<ReguaDaCota cota={cota({ quantidade: 10, disponivel: 10, distribuidas: 13 })} />);
    expect(screen.getByRole('img', { name: '13 de 10 escalados, só o total, qualquer dia, passou da cota' })).toBeInTheDocument();
    expect(container.querySelector<HTMLElement>('[data-regua-cheio]')!.style.width).toBe('100%');
    expect(container.querySelector('[data-regua-texto]')).toHaveClass('text-alerta');
  });

  it('quantidade 0 sem sobra: a régua é vazia e a linha diz o motivo', () => {
    const { container } = render(<ReguaDaCota cota={cota({ quantidade: 0, distribuidas: 0 })} />);
    expect(screen.getByRole('img', { name: '0 do mês, sem sobra: a cota não aceita reservas' })).toBeInTheDocument();
    expect(container.querySelector('[data-regua-cheio]')).toBeNull();
  });

  it('na versão grande o texto pode ficar de fora (o detalhe o repete em números)', () => {
    const { container } = render(<ReguaDaCota cota={cota({})} grande semTexto />);
    expect(container.querySelector('[data-regua-texto]')).toBeNull();
    expect(screen.getByRole('img')).toBeInTheDocument();
  });
});
