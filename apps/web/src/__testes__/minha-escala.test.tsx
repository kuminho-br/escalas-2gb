import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir } from './apoio';
import { apiDaMinhaEscala, servico } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

// Entrega 7.5, refeita na 6.140.1: o que a Minha escala já fazia e continua valendo no desenho novo. O militar comum, dados fictícios (D7).
fixarHoje('2026-12-08');

const abrirTela = async () => {
  abrir('/minha-escala?mes=2026-12');
  await screen.findByRole('tablist');
};
const proximo = () => screen.getByRole('region', { name: 'Próximo serviço' });
const linhas = () => [...document.querySelectorAll<HTMLButtonElement>('.me-item .linha')];

describe('a Minha escala', () => {
  it('o estado de cada serviço: Prévia, Publicada, Retificada, Remessada e "Escala em retificação"', async () => {
    apiDaMinhaEscala([servico('a1', 9, { emRetificacao: true }), servico('a2', 10, { estado: 'retificada' }), servico('a3', 11, { estado: 'remessada' }), servico('a4', 12, { estado: 'previa' })]);
    await abrirTela();
    expect(within(proximo()).getByText('Publicada')).toBeInTheDocument();
    expect(within(proximo()).getByText('Escala em retificação')).toBeInTheDocument();
    expect(proximo()).toHaveTextContent('Escala em retificação. O escalante está corrigindo a escala. Confira de novo perto do dia.');
    expect(linhas()[0]).toHaveTextContent('Retificada');
    expect(linhas()[1]).toHaveTextContent('Remessada');
    expect(linhas()[2]).toHaveTextContent('Prévia');
  });

  it('o serviço que passa da meia-noite fica no dia em que começa; o que termina à meia-noite diz "às 24h"', async () => {
    apiDaMinhaEscala([servico('a1', 10, { inicio: '20:00', fim: '08:00' }), servico('a2', 11, { inicio: '16:00', fim: '00:00' })]);
    await abrirTela();
    expect(within(proximo()).getByRole('heading', { level: 2 })).toHaveTextContent('Pronto, das 20h às 8h do dia seguinte');
    expect(linhas()[0]).toHaveTextContent('16h às 24h');
  });

  it('duas unidades de mesma sigla no mês mostram a unidade de cima; com a sigla sem repetir, só a sigla (6.53)', async () => {
    apiDaMinhaEscala([servico('a1', 9), servico('a2', 10, { unidadeId: 'u-1sb-3gb' }), servico('a3', 11, { unidadeSigla: 'DA', unidadeId: 'u-da' })], [], {
      'GET /api/consulta/unidades': {
        status: 200,
        corpo: [
          { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-3gb', sigla: '3º GB', nivel: 3, maeId: null }, { id: 'u-divop', sigla: 'DivOp', nivel: 4, maeId: 'u-gb' }, { id: 'u-da', sigla: 'DA', nivel: 4, maeId: 'u-gb' },
          { id: 'u-1sb', sigla: '1ª SB', nivel: 5, maeId: 'u-divop' }, { id: 'u-1sb-3gb', sigla: '1ª SB', nivel: 4, maeId: 'u-3gb' },
        ],
      },
    });
    await abrirTela();
    await waitFor(() => expect(proximo()).toHaveTextContent('Escala ordinária · 1ª SB, em DivOp'));
    await userEvent.click(linhas()[0]!);
    expect(linhas()[0]!.closest('.me-item')).toHaveTextContent('1ª SB, em 3º GB');
  });

  it('dois serviços no mesmo dia aparecem os dois, em ordem de hora', async () => {
    apiDaMinhaEscala([servico('a1', 12, { inicio: '08:00', fim: '16:00', servico: 'Bioma' }), servico('a2', 12, { inicio: '20:00', fim: '08:00' })]);
    await abrirTela();
    expect(within(proximo()).getByRole('heading', { level: 2 })).toHaveTextContent('Bioma, das 8h às 16h');
    expect(linhas()).toHaveLength(1);
    expect(linhas()[0]).toHaveTextContent('Pronto');
  });

  it('o serviço sem guarnição aparece com "Guarnição a definir", sem a composição', async () => {
    apiDaMinhaEscala([servico('a1', 14, { guarnicao: null, funcao: null, composicao: [] })]);
    await abrirTela();
    expect(proximo()).toHaveTextContent('Guarnição a definir');
    expect(within(proximo()).queryByRole('list', { name: /Quem compõe/ })).toBeNull();
  });

  it('o mês sem serviço diz o que acontece, e não usa tabela', async () => {
    apiDaMinhaEscala([]);
    await abrirTela();
    expect(screen.getByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    expect(screen.getByText(/Quando o escalante publicar a prévia, o serviço aparece aqui\./)).toBeInTheDocument();
    expect(document.querySelector('table')).toBeNull();
  });

  it('o trilho do módulo tem Minha escala, Escalas, Grade e Efetivo do dia (o Meu voluntariado é carta própria, 6.113)', async () => {
    apiDaMinhaEscala([]);
    await abrirTela();
    const trilho = within(screen.getByRole('navigation', { name: 'Navegação principal' }));
    expect(trilho.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Minha escala', 'Escalas', 'Grade', 'Efetivo do dia']);
    expect(trilho.getByRole('link', { name: 'Minha escala' })).toHaveAttribute('aria-current', 'page');
  });
});
