// 6.140.2: o mural de ofertas na Minha escala, pelo mockup aprovado: publicar, responder, escolher, retirar, a faixa e o aviso. Dados fictícios.
import type { Mural } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, simularApi } from './apoio';
import { apiDaMinhaEscala, COMUM, ESPERANDO, LISTA, MINHA_OFERTA, MURAL_VAZIO, OFERTA_DO_LIMA, resposta, ROTA_DA_LISTA, ROTA_DO_MURAL, SERVICOS } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-08');

const mural = (m: Partial<Mural>) => ({ [ROTA_DO_MURAL]: { status: 200, corpo: { ...MURAL_VAZIO, ...m } } });
const abrirTela = async (extra: Parameters<typeof simularApi>[0], caminho = '/minha-escala?mes=2026-12&aba=permutas') => {
  const f = apiDaMinhaEscala(SERVICOS, [], extra);
  abrir(caminho);
  await screen.findByRole('tablist');
  return f;
};
const cartao = async (nome: string) => within(await screen.findByRole('article', { name: nome }));
const secao = async (nome: string) => within(await screen.findByRole('region', { name: nome }));
const aba = () => screen.getByRole('tab', { name: /^Permutas/ });
const POSTS = (f: ReturnType<typeof simularApi>) => f.mock.calls.filter(([url, init]) => String(url).includes('mural') && (init as RequestInit | undefined)?.method === 'POST');

describe('publicar no mural', () => {
  const PUBLICAR = 'POST /api/minhas-permutas/mural';
  const abrirJanela = async (extra: Parameters<typeof simularApi>[0] = {}) => {
    const f = await abrirTela({ [ROTA_DA_LISTA]: { status: 200, corpo: LISTA }, [PUBLICAR]: { status: 201, corpo: { id: 'o-eu' } }, ...extra }, '/minha-escala?mes=2026-12');
    await userEvent.click(screen.getByRole('button', { name: /^Permuta do serviço do dia 9,/ }));
    return { f, d: within(await screen.findByRole('dialog', { name: 'Permuta' })) };
  };

  it('"Publicar no mural" pede o motivo e fecha a janela no selo "Oferta publicada"', async () => {
    const { f, d } = await abrirJanela();
    await userEvent.click(await d.findByRole('button', { name: /Buscar quem pode trocar/ }));
    await userEvent.click(d.getByRole('button', { name: /Publicar no mural/ }));
    expect(d.getByText('A oferta chega a 3 militares que podem trocar com este serviço. Ela some depois do dia do serviço, se você a retirar ou quando fechar o par.')).toBeInTheDocument();
    const publicar = d.getByRole('button', { name: 'Publicar' });
    expect(publicar).toBeDisabled();
    await userEvent.type(d.getByLabelText('Motivo (obrigatório)'), 'Viagem em família.');
    await userEvent.click(publicar);
    await waitFor(() => expect(chamadasA(f, PUBLICAR)).toBe(1));
    expect(corpoEnviado(f, PUBLICAR)).toEqual({ alocacaoId: 's3', motivo: 'Viagem em família.' });
    expect(await d.findByText('Oferta publicada')).toBeInTheDocument();
    expect(d.getByText(/Ela chegou a 3 militares que podem trocar com você\./)).toBeInTheDocument();
  });

  it('sem nenhum serviço que sirva, a janela oferece publicar mesmo assim', async () => {
    const { f, d } = await abrirJanela({ [ROTA_DA_LISTA]: { status: 200, corpo: { servicos: [], porQueNenhum: ['serviços iguais', 'de hoje em diante'] } } });
    expect(await d.findByText('Você pode publicar a oferta no mural: se alguém passar a poder trocar, ela chega a ele.')).toBeInTheDocument();
    await userEvent.click(d.getByRole('button', { name: /Publicar no mural/ }));
    await userEvent.type(d.getByLabelText('Motivo (obrigatório)'), 'Viagem');
    await userEvent.click(d.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(chamadasA(f, PUBLICAR)).toBe(1));
  });
});

