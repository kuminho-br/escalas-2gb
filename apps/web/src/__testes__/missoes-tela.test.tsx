import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MinhasMissoes, MissaoAutomatica, MissaoCadastrada, MissoesParaMim } from 'contratos';
import { describe, expect, it } from 'vitest';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.183.1, Tarefa 3: a tela de Missões com as abas "Para mim" e "Que cadastrei". Nomes fictícios.
fixarHoje('2026-12-13');

const TODAS = 'GET /api/missoes/todas';
const feita = (extra: Partial<MissaoCadastrada> = {}): MissaoCadastrada => ({
  id: 'm1', texto: 'Conferir o efetivo do Natal', prazo: '2026-12-18', atrasada: false, modo: 'cada_um', autor: { posto: '1º SGT', nomeGuerra: 'NOGUEIRA' }, cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false, ...extra,
});
const minhas = (extra: Partial<MinhasMissoes> = {}): MinhasMissoes => ({ abertas: [], cumpridas: [], podeCadastrar: true, cadastrei: true, ...extra });
const lista = (itens: MissaoCadastrada[], contagens = { pendentes: 3, atrasadas: 1, cumpridas: 2, todas: 5 }): MissoesParaMim => ({ itens, contagens });
const AUTOMATICAS: MissaoAutomatica[] = [{ tipo: 'telefone' }, { tipo: 'vagas', mes: '2026-12', escalaId: 'e1', preenchidas: 41, obrigatorias: 44 }];

type Rotas = Parameters<typeof simularApi>[0];
function montar(caminho = '/missoes', extra: Rotas = {}, quadro = minhas(), paraMim = lista([feita(), feita({ id: 'm2', texto: 'Entregar o relatório', prazo: '2026-12-12', atrasada: true })])) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/missoes': { status: 200, corpo: quadro },
    'GET /api/missoes/automaticas': { status: 200, corpo: [] },
    [TODAS]: { status: 200, corpo: paraMim },
    'GET /api/missoes/enviadas': { status: 200, corpo: [] },
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir(caminho);
  return { rotas, fetchFalso, router };
}
const pedidos = (fetchFalso: ReturnType<typeof simularApi>) =>
  fetchFalso.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/missoes/todas')).map((u) => new URL(u, 'http://localhost').search);

