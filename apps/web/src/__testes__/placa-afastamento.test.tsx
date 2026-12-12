import type { CardDaGuarnicao as Card, OcupanteDaVaga } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardDaGuarnicao, PlacaDoOcupante } from '@/componentes/escala-do-mes/CardDaGuarnicao';
import { Placa } from '@/componentes/Placa';

// 6.175: o serviço mantido num dia de afastamento leva o selo com o nome do tipo ("Curso"), no tom de aviso da placa (pendência), na linha da patente, junto do selo do serviço. Militares fictícios.
const ocupante = (extra: Partial<OcupanteDaVaga> = {}): OcupanteDaVaga => ({
  alocacaoId: 'a1', acumuloId: null, acumulaCom: [], militarId: 'm1', posto: 'SD', nomeGuerra: 'MOURA', motorista: false, cnh: [], matricula: '000207-7',
  servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A', ...extra,
});
const seloDoAfastamento = () => document.querySelector('[data-selo-afastamento]') as HTMLElement | null;
const seloDoServico = () => document.querySelector('[data-selo-servico]') as HTMLElement;

describe('o selo do afastamento na placa (6.175)', () => {
  it('a placa com o afastamento mostra o selo com o nome do tipo, no tom de aviso, e a dica o inclui', () => {
    render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} afastamento="Curso" />);
    const selo = seloDoAfastamento()!;
    expect(selo).not.toBeNull();
    expect(within(selo).getByText('Curso')).toBeInTheDocument();
    expect(selo).toHaveClass('bg-pendencia-fundo', 'text-pendencia');
    // o leitor de tela ouve "afastamento: Curso", e a dica (o nome da placa) também diz
    expect(selo).toHaveTextContent('afastamento: Curso');
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD ALFA, 100001-1, Pronto, afastamento: Curso');
  });

  it('sem o campo, a placa é a de sempre: nenhum selo e a mesma dica', () => {
    render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} />);
    expect(seloDoAfastamento()).toBeNull();
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD ALFA, 100001-1, Pronto');
  });

  it('o selo divide a linha da patente com o selo do serviço: o mesmo bloco, que desce junto no cartão estreito', () => {
    render(<Placa patente="SD" nome="ALFA" matricula="100001-1" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} afastamento="Curso" servicoSoSeAmplo />);
    const bloco = seloDoAfastamento()!.closest('[data-linha]') as HTMLElement;
    expect(bloco).toBe(seloDoServico().closest('[data-linha]'));
    // mais de um selo no bloco: eles quebram entre si, à direita, sem sair da placa
    expect(bloco).toHaveClass('ml-auto', 'flex-wrap', 'justify-end');
    // no trecho estreito (o contêiner abaixo de 14 rem) o bloco todo some, como o selo do serviço sozinho já sumia
    expect(bloco).toHaveClass('hidden', '@min-[14rem]:flex');
    // o selo vem antes do selo do serviço, que fica na ponta direita
    expect(seloDoAfastamento()!.compareDocumentPosition(seloDoServico()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('com os três pontinhos, o bloco dos selos deixa o lugar deles, como o selo do serviço sozinho', () => {
    render(<Placa patente="SD" nome="ALFA" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} afastamento="Curso" acoes={[{ rotulo: 'Remover da vaga', aoEscolher: () => {} }]} />);
    expect(seloDoAfastamento()!.closest('[data-linha]')).toHaveClass('mr-7');
  });

  it('o selo do afastamento não depende do selo do serviço: sem o serviço, ele fica na linha da patente sozinho', () => {
    render(<Placa patente="SD" nome="ALFA" afastamento="Licença especial" />);
    expect(seloDoServico()).toBeNull();
    expect(within(seloDoAfastamento()!).getByText('Licença especial')).toBeInTheDocument();
    expect(seloDoAfastamento()!.closest('[data-linha]')).toHaveClass('order-2', 'ml-auto');
  });

  it('o nome do tipo comprido quebra dentro do selo, que não passa da placa', () => {
    render(<Placa patente="SD" nome="ALFA" servico={{ nome: 'Pronto', cor: '#2F8F5B' }} afastamento="Licença para tratamento de saúde de pessoa da família" />);
    const selo = seloDoAfastamento()!;
    expect(selo).toHaveClass('max-w-full', 'min-w-0');
    expect(within(selo).getByText('Licença para tratamento de saúde de pessoa da família')).toHaveClass('break-words');
  });
});

describe('a placa do ocupante da Escala do mês (6.175)', () => {
  it('o ocupante com `afastamento` mostra o selo; o ocupante sem ele, não', () => {
    const { unmount } = render(<PlacaDoOcupante o={ocupante({ afastamento: 'Curso' })} vaga="Motorista da ABT" />);
    expect(within(seloDoAfastamento()!).getByText('Curso')).toBeInTheDocument();
    expect(document.querySelector('[data-placa]')).toHaveAttribute('title', 'SD MOURA, 000207-7, Pronto, afastamento: Curso');
    unmount();
    render(<PlacaDoOcupante o={ocupante()} vaga="Motorista da ABT" />);
    expect(seloDoAfastamento()).toBeNull();
    expect(screen.queryByText('Curso')).toBeNull();
  });
});

describe('o cartão da guarnição da Escala do mês (6.175)', () => {
  // dois militares na mesma guarnição: só o que está num dia coberto pelo afastamento leva o selo
  const CARD: Card = {
    guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', prioridade: 1, completa: true, faltam: [],
    funcoes: [
      { funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: 'D', ocupantes: [ocupante({ alocacaoId: 'a-mot', militarId: 'm-mot', nomeGuerra: 'MOTOR', afastamento: 'Curso' })] },
      { funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 2, cnhExigida: null, ocupantes: [ocupante({ alocacaoId: 'a-comb', militarId: 'm-comb', nomeGuerra: 'COMB' })] },
    ],
  };

  it('o selo aparece só na placa do ocupante afastado', () => {
    render(<CardDaGuarnicao card={CARD} />);
    const selos = [...document.querySelectorAll('[data-selo-afastamento]')];
    expect(selos).toHaveLength(1);
    expect(selos[0]!.closest('[data-placa]')).toHaveTextContent('MOTOR');
    expect(screen.getByText('COMB').closest('[data-placa]')!.querySelector('[data-selo-afastamento]')).toBeNull();
  });
});