describe('a seção Mural', () => {
  const RESPONDER = 'POST /api/minhas-permutas/mural/o-lima/responder';

  it('lista as ofertas com "Oferecer um serviço meu"', async () => {
    await abrirTela(mural({ ofertas: [OFERTA_DO_LIMA] }));
    const c = await cartao('Oferta de CB LIMA');
    expect(c.getByText('CB LIMA oferece')).toBeInTheDocument();
    expect(c.getByText('Aniversário de casamento.')).toBeInTheDocument();
    expect(c.getByText('O serviço dele').parentElement).toHaveTextContent('dom 20, Pronto 8h às 20hSocorrista da ACO');
    expect(c.getByText('2 serviços seus podem trocar com este. Se CB LIMA escolher o seu, o pedido vai direto ao gestor.')).toBeInTheDocument();
    expect((await secao('Mural')).getAllByRole('article')).toHaveLength(1);
  });

  it('responder abre a janela sem motivo, com os serviços meus que servem', async () => {
    const f = await abrirTela({ ...mural({ ofertas: [OFERTA_DO_LIMA] }), [RESPONDER]: { status: 201, corpo: { id: 'r-eu' } } });
    await userEvent.click((await cartao('Oferta de CB LIMA')).getByRole('button', { name: 'Oferecer um serviço meu' }));
    const d = within(await screen.findByRole('dialog', { name: 'Oferecer um serviço a CB LIMA' }));
    expect(d.getByText('Ele deixa dom 20, Pronto 8h às 20h (Socorrista da ACO). Escolha qual serviço seu você deixa no lugar.')).toBeInTheDocument();
    expect(d.getByText('O motivo é o de CB LIMA: "Aniversário de casamento."')).toBeInTheDocument();
    expect(d.queryByLabelText('Motivo (obrigatório)')).toBeNull();
    const oferecer = d.getByRole('button', { name: 'Oferecer' });
    expect(oferecer).toBeDisabled();
    await userEvent.click(within(d.getByRole('list', { name: 'Seus serviços que podem trocar' })).getAllByRole('button')[1]!);
    await userEvent.click(oferecer);
    await waitFor(() => expect(chamadasA(f, RESPONDER)).toBe(1));
    expect(corpoEnviado(f, RESPONDER)).toEqual({ alocacaoId: 's5' });
    expect(await d.findByText('Oferta enviada a CB LIMA')).toBeInTheDocument();
    await userEvent.click(d.getAllByRole('button', { name: 'Fechar' })[0]!);
    const c = await cartao('Oferta de CB LIMA');
    expect(c.getByText('Você ofereceu ter 15, Pronto 8h às 20h. CB LIMA escolhe entre as respostas que receber.')).toBeInTheDocument();
    expect(c.queryByRole('button', { name: 'Oferecer um serviço meu' })).toBeNull();
  });
});

