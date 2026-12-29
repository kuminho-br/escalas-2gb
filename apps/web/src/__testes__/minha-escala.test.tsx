import { onlineManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, abrirComClient, chamadasA } from './apoio';
import { apiDaMinhaEscala, ROTA, servico } from './apoio-minha-escala';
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

  it('o trilho do módulo tem Minha escala, Escalas e Efetivo do dia (o Meu voluntariado é carta própria, 6.113)', async () => {
    apiDaMinhaEscala([]);
    await abrirTela();
    const trilho = within(screen.getByRole('navigation', { name: 'Navegação principal' }));
    expect(trilho.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Minha escala', 'Escalas', 'Efetivo do dia']);
    expect(trilho.getByRole('link', { name: 'Minha escala' })).toHaveAttribute('aria-current', 'page');
  });
});

// 6.318: sem ?mes= no endereço e com o mês de hoje vazio, a tela abre no mês do próximo serviço (o usuário escolheu a opção A em 29/12/2026). Hoje, nestes testes: terça 8/12/2026.
describe('a Minha escala sem ?mes= abre no mês do próximo serviço (6.318)', () => {
  const PROXIMOS = 'GET /api/eu/proximos-servicos';
  const JANEIRO = 'GET /api/eu/escala/2027-01';
  const deJaneiro = servico('j1', 5, { data: '2027-01-05', servico: 'Bioma' });
  const proximos = (...servicos: ReturnType<typeof servico>[]) => ({ [PROXIMOS]: { status: 200, corpo: { servicos } } });
  const dosMeses = (servicos: ReturnType<typeof servico>[]) => ({ [JANEIRO]: { status: 200, corpo: { mes: '2027-01', servicos } } });
  /** deixa as consultas e o efeito de pular se resolverem antes de afirmar que NADA aconteceu */
  const esperar = () => new Promise((r) => setTimeout(r, 60));

  it('dezembro vazio e o próximo serviço em janeiro: vai sozinha para ?mes=2027-01, com replace, e lê os próximos serviços uma vez só', async () => {
    const f = apiDaMinhaEscala([], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala');
    await waitFor(() => expect(proximo()).toHaveTextContent('Bioma'));
    expect(router.state.location.search.mes).toBe('2027-01');
    expect(screen.getByText('Janeiro de 2027')).toBeInTheDocument();
    expect(chamadasA(f, PROXIMOS)).toBe(1);
    // replace: o Voltar do navegador não cai num endereço que pula de novo
    expect(router.history.length).toBe(1);
  });

  it('o pulo só vale na aba Serviços: com ?aba=permutas e dezembro vazio, a tela fica no mês de hoje e não lê os próximos serviços', async () => {
    const f = apiDaMinhaEscala([], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala?aba=permutas');
    await screen.findByRole('tab', { name: /Permutas/, selected: true });
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
    expect(router.state.location.search.aba).toBe('permutas');
    expect(chamadasA(f, PROXIMOS)).toBe(0);
  });

  it('da aba Permutas para a Serviços, ainda sem ?mes= e com dezembro vazio, a tela vai ao mês do próximo serviço', async () => {
    apiDaMinhaEscala([], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala?aba=permutas');
    await screen.findByRole('tab', { name: /Permutas/, selected: true });
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
    await userEvent.click(screen.getByRole('tab', { name: /Serviços/ }));
    await waitFor(() => expect(router.state.location.search.mes).toBe('2027-01'));
  });

  it('o cache velho de "dezembro vazio" não faz pular: a tela espera a releitura, que traz o serviço novo de dezembro', async () => {
    apiDaMinhaEscala([servico('d20', 20, { servico: 'Resgate' })], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const { router, queryClient } = abrirComClient('/minha-escala');
    const velho = Date.now() - 10 * 60_000;
    queryClient.setQueryData(['minha-escala', '2026-12'], { mes: '2026-12', servicos: [] }, { updatedAt: velho });
    queryClient.setQueryData(['proximos-servicos'], { servicos: [deJaneiro] }, { updatedAt: velho });
    await waitFor(() => expect(proximo()).toHaveTextContent('Resgate'));
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
  });

  it('sem sinal na leitura dos próximos serviços, a frase de dezembro vazio aparece: a Espera não fica presa', async () => {
    let liberar!: () => void;
    const portao = new Promise<void>((r) => { liberar = r; });
    const f = apiDaMinhaEscala([], [], { ...proximos(deJaneiro), [ROTA]: { status: 200, corpo: { mes: '2026-12', servicos: [] }, espera: portao } });
    abrir('/minha-escala');
    await waitFor(() => expect(chamadasA(f, ROTA)).toBe(1));
    // dezembro já saiu pedido; a rede cai antes de os próximos serviços serem pedidos (a consulta fica pausada)
    onlineManager.setOnline(false);
    try {
      liberar();
      expect(await screen.findByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('voltar pela seta ao mês de hoje, agora com ?mes= no endereço, não faz a tela pular de novo', async () => {
    const f = apiDaMinhaEscala([], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala');
    await waitFor(() => expect(router.state.location.search.mes).toBe('2027-01'));
    await userEvent.click(await screen.findByRole('button', { name: 'Mês anterior' }));
    await screen.findByText('Nenhum serviço em dezembro de 2026');
    await esperar();
    expect(router.state.location.search.mes).toBe('2026-12');
    expect(screen.getByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    expect(chamadasA(f, PROXIMOS)).toBe(1);
  });

  it('dezembro vazio e os próximos serviços vazios: fica "Nenhum serviço em dezembro de 2026" e o endereço não ganha mes', async () => {
    apiDaMinhaEscala([], [], proximos());
    const router = abrir('/minha-escala');
    expect(await screen.findByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
  });

  it('dezembro vazio e os próximos serviços com 404 (a conta que não é de militar): o mesmo do caso anterior', async () => {
    const f = apiDaMinhaEscala([], [], { [PROXIMOS]: { status: 404 } });
    const router = abrir('/minha-escala');
    expect(await screen.findByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
    expect(chamadasA(f, PROXIMOS)).toBe(1);
  });

  it('dezembro com serviço que já passou: a tela não pula e nem lê os próximos serviços', async () => {
    const f = apiDaMinhaEscala([servico('a1', 2)], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala');
    expect(await screen.findByText('Nenhum serviço daqui para a frente')).toBeInTheDocument();
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
    expect(chamadasA(f, PROXIMOS)).toBe(0);
  });

  it('com ?mes=2026-12 no endereço e dezembro vazio: a tela não pula e não lê os próximos serviços', async () => {
    const f = apiDaMinhaEscala([], [], { ...proximos(deJaneiro), ...dosMeses([deJaneiro]) });
    const router = abrir('/minha-escala?mes=2026-12');
    expect(await screen.findByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    await esperar();
    expect(router.state.location.search.mes).toBe('2026-12');
    expect(chamadasA(f, PROXIMOS)).toBe(0);
  });

  it.each([
    ['o turno que virou a meia-noite do dia 1º, de um mês anterior ao de hoje', servico('n1', 30, { data: '2026-11-30', inicio: '20:00', fim: '08:00' })],
    ['um serviço do mesmo mês de hoje', servico('d1', 9)],
  ])('o próximo serviço que não é de um mês depois do de hoje não faz pular: %s', async (_, primeiro) => {
    apiDaMinhaEscala([], [], proximos(primeiro, deJaneiro));
    const router = abrir('/minha-escala');
    expect(await screen.findByText('Nenhum serviço em dezembro de 2026')).toBeInTheDocument();
    await esperar();
    expect(router.state.location.search.mes).toBeUndefined();
  });
});