describe('a tela de Missões (6.183.1)', () => {
  it('o título da aba e da tela é Missões', async () => {
    expect(tituloDaAba('/missoes')).toBe('Missões · Sistema de Gestão - 2º GB');
    montar();
    expect(await screen.findByRole('heading', { level: 1, name: 'Missões' })).toBeInTheDocument();
  });

  it('a tela abre em Para mim, com Pendentes e Últimos 30 dias', async () => {
    const { fetchFalso } = montar();
    expect(await screen.findByRole('button', { name: 'Para mim' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Que cadastrei' })).toHaveAttribute('aria-pressed', 'false');
    expect(await screen.findByRole('button', { name: /^Pendentes/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('combobox', { name: 'Período' })).toHaveValue('30d');
    expect(within(screen.getByRole('combobox', { name: 'Período' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['Últimos 7 dias', 'Últimos 30 dias', 'Este mês', 'Todo o período']);
    await screen.findByText('Conferir o efetivo do Natal');
    expect(pedidos(fetchFalso)[0]).toBe('?situacao=pendentes&periodo=30d');
  });

  it('cada missão mostra o selo, a origem e o prazo; a atrasada, o selo Atrasada', async () => {
    montar();
    const a = (await screen.findByText('Conferir o efetivo do Natal')).closest('li')!;
    expect(within(a).getByText('Pendente')).toBeInTheDocument();
    expect(within(a).getByText('Do 1º SGT NOGUEIRA')).toBeInTheDocument();
    expect(within(a).getByText('até 18/12')).toBeInTheDocument();
    expect(within(a).getByRole('button', { name: 'Marcar como cumprida' })).toBeInTheDocument();
    const b = screen.getByText('Entregar o relatório').closest('li')!;
    expect(within(b).getByText('Atrasada')).toBeInTheDocument();
    expect(within(b).getByText('venceu em 12/12')).toBeInTheDocument();
  });

  it('trocar a situação e o período refaz a consulta com os filtros', async () => {
    const { fetchFalso } = montar();
    await screen.findByText('Conferir o efetivo do Natal');
    await userEvent.click(screen.getByRole('button', { name: /^Atrasadas/ }));
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=atrasadas&periodo=30d'));
    expect(screen.getByRole('button', { name: /^Atrasadas/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Período' }), '7d');
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=atrasadas&periodo=7d'));
    await userEvent.click(screen.getByRole('button', { name: /^Cumpridas/ }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Período' }), 'mes');
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=cumpridas&periodo=mes'));
    await userEvent.click(screen.getByRole('button', { name: /^Todas/ }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Período' }), 'tudo');
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=todas&periodo=tudo'));
  });

  it('as contagens aparecem em cada opção da situação', async () => {
    montar();
    await screen.findByText('Conferir o efetivo do Natal');
    for (const [nome, n] of [['Pendentes', '3'], ['Atrasadas', '1'], ['Cumpridas', '2'], ['Todas', '5']] as const) {
      expect(within(screen.getByRole('button', { name: new RegExp(`^${nome}`) })).getByText(n)).toBeInTheDocument();
    }
  });

  it('as automáticas só aparecem em Pendentes e em Todas, fora do período, e entram nas contagens delas', async () => {
    const { fetchFalso } = montar('/missoes', { 'GET /api/missoes/automaticas': { status: 200, corpo: AUTOMATICAS } });
    const telefone = await screen.findByText('Atualizar o telefone na ficha');
    expect(within(telefone.closest('li')!).getByText('Automática')).toBeInTheDocument();
    expect(within(telefone.closest('li')!).getByRole('link', { name: 'Resolver' })).toHaveAttribute('href', '/minha-ficha');
    expect(screen.getByText('Preencher as vagas vazias de dezembro')).toBeInTheDocument();
    // 3 da API mais 2 automáticas; as atrasadas e as cumpridas ficam como a API disse; Todas, 5 mais 2
    expect(within(screen.getByRole('button', { name: /^Pendentes/ })).getByText('5')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /^Atrasadas/ })).getByText('1')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /^Cumpridas/ })).getByText('2')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /^Todas/ })).getByText('7')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Período' }), '7d');
    expect(screen.getByText('Atualizar o telefone na ficha')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Atrasadas/ }));
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=atrasadas&periodo=7d'));
    expect(screen.queryByText('Atualizar o telefone na ficha')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Cumpridas/ }));
    await waitFor(() => expect(pedidos(fetchFalso)).toContain('?situacao=cumpridas&periodo=7d'));
    expect(screen.queryByText('Atualizar o telefone na ficha')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Todas/ }));
    expect(await screen.findByText('Atualizar o telefone na ficha')).toBeInTheDocument();
  });

  it('a cumprida mostra o selo e a data do cumprimento; sem missões, a mensagem de vazio', async () => {
    const { rotas } = montar('/missoes', {}, minhas(), lista([feita({ id: 'm3', texto: 'Assinar o termo', cumpridaEm: '2026-12-05T14:00:00.000Z', possoDesmarcar: true })]));
    const c = (await screen.findByText('Assinar o termo')).closest('li')!;
    expect(within(c).getByText('Cumprida')).toBeInTheDocument();
    expect(within(c).getByText('cumprida em 05/12')).toBeInTheDocument();
    expect(within(c).getByRole('button', { name: 'Desmarcar' })).toBeInTheDocument();
    expect(within(c).queryByRole('button', { name: 'Marcar como cumprida' })).toBeNull();
    rotas[TODAS] = { status: 200, corpo: lista([], { pendentes: 0, atrasadas: 0, cumpridas: 0, todas: 0 }) };
    await userEvent.click(screen.getByRole('button', { name: /^Atrasadas/ }));
    expect(await screen.findByText('Nenhuma missão nesta situação e neste período.')).toBeInTheDocument();
  });

  it('marcar como cumprida grava e refaz a lista', async () => {
    const { fetchFalso } = montar('/missoes', { 'POST /api/missoes/m1/cumprir': { status: 204 } });
    await userEvent.click(within((await screen.findByText('Conferir o efetivo do Natal')).closest('li')!).getByRole('button', { name: 'Marcar como cumprida' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'POST /api/missoes/m1/cumprir')).toBe(1));
    await waitFor(() => expect(chamadasA(fetchFalso, TODAS)).toBeGreaterThan(1));
  });

  it('Que cadastrei mostra as missões cadastradas, como hoje', async () => {
    const enviada = { id: '11111111-1111-4111-8111-111111111111', texto: 'Conferir os extintores', prazo: '2026-12-18', atrasada: false, modo: 'cada_um', paraQuem: '3 pessoas', criadaEm: '2026-12-01T12:00:00.000Z', cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false, destinatarios: [{ militarId: 'm-ana', posto: 'SD', nomeGuerra: 'ANA', cumpridaEm: null, possoDesmarcar: false }] };
    const { fetchFalso, router } = montar('/missoes?aba=cadastrei', { 'GET /api/missoes/enviadas': { status: 200, corpo: [enviada] } });
    expect(await screen.findByRole('button', { name: 'Que cadastrei' })).toHaveAttribute('aria-pressed', 'true');
    const cartao = (await screen.findByRole('heading', { level: 2, name: 'Conferir os extintores' })).closest('article')!;
    expect(within(cartao).getByText('0 de 1 cumpriram')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pendentes/ })).toBeNull();
    expect(chamadasA(fetchFalso, TODAS)).toBe(0);
    // voltar para Para mim muda o endereço
    await userEvent.click(screen.getByRole('button', { name: 'Para mim' }));
    expect(await screen.findByRole('button', { name: /^Pendentes/ })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ aba: 'para-mim' });
    await userEvent.click(screen.getByRole('button', { name: 'Que cadastrei' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ aba: 'cadastrei' }));
  });

  it('Nova missão aparece só para quem pode cadastrar e abre o formulário de sempre', async () => {
    montar('/missoes', { 'GET /api/missoes/alcance': { status: 200, corpo: { unidades: [], equipes: [] } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Nova missão' }));
    expect(await screen.findByRole('dialog', { name: 'Nova missão' })).toBeInTheDocument();
  });

  it('quem não pode cadastrar não vê Nova missão', async () => {
    montar('/missoes', {}, minhas({ podeCadastrar: false }));
    await screen.findByText('Conferir o efetivo do Natal');
    expect(screen.queryByRole('button', { name: 'Nova missão' })).toBeNull();
  });

  it('a falha da consulta aparece na tela', async () => {
    montar('/missoes', { [TODAS]: { status: 500, corpo: { erro: 'Falhou ao buscar.' } } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Falhou ao buscar.');
  });
});