describe('a minha oferta', () => {
  const ESCOLHER = 'POST /api/minhas-permutas/mural/o-eu/escolher';
  const NOME = 'Sua oferta de sáb 12';

  it('"Escolher" pede "Fechar a oferta com …?", e só a confirmação escolhe', async () => {
    const f = await abrirTela({ ...mural({ minhas: [MINHA_OFERTA] }), [ESCOLHER]: { status: 200, corpo: {} } });
    const c = await cartao(NOME);
    expect(c.getByText('Oferta aberta')).toBeInTheDocument();
    expect(c.getByText('2 militares responderam. Você escolhe um.')).toBeInTheDocument();
    await userEvent.click(c.getByRole('button', { name: 'Escolher CB MORAES' }));
    const confirma = within(c.getByRole('group', { name: 'Confirmar a escolha' }));
    expect(confirma.getByText('Fechar a oferta com CB MORAES?')).toBeInTheDocument();
    expect(confirma.getByText(/^Você deixa sáb 12, JES 20h às 8h e assume sáb 26, JES 20h às 8h\. O seu aceite já está dado/)).toBeInTheDocument();
    await userEvent.click(confirma.getByRole('button', { name: 'Voltar' }));
    expect(POSTS(f)).toEqual([]);
    await userEvent.click(c.getByRole('button', { name: 'Escolher CB MORAES' }));
    await userEvent.click(c.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(chamadasA(f, ESCOLHER)).toBe(1));
    expect(corpoEnviado(f, ESCOLHER)).toEqual({ respostaId: 'r-moraes' });
    expect(await c.findByText('Você escolheu CB MORAES. O pedido foi ao gestor da unidade.')).toBeInTheDocument();
  });

  it('a sem resposta diz a quantos chegou e quando some; "Retirar oferta" retira', async () => {
    const RETIRAR = 'POST /api/minhas-permutas/mural/o-eu/retirar';
    const f = await abrirTela({ ...mural({ minhas: [{ ...MINHA_OFERTA, respostas: [], alcance: 4 }] }), [RETIRAR]: { status: 200, corpo: { ok: true } } });
    const c = await cartao(NOME);
    expect(c.getByText('Ainda ninguém respondeu. A oferta chegou a 4 militares que podem trocar; ela some depois do dia do serviço, se você a retirar ou quando fechar o par.')).toBeInTheDocument();
    await userEvent.click(c.getByRole('button', { name: 'Retirar oferta' }));
    await waitFor(() => expect(chamadasA(f, RETIRAR)).toBe(1));
  });

  it('o serviço com oferta aberta diz "Oferta no mural" e não tem o botão', async () => {
    await abrirTela(mural({ minhas: [MINHA_OFERTA] }), '/minha-escala?mes=2026-12');
    const linha = [...document.querySelectorAll<HTMLButtonElement>('.me-item .linha')][0]!;
    await waitFor(() => expect(linha).toHaveTextContent('Oferta no mural'));
    await userEvent.click(linha);
    expect(linha.closest('.me-item')).toHaveTextContent('Oferta no mural. Veja na aba Permutas.');
    expect(screen.queryByRole('button', { name: /^Permuta do serviço do dia 12,/ })).toBeNull();
  });
});

describe('as respostas que dei', () => {
  it('dizem o que aconteceu: enviada, fechada com outro, retirada (Review Focus 5); a escolhida vira a permuta e não repete', async () => {
    await abrirTela(mural({ respostas: [resposta('a', 'enviada', 22), resposta('b', 'fechada_com_outro', 23), resposta('c', 'retirada', 24), resposta('d', 'escolhida', 25)] }));
    const minhas = await secao('Suas permutas e ofertas');
    expect(minhas.getAllByRole('article')).toHaveLength(3);
    expect(minhas.getByText('Resposta enviada')).toBeInTheDocument();
    expect(minhas.getByText('A oferta foi fechada com outro militar.')).toBeInTheDocument();
    expect(minhas.getByText('A oferta foi retirada.')).toBeInTheDocument();
  });
});

describe('enquanto o mural não chega', () => {
  it('a aba não diz "Nenhuma permuta" antes de saber das ofertas', async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    await abrirTela({ [ROTA_DO_MURAL]: { status: 200, corpo: { ...MURAL_VAZIO, ofertas: [OFERTA_DO_LIMA] }, espera } });
    await waitFor(() => expect(aba()).toHaveTextContent('Permutas0'));
    expect(screen.queryByText('Nenhuma permuta')).toBeNull();
    soltar();
    expect(await screen.findByRole('article', { name: 'Oferta de CB LIMA' })).toBeInTheDocument();
  });
});

describe('a faixa e a tela inicial', () => {
  it('a faixa e a aba contam as ofertas junto com o que espera o aceite', async () => {
    apiDaMinhaEscala(SERVICOS, [ESPERANDO], mural({ ofertas: [OFERTA_DO_LIMA, { ...OFERTA_DO_LIMA, id: 'o2' }] }));
    abrir('/minha-escala?mes=2026-12');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 permuta espera o seu aceite · 2 ofertas no mural'));
    expect(aba()).toHaveTextContent('Permutas3');
  });

  it('a tela inicial avisa também das ofertas, mesmo sem pedido esperando, e pede só as ofertas', async () => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: COMUM }, 'GET /api/minhas-permutas': { status: 200, corpo: [] }, ...mural({ ofertas: [OFERTA_DO_LIMA] }) });
    abrir('/');
    expect(await screen.findByText('1 oferta no mural')).toBeInTheDocument();
    expect(f.mock.calls.map(([url]) => String(url)).filter((u) => u.includes('/mural'))).toEqual(['/api/minhas-permutas/mural?so=ofertas']);
  });
});
