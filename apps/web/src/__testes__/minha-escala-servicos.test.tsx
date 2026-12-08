// 6.140.1: a Minha escala refeita, aba Serviços, pelo mockup aprovado. Dados fictícios.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA } from './apoio';
import { apiDaMinhaEscala, ESPERANDO, permuta, ROTA, SERVICOS, servico } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-08');

const abrirTela = async (caminho = '/minha-escala?mes=2026-12') => {
  const router = abrir(caminho);
  await screen.findByRole('tablist');
  return router;
};
const proximo = () => within(screen.getByRole('region', { name: 'Próximo serviço' }));
const linhas = () => [...document.querySelectorAll<HTMLButtonElement>('.me-item .linha')];
const linha = (d: number) => linhas().find((b) => b.querySelector('.dia')!.textContent!.startsWith(String(d)))!;
const aba = (nome: string) => screen.getByRole('tab', { name: new RegExp(`^${nome}`) });
const permutarDe = (d: number) => screen.queryByRole('button', { name: new RegExp(`^Permuta do serviço do dia ${d},`) });

describe('o alto da tela', () => {
  it('diz "Dezembro de 2026", e as setas trocam o mês no endereço', async () => {
    const f = apiDaMinhaEscala(SERVICOS, [], { 'GET /api/eu/escala/2027-01': { status: 200, corpo: { mes: '2027-01', servicos: [] } } });
    const router = await abrirTela();
    expect(screen.getByRole('heading', { level: 1, name: 'Minha escala' })).toBeInTheDocument();
    const mes = within(screen.getByRole('group', { name: 'Mês' }));
    expect(mes.getByText('Dezembro de 2026')).toBeInTheDocument();
    await userEvent.click(mes.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ mes: '2027-01' }));
    expect(await screen.findByText('Nenhum serviço em janeiro de 2027')).toBeInTheDocument();
    expect(chamadasA(f, 'GET /api/eu/escala/2027-01')).toBe(1);
    expect(chamadasA(f, ROTA)).toBe(1);
  });

  it('as abas contam os serviços de hoje em diante e as permutas', async () => {
    apiDaMinhaEscala(SERVICOS, [permuta('p-2', '14/2026', 'aguardando_aprovacao', ['s5', 15], ['d10', 10])]);
    await abrirTela();
    expect(aba('Serviços')).toHaveTextContent('Serviços4');
    expect(aba('Serviços')).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(aba('Permutas')).toHaveTextContent('Permutas1'));
    expect(aba('Permutas').querySelector('.n')).not.toHaveClass('pende');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('com um pedido esperando o aceite, a faixa diz e "Ver" abre a aba Permutas', async () => {
    apiDaMinhaEscala(SERVICOS, [ESPERANDO, permuta('p-2', '14/2026', 'aguardando_aprovacao', ['s3', 9], ['d10', 10])]);
    const router = await abrirTela();
    const faixa = await screen.findByRole('status');
    expect(faixa).toHaveTextContent('1 permuta espera o seu aceite');
    expect(aba('Permutas')).toHaveTextContent('Permutas1');
    expect(aba('Permutas').querySelector('.n')).toHaveClass('pende');
    await userEvent.click(within(faixa).getByRole('button', { name: 'Ver' }));
    await waitFor(() => expect(aba('Permutas')).toHaveAttribute('aria-selected', 'true'));
    expect(router.state.location.search).toMatchObject({ aba: 'permutas' });
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('a aba Serviços', () => {
  it('o próximo serviço vem no cartão grande e os demais na lista curta', async () => {
    apiDaMinhaEscala();
    await abrirTela();
    const p = proximo();
    expect(p.getByText('Seu próximo serviço')).toBeInTheDocument();
    expect(p.getByRole('heading', { level: 2 })).toHaveTextContent('Pronto, das 8h às 20h');
    expect(p.getByText('Quarta-feira, 9 de dezembro, turno A · Escala ordinária · 1ª SB')).toBeInTheDocument();
    expect(p.getByText('amanhã')).toBeInTheDocument();
    expect(p.getByText('das 8h')).toBeInTheDocument();
    expect(p.getByText('Publicada')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Depois' })).toBeInTheDocument();
    expect(linhas().map((b) => b.querySelector('.dia')!.textContent)).toEqual(['12sáb', '15ter', '19sáb']);
    expect(linha(12)).toHaveTextContent('JES20h às 8h do dia seguinte');
    expect(linha(12)).toHaveTextContent('Guarnição ABT · Socorrista · Escala JES');
    expect(linha(19)).toHaveTextContent('PE Seguro16h às 24h');
    expect(linha(19)).toHaveTextContent('Guarnição a definir · PE Seguro');
  });

  it('a linha abre ao tocar, e a guarnição aberta mostra "Você" no seu lugar', async () => {
    apiDaMinhaEscala();
    await abrirTela();
    expect(linha(15)).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(linha(15));
    expect(linha(15)).toHaveAttribute('aria-expanded', 'true');
    const corpo = within(linha(15).closest('.me-item') as HTMLElement);
    const guarnicao = corpo.getByRole('button', { name: /Guarnição ABT · Socorrista · 3 militares/ });
    expect(guarnicao).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(guarnicao);
    const lugares = within(corpo.getByRole('list', { name: 'Quem compõe ABT' })).getAllByRole('listitem');
    expect(lugares.map((l) => l.textContent)).toEqual(['Chefe2º SGTBARRETO', 'SocorristaSDVocê', 'MotoristaCBMORAES']);
    expect(lugares[1]).toHaveClass('eu');
  });

  it('o serviço em prévia avisa que pode mudar', async () => {
    apiDaMinhaEscala();
    await abrirTela();
    await userEvent.click(linha(12));
    expect(linha(12).closest('.me-item')).toHaveTextContent('Em prévia. Pode mudar até o dia do serviço.');
  });

  it('"Já passaram" começa recolhido, com a contagem', async () => {
    apiDaMinhaEscala();
    await abrirTela();
    const botao = screen.getByRole('button', { name: 'Já passaram (2)' });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(linha(2)).toBeUndefined();
    await userEvent.click(botao);
    expect(linha(2)).toBeDefined();
    expect(linha(5).closest('.me-item')).toHaveClass('passado');
  });

  it('a permuta em curso vira etiqueta no lugar do botão', async () => {
    apiDaMinhaEscala(SERVICOS, [permuta('p-2', '14/2026', 'aguardando_aprovacao', ['s3', 9], ['d10', 10])]);
    await abrirTela();
    await waitFor(() => expect(proximo().getAllByText('Em permuta, nº 14/2026').length).toBeGreaterThan(0));
    expect(proximo().getByText('Em permuta, nº 14/2026. Veja na aba Permutas.')).toBeInTheDocument();
    expect(permutarDe(9)).toBeNull();
  });

  it('o serviço num pedido que espera o meu aceite não diz que já estou em permuta: diz que espera o aceite', async () => {
    apiDaMinhaEscala(SERVICOS, [ESPERANDO]);
    await abrirTela();
    await waitFor(() => expect(linha(15)).toHaveTextContent('Esperando o seu aceite, nº 13/2026'));
    await userEvent.click(linha(15));
    expect(linha(15).closest('.me-item')).toHaveTextContent('Esperando o seu aceite, nº 13/2026. Veja na aba Permutas.');
    expect(linha(15).closest('.me-item')).not.toHaveTextContent('Em permuta');
    expect(permutarDe(15)).toBeNull();
  });

  it('o serviço da escala dos oficiais não fala em guarnição: essa escala não tem guarnições (6.141)', async () => {
    const doOficial = { guarnicao: null, funcao: null, composicao: [], dosOficiais: true, escala: 'Oficiais de operações' };
    apiDaMinhaEscala([servico('s3', 9, doOficial), servico('s4', 12, doOficial)]);
    await abrirTela();
    expect(proximo().queryByText(/guarnição/i)).toBeNull();
    expect(linha(12)).toHaveTextContent('Oficiais de operações');
    expect(linha(12)).not.toHaveTextContent(/guarnição/i);
    await userEvent.click(linha(12));
    expect(linha(12).closest('.me-item')).not.toHaveTextContent(/guarnição/i);
  });

  it('o serviço de ontem e o da escala dos oficiais não têm o botão "Permuta"; o de hoje em diante tem (Review Focus 4)', async () => {
    apiDaMinhaEscala([servico('s0', 7), servico('s3', 9), servico('s4', 12, { dosOficiais: true })]);
    await abrirTela();
    expect(permutarDe(9)).toHaveTextContent('Permuta');
    await userEvent.click(linha(12));
    expect(permutarDe(12)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Já passaram (1)' }));
    await userEvent.click(linha(7));
    expect(permutarDe(7)).toBeNull();
  });

  const SEM_ESCALA = { servico: 'Sobreaviso', escala: null, estado: null, guarnicao: null, funcao: null, composicao: [] };

  it('o serviço sem escala diz "Sem escala", sem etiqueta de estado, sem guarnição e sem permuta; o de uma escala no mesmo dia continua com o botão (6.119)', async () => {
    apiDaMinhaEscala([servico('s9', 9, SEM_ESCALA), servico('s3', 9, { inicio: '20:00', fim: '08:00' })]);
    await abrirTela();
    const p = proximo();
    expect(p.getByText('Quarta-feira, 9 de dezembro, turno A · Sem escala · 1ª SB')).toBeInTheDocument();
    expect(p.queryByText('Publicada')).toBeNull();
    expect(p.queryByText(/guarnição/i)).toBeNull();
    expect(p.queryByRole('button', { name: /^Permuta/ })).toBeNull();
    await userEvent.click(linha(9));
    expect(permutarDe(9)).toBeInTheDocument();
  });

  it('na lista curta, o serviço sem escala também não fala em estado nem em guarnição', async () => {
    apiDaMinhaEscala([servico('s3', 9), servico('s7', 12, SEM_ESCALA)]);
    await abrirTela();
    expect(linha(12).querySelector('.g')!.textContent).toBe('Sem escala');
    expect(linha(12).querySelector('.me-etq')).toBeNull();
    // sem nada para abrir, a linha não é botão nem tem seta
    expect(linha(12).tagName).toBe('DIV');
    expect(linha(12).querySelector('.seta')).toBeNull();
    expect(linha(12).querySelector('.dia')).not.toBeNull();
    await userEvent.click(linha(12));
    expect(linha(12).closest('.me-item')).not.toHaveTextContent(/guarnição|prévia|publicada/i);
    expect(permutarDe(12)).toBeNull();
  });

  it('só com serviços que já passaram, diz que não há daqui para a frente', async () => {
    apiDaMinhaEscala([servico('s1', 2)]);
    await abrirTela();
    expect(screen.getByText('Nenhum serviço daqui para a frente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Já passaram (1)' })).toBeInTheDocument();
  });

  it('o próximo serviço que é hoje diz "hoje"', async () => {
    apiDaMinhaEscala([servico('s9', 8, { inicio: '20:00', fim: '08:00' })]);
    await abrirTela();
    expect(proximo().getByText('hoje')).toBeInTheDocument();
    expect(proximo().getByText('começa às 20h')).toBeInTheDocument();
  });
});
