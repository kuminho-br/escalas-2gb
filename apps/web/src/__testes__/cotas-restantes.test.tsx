import type { CotaRestante } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CotasRestantes } from '@/componentes/CotasRestantes';
import { corLegivel } from '@/lib/cores';

// 6.287 (item 248): as cotas do alto do Efetivo do dia (e da Escala do mês) com o acabamento novo: etiquetas da mesma altura, raio das outras etiquetas, o mesmo vão nos dois eixos. Dados fictícios.
const cota = (extra: Partial<CotaRestante> = {}): CotaRestante => ({ servicoId: 's1', servico: 'JES', cor: '#6E56A8', quantidade: 40, usadas: 2, ...extra });
const lista = () => screen.getByRole('list', { name: 'Cotas restantes' });

describe('o acabamento das cotas restantes (6.287)', () => {
  it('cada cota é uma etiqueta da mesma altura, centrada, com o raio das outras etiquetas', () => {
    render(<CotasRestantes cotas={[cota(), cota({ servicoId: 's2', servico: 'Diária', cor: '#00B5CC', usadas: 10 })]} />);
    const itens = within(lista()).getAllByRole('listitem');
    expect(itens).toHaveLength(2);
    for (const li of itens) expect(li).toHaveClass('inline-flex', 'items-center', 'min-h-6', 'rounded-sm', 'px-2', 'leading-none');
    expect(itens[0]).toHaveTextContent('JES: restam 38 de 40');
  });

  it('a lista tem o mesmo vão nos dois eixos e centra as etiquetas', () => {
    render(<CotasRestantes cotas={[cota()]} />);
    expect(lista()).toHaveClass('flex', 'flex-wrap', 'items-center', 'gap-2');
    expect(lista()).not.toHaveClass('gap-x-3', 'gap-y-1.5');
  });

  it('a cor vem do cadastro: o fundo é o do serviço e o texto, o de contraste (escuro no ciano e no amarelo, claro no roxo)', () => {
    render(<CotasRestantes cotas={[cota({ servicoId: 'a', servico: 'Roxo', cor: '#6E56A8' }), cota({ servicoId: 'b', servico: 'Ciano', cor: '#00E5FF' }), cota({ servicoId: 'c', servico: 'Amarelo', cor: '#FFEB3B' })]} />);
    for (const [nome, cor] of [['Roxo', '#6E56A8'], ['Ciano', '#00E5FF'], ['Amarelo', '#FFEB3B']] as const) {
      const li = within(lista()).getByText(new RegExp(`^${nome}:`));
      const { fundo, texto } = corLegivel(cor);
      expect(li).toHaveStyle({ backgroundColor: fundo, color: texto });
    }
    expect(corLegivel('#00E5FF').texto).toBe('#1C2430');
    expect(corLegivel('#FFEB3B').texto).toBe('#1C2430');
  });

  it('acima da cota, o anel de aviso continua, agora com a folga do acabamento novo', () => {
    render(<CotasRestantes cotas={[cota({ usadas: 42 }), cota({ servicoId: 's2', servico: 'Diária', usadas: 10 })]} />);
    const acima = within(lista()).getByText('JES: 2 acima da cota de 40');
    expect(acima).toHaveClass('ring-2', 'ring-pendencia', 'ring-offset-1', 'ring-offset-fundo');
    expect(within(lista()).getByText('Diária: restam 30 de 40')).not.toHaveClass('ring-2');
  });

  it('sem cotas, nada aparece', () => {
    const { container } = render(<CotasRestantes cotas={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
