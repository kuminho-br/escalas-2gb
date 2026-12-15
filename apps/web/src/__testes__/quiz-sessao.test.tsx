import type { CartaoNoAr, EstadoDoQuiz, SalaAberta, TemaDoQuiz, TemaDoQuizComBaralhos } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { cn } from '@/lib/utils';
import { abrir, cartasProntas, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.118, Task 4: as telas da sessão ao vivo (conduzir, a sala do militar e a projeção). 6.205: no real, e não no Laboratório. Dados fictícios (D7).
const NA_SALA: EstadoDoQuiz = {
  id: 's1', estado: 'sala_aberta', baralho: 'Abordagem', unidadeSigla: '1ª SB', data: '2026-12-04', conduzo: true, numero: null, total: 4, cartao: null,
  jogadores: 3, responderam: 0, divisao: null,
  sala: [{ nome: 'SD ALFA', equipe: 'ABT' }, { nome: 'SD BRAVO', equipe: 'ABT' }, { nome: 'SD CHARLIE', equipe: 'Sem guarnição' }],
  placar: [], equipes: [{ nome: 'ABT', jogadores: 2, pressao: 0 }, { nome: 'Sem guarnição', jogadores: 1, pressao: 0 }], teto: 4400, podio: [], eu: null,
};
const CARTAO: CartaoNoAr = {
  id: 'c1', pergunta: 'Qual a primeira ação no salvamento aquático?', tipo: 'multipla',
  alternativas: [{ letra: 'A', texto: 'Jogar a boia' }, { letra: 'B', texto: 'Pular na água' }, { letra: 'C', texto: 'Chamar apoio' }, { letra: 'D', texto: 'Esperar' }],
  tempoSegundos: 20, restanteMs: 15_000, certa: null,
};
const noAr = (extra: Partial<EstadoDoQuiz> = {}): EstadoDoQuiz => ({ ...NA_SALA, estado: 'pergunta_no_ar', numero: 1, cartao: CARTAO, responderam: 1, ...extra });
const PLACAR = [
  { posicao: 1, nome: 'SD ALFA', pontos: 2800, emLinha: true },
  { posicao: 2, nome: 'SD DELTA', pontos: 1900, emLinha: false },
  { posicao: 3, nome: 'SD ECO', pontos: 1700, emLinha: false },
  { posicao: 4, nome: 'SD FOX', pontos: 900, emLinha: false },
  { posicao: 5, nome: 'SD GOLF', pontos: 0, emLinha: false },
];
const fechada = (estado: 'respostas' | 'placar', extra: Partial<EstadoDoQuiz> = {}): EstadoDoQuiz =>
  noAr({
    estado, cartao: { ...CARTAO, certa: 'A', restanteMs: 0 }, jogadores: 7, responderam: 6, divisao: { A: 5, B: 1, C: 0, D: 0 },
    equipes: [{ nome: 'ABT', jogadores: 6, pressao: 533 }, { nome: 'Sem guarnição', jogadores: 1, pressao: 750 }], placar: PLACAR, ...extra,
  });
const NO_PODIO: EstadoDoQuiz = { ...fechada('placar'), estado: 'podio', cartao: null, numero: null, divisao: null, podio: PLACAR.slice(0, 3) };
const EU = { equipe: 'ABT', pontos: 0, posicao: 4, acertos: 0, perguntas: 0, sequencia: 0, respondida: null, ultima: null };

const rotas = {
  '/api/eu': { status: 200, corpo: EU_EXEMPLO },
  'POST /api/quiz/sessoes/s1/entrar': { status: 204 },
  'POST /api/quiz/sessoes/s1/avancar': { status: 204 },
  'POST /api/quiz/sessoes/s1/responder': { status: 204 },
} as const;

/** A API com o estado da sala s1 que o teste troca no meio (o `simularApi` responde sempre o mesmo). */
function api(inicial: EstadoDoQuiz, extra: Parameters<typeof simularApi>[0] = {}) {
  const sala = { estado: inicial };
  const f = simularApi({ ...rotas, ...extra });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
    if (url.pathname === '/api/quiz/sessoes/s1/estado' && !('/api/quiz/sessoes/s1/estado' in extra)) {
      await padrao(entrada, init);
      return new Response(JSON.stringify(sala.estado), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return padrao(entrada, init);
  });
  return { f, sala };
}
const AVANCAR = 'POST /api/quiz/sessoes/s1/avancar';
const ESTADO = 'GET /api/quiz/sessoes/s1/estado';

beforeEach(() => {
  sessionStorage.clear();
});
afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
});

describe('conduzir', () => {
  it('na sala, diz quem está e "Liberar o questionário" chama avançar', async () => {
    const { f } = api(NA_SALA);
    abrir('/quiz/conduzir/s1');
    expect(await screen.findByText('Na sala, esperando')).toBeInTheDocument();
    expect(screen.getByText('SD CHARLIE')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Liberar o questionário' }));
    await waitFor(() => expect(corpoEnviado(f, AVANCAR)).toEqual({ de: 'sala_aberta', cartaoId: null }));
  });

  it.each([
    ['pergunta_no_ar', noAr(), 'Pergunta 1 de 4 no ar', 'Mostrar as respostas agora', 'c1'],
    ['respostas', fechada('respostas'), 'Respostas da pergunta 1', 'Mostrar o placar', 'c1'],
    ['placar no meio', fechada('placar'), 'Placar depois da pergunta 1', 'Próxima pergunta', 'c1'],
    ['placar no fim', fechada('placar', { numero: 4 }), 'Placar depois da pergunta 4', 'Mostrar o pódio', 'c1'],
    ['podio', NO_PODIO, 'Pódio', 'Encerrar a sala', null],
  ])('o botão principal segue o estado: %s', async (_, estado, titulo, botao, cartaoId) => {
    const { f } = api(estado);
    abrir('/quiz/conduzir/s1');
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: botao }));
    await waitFor(() => expect(corpoEnviado(f, AVANCAR)).toEqual({ de: estado.estado, cartaoId }));
  });

  it('"Encerrar agora" pede confirmação e manda encerrar', async () => {
    const { f } = api(noAr());
    abrir('/quiz/conduzir/s1');
    await userEvent.click(await screen.findByRole('button', { name: 'Encerrar agora' }));
    expect(chamadasA(f, AVANCAR)).toBe(0);
    await responderConfirmacao('Encerrar');
    await waitFor(() => expect(corpoEnviado(f, AVANCAR)).toEqual({ de: 'pergunta_no_ar', cartaoId: 'c1', encerrar: true }));
  });

  it('encerrada, não há botão de conduzir e a tela para de perguntar', async () => {
    const { f } = api({ ...NO_PODIO, estado: 'encerrada' });
    abrir('/quiz/conduzir/s1');
    expect(await screen.findByText('Encerrado')).toBeInTheDocument();
    for (const nome of ['Liberar o questionário', 'Encerrar agora', 'Encerrar a sala']) expect(screen.queryByRole('button', { name: nome })).toBeNull();
    await new Promise((r) => setTimeout(r, 1500));
    expect(chamadasA(f, ESTADO)).toBe(1);
  });

  it('com a sala aberta, lê o estado a cada segundo', async () => {
    const { f } = api(NA_SALA);
    abrir('/quiz/conduzir/s1');
    await screen.findByText('Na sala, esperando');
    await waitFor(() => expect(chamadasA(f, ESTADO)).toBeGreaterThan(1), { timeout: 3000 });
  });

  it('quando todos respondem, as respostas aparecem sem ninguém tocar', async () => {
    const { f } = api(noAr({ responderam: 3 }));
    abrir('/quiz/conduzir/s1');
    await waitFor(() => expect(corpoEnviado(f, AVANCAR)).toEqual({ de: 'pergunta_no_ar', cartaoId: 'c1' }), { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 1500));
    expect(chamadasA(f, AVANCAR)).toBe(1);
  });

  it('quando o tempo acaba, as respostas aparecem depois da folga', async () => {
    const { f } = api(noAr({ cartao: { ...CARTAO, restanteMs: 0 } }));
    abrir('/quiz/conduzir/s1');
    await screen.findByText('Pergunta 1 de 4 no ar');
    expect(chamadasA(f, AVANCAR)).toBe(0);
    await waitFor(() => expect(chamadasA(f, AVANCAR)).toBe(1), { timeout: 4000 });
  });

  it('com tempo e gente faltando responder, ninguém avança sozinho', async () => {
    const { f } = api(noAr());
    abrir('/quiz/conduzir/s1');
    await screen.findByText('Pergunta 1 de 4 no ar');
    await new Promise((r) => setTimeout(r, 1800));
    expect(chamadasA(f, AVANCAR)).toBe(0);
  });
});

describe('a sala do militar', () => {
  it('entra sozinho e diz que ele está na sala, com a equipe', async () => {
    const { f } = api({ ...NA_SALA, conduzo: false, sala: [], equipes: [], eu: EU });
    abrir('/quiz/sala/s1');
    expect(await screen.findByText('Você está na sala.')).toBeInTheDocument();
    expect(screen.getByText('Equipe ABT')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/quiz/sessoes/s1/entrar')).toBe(1);
  });

  it('as quatro alternativas têm letra, forma e cor; depois de responder, "Resposta enviada"', async () => {
    const { f, sala } = api(noAr({ conduzo: false, eu: EU }));
    abrir('/quiz/sala/s1');
    expect(await screen.findByText(CARTAO.pergunta)).toBeInTheDocument();
    const botoes = within(screen.getByRole('group', { name: 'Alternativas' })).getAllByRole('button');
    expect(botoes.map((b) => b.getAttribute('aria-label'))).toEqual(['A, triângulo: Jogar a boia', 'B, losango: Pular na água', 'C, círculo: Chamar apoio', 'D, quadrado: Esperar']);
    expect(botoes.map((b) => b.querySelector('[data-forma]')?.getAttribute('data-forma'))).toEqual(['triângulo', 'losango', 'círculo', 'quadrado']);
    expect(new Set(botoes.map((b) => b.getAttribute('data-cor'))).size).toBe(4);
    expect(screen.getByRole('timer')).toHaveAccessibleName('15 segundos');
    sala.estado = noAr({ conduzo: false, eu: { ...EU, respondida: 'B' } });
    await userEvent.click(botoes[1]!);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/quiz/sessoes/s1/responder')).toEqual({ cartaoId: 'c1', alternativa: 'B' }));
    expect(await screen.findByText('Resposta enviada. Espere o tempo acabar.')).toBeInTheDocument();
    for (const b of within(screen.getByRole('group', { name: 'Alternativas' })).getAllByRole('button')) expect(b).toBeDisabled();
  });

  it('a recusa da resposta aparece', async () => {
    api(noAr({ conduzo: false, eu: EU }), { 'POST /api/quiz/sessoes/s1/responder': { status: 409, corpo: { erro: 'O tempo acabou.' } } });
    abrir('/quiz/sala/s1');
    await userEvent.click(await screen.findByRole('button', { name: 'A, triângulo: Jogar a boia' }));
    expect(await screen.findByText('O tempo acabou.')).toBeInTheDocument();
  });

  it('nas respostas, o acerto mostra os pontos e a linha pressurizada', async () => {
    api(fechada('respostas', { conduzo: false, eu: { ...EU, pontos: 2150, sequencia: 3, acertos: 3, perguntas: 3, respondida: 'A', ultima: { respondeu: true, acertou: true, pontos: 1150 } } }));
    abrir('/quiz/sala/s1');
    expect(await screen.findByText('+1150')).toBeInTheDocument();
    expect(screen.getByText('Certo!')).toBeInTheDocument();
    expect(screen.getByText('3 seguidas: linha pressurizada, +200')).toBeInTheDocument();
  });

  it('o erro diz qual era a certa', async () => {
    api(fechada('respostas', { conduzo: false, eu: { ...EU, perguntas: 1, respondida: 'B', ultima: { respondeu: true, acertou: false, pontos: 0 } } }));
    abrir('/quiz/sala/s1');
    expect(await screen.findByText('Não foi desta vez')).toBeInTheDocument();
    expect(screen.getByText(/A certa era/)).toHaveTextContent('A certa era A: Jogar a boia.');
  });

  it('no placar, a posição dele e o convite a olhar a tela', async () => {
    api(fechada('placar', { conduzo: false, placar: [], eu: { ...EU, pontos: 950, posicao: 3, perguntas: 1, ultima: { respondeu: true, acertou: true, pontos: 950 } } }));
    abrir('/quiz/sala/s1');
    expect(await screen.findByText('3º lugar')).toBeInTheDocument();
    expect(screen.getByText('950 pontos. Olhe a tela: a pressão da sua equipe está lá.')).toBeInTheDocument();
  });

  it('no fim, a posição e quantas acertou das que enfrentou', async () => {
    api({ ...NO_PODIO, conduzo: false, placar: PLACAR, eu: { ...EU, pontos: 1900, posicao: 2, acertos: 2, perguntas: 3 } });
    abrir('/quiz/sala/s1');
    expect(await screen.findByText('2º lugar')).toBeInTheDocument();
    expect(screen.getByText('Você acertou 2 de 3.')).toBeInTheDocument();
  });

  // 6.205, decisão 21: quem montou o baralho conduz (o estado vem), mas não joga
  it('quem montou o baralho ouve a frase ao tentar entrar, mesmo conduzindo a sala', async () => {
    const frase = 'Quem montou este baralho não compete nele. Você pode conduzir a sessão.';
    api(NA_SALA, { 'POST /api/quiz/sessoes/s1/entrar': { status: 403, corpo: { erro: frase } } });
    abrir('/quiz/sala/s1');
    expect(await screen.findByText(frase)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Como funcionam os pontos' })).toBeNull();
  });

  it('quem não está de serviço ouve a frase da recusa', async () => {
    const frase = 'Esta sala é de quem está de serviço no horário da instrução.';
    api(NA_SALA, {
      'POST /api/quiz/sessoes/s1/entrar': { status: 403, corpo: { erro: frase } },
      '/api/quiz/sessoes/s1/estado': { status: 403, corpo: { erro: 'Entre na sala para acompanhar.' } },
    });
    abrir('/quiz/sala/s1');
    expect(await screen.findByText(frase)).toBeInTheDocument();
    expect(screen.queryByText('Você está na sala.')).toBeNull();
  });
});

// 6.205, Review Focus 5 (decisões 15 e 16 do quiz)
describe('como funcionam os pontos', () => {
  const BOTAO = 'Como funcionam os pontos';

  it('abre por cima da sala com as regras dos pontos e fecha sem tirar o militar da sessão', async () => {
    const { f } = api({ ...NA_SALA, conduzo: false, eu: EU });
    const router = abrir('/quiz/sala/s1');
    await userEvent.click(await screen.findByRole('button', { name: BOTAO }));
    const folha = await screen.findByRole('dialog', { name: BOTAO });
    const linhas = within(folha).getAllByRole('term').map((t) => [t.textContent, t.nextElementSibling?.textContent]);
    expect(linhas).toEqual([
      ['Acertou na hora', '1000'],
      ['Acertou na metade do tempo', '750'],
      ['Acertou no último segundo', '500'],
      ['Errou ou não respondeu', '0'],
      ['A cada 3 acertos seguidos', '+200'],
    ]);
    expect(folha).toHaveTextContent('O acerto vale de 500 a 1000: quanto mais rápido, mais pontos.');
    expect(within(folha).queryByText(/continua correndo/)).toBeNull();
    await userEvent.click(within(folha).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Você está na sala.' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/quiz/sala/s1');
    expect(chamadasA(f, 'POST /api/quiz/sessoes/s1/entrar')).toBe(1);
  });

  it('com pergunta no ar, avisa que o tempo continua correndo', async () => {
    api(noAr({ conduzo: false, eu: EU }));
    abrir('/quiz/sala/s1');
    await userEvent.click(await screen.findByRole('button', { name: BOTAO }));
    expect(within(await screen.findByRole('dialog')).getByText('O tempo da pergunta continua correndo.')).toBeInTheDocument();
  });

  it('pergunta nova no ar fecha a folha, para o militar não perder o tempo dela', async () => {
    const { sala } = api({ ...NA_SALA, conduzo: false, eu: EU });
    abrir('/quiz/sala/s1');
    await userEvent.click(await screen.findByRole('button', { name: BOTAO }));
    await screen.findByRole('dialog');
    sala.estado = noAr({ conduzo: false, eu: EU });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 });
    expect(screen.getByRole('group', { name: 'Alternativas' })).toBeInTheDocument();
  });
});

describe('a tela projetada', () => {
  /** A tela projetada já com a sala lida (antes disso ela é só a espera). */
  const tela = async () => {
    const t = await screen.findByRole('region', { name: 'Tela do quiz' });
    await within(t).findByText('Quiz, Abordagem');
    return t;
  };

  it('as letras do palco não se perdem quando se junta uma cor', () => {
    expect(cn('text-palco-corpo', 'text-quiz-apagado')).toBe('text-palco-corpo text-quiz-apagado');
    expect(cn('text-palco-degrau', 'text-white')).toBe('text-palco-degrau text-white');
  });

  it('enquanto projeta, a página por baixo não rola (o projetor não ganha barra)', async () => {
    api(NA_SALA);
    abrir('/quiz/projetar/s1');
    await tela();
    expect(document.documentElement).toHaveClass('overflow-hidden');
    await userEvent.click(screen.getByRole('link', { name: 'Sair da tela' }));
    await waitFor(() => expect(document.documentElement).not.toHaveClass('overflow-hidden'));
  });

  it('na sala, quem chegou, por equipe', async () => {
    api(NA_SALA);
    abrir('/quiz/projetar/s1');
    const t = await tela();
    expect(within(t).getByText('3 na sala')).toHaveClass('text-palco-corpo');
    expect(within(within(t).getByRole('list', { name: 'ABT' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['SD ALFA', 'SD BRAVO']);
    expect(within(t).getByRole('list', { name: 'Sem guarnição' })).toHaveTextContent('SD CHARLIE');
  });

  it('com a pergunta no ar, a pergunta, o relógio e quantos responderam, sem entregar a certa', async () => {
    api(noAr({ jogadores: 5, responderam: 3 }));
    abrir('/quiz/projetar/s1');
    const t = await tela();
    expect(within(t).getByRole('heading', { name: CARTAO.pergunta })).toBeInTheDocument();
    expect(within(t).getByText('Pergunta 1 de 4')).toBeInTheDocument();
    expect(within(t).getByRole('timer')).toHaveAccessibleName('15 segundos');
    expect(within(t).getByText('3 de 5 responderam')).toBeInTheDocument();
    expect(within(within(t).getByRole('list', { name: 'Alternativas' })).getAllByRole('listitem').map((x) => x.getAttribute('aria-label'))).toEqual(['A, triângulo: Jogar a boia', 'B, losango: Pular na água', 'C, círculo: Chamar apoio', 'D, quadrado: Esperar']);
    expect(within(t).queryByText(/certa/i)).toBeNull();
  });

  it('nas respostas, a divisão e a certa', async () => {
    api(fechada('respostas'));
    abrir('/quiz/projetar/s1');
    const t = await tela();
    expect(within(t).getByText('5 de 7 acertaram')).toBeInTheDocument();
    expect(within(within(t).getByRole('list', { name: 'Alternativas' })).getAllByRole('listitem').map((x) => x.getAttribute('aria-label'))).toEqual(['A, triângulo: Jogar a boia. 5 respostas. A certa.', 'B, losango: Pular na água. 1 resposta.', 'C, círculo: Chamar apoio. 0 respostas.', 'D, quadrado: Esperar. 0 respostas.']);
  });

  it('no placar, o manômetro de cada equipe e os cinco primeiros', async () => {
    api(fechada('placar'));
    abrir('/quiz/projetar/s1');
    const t = await tela();
    expect(within(t).getByRole('heading', { name: 'A pressão de cada guarnição' })).toBeInTheDocument();
    const abt = within(t).getByRole('meter', { name: 'Pressão da equipe ABT' });
    expect(abt).toHaveAttribute('aria-valuenow', '533');
    expect(abt).toHaveAttribute('aria-valuemax', '4400');
    expect(within(t).getByRole('meter', { name: 'Pressão da equipe Sem guarnição' })).toHaveAttribute('aria-valuenow', '750');
    const cinco = within(within(t).getByRole('list', { name: 'Os cinco primeiros' })).getAllByRole('listitem');
    expect(cinco).toHaveLength(5);
    expect(cinco[0]).toHaveTextContent('SD ALFA');
    expect(cinco[0]).toHaveTextContent('2800');
    expect(cinco[0]).toHaveTextContent('linha pressurizada');
  });

  it('no pódio, os três primeiros e a equipe de maior pressão', async () => {
    api(NO_PODIO);
    abrir('/quiz/projetar/s1');
    const t = await tela();
    expect(within(t).getByRole('heading', { name: 'Linha mais pressurizada: Sem guarnição.' })).toBeInTheDocument();
    expect(within(within(t).getByRole('list', { name: 'Pódio' })).getAllByRole('listitem').map((x) => x.getAttribute('aria-label'))).toEqual(['1º lugar: SD ALFA, 2800 pontos', '2º lugar: SD DELTA, 1900 pontos', '3º lugar: SD ECO, 1700 pontos']);
  });
});

describe('o módulo e as salas', () => {
  const SALA: SalaAberta = { id: 's1', baralho: 'Abordagem', unidadeSigla: '1ª SB', estado: 'sala_aberta', conduzo: false, entrei: false };
  const TEMA: TemaDoQuiz = { id: 't1', nome: 'Salvamento', temaPaiId: null, baralhos: 1 };
  const COM_BARALHOS: TemaDoQuizComBaralhos = { id: 't1', nome: 'Salvamento', temaPaiId: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', podeMexer: true, baralhos: [{ id: 'b1', temaId: 't1', nome: 'Abordagem', unidadeId: 'u-1sb', unidadeSigla: '1ª SB', cartoes: 4, copia: null, usadoEm: null }] };

  // 6.205, Review Focus 2
  it('no Laboratório o módulo não aparece, o endereço volta ao início e a tela inicial nem pergunta pelas salas', async () => {
    entrarNoModo();
    const f = simularApi({ '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/lab/quiz/salas-abertas': { status: 200, corpo: [SALA] } });
    const router = abrir('/quiz');
    expect(await screen.findByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    await cartasProntas();
    expect(screen.queryByRole('link', { name: /Quiz da instrução/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Quiz aberto' })).toBeNull();
    expect(chamadasA(f, 'GET /api/lab/quiz/salas-abertas')).toBe(0);
  });

  it('no real, a carta do quiz está na tela inicial e, sem sala aberta, não há chamada', async () => {
    simularApi({ ...rotas, '/api/quiz/salas-abertas': { status: 200, corpo: [] } });
    abrir('/');
    await cartasProntas();
    expect(within(screen.getByRole('navigation', { name: 'Módulos' })).getByRole('link', { name: /Quiz da instrução/ })).toHaveAttribute('href', '/quiz');
    expect(screen.queryByRole('region', { name: 'Quiz aberto' })).toBeNull();
  });

  it('com sala aberta, a tela inicial chama o militar de serviço', async () => {
    simularApi({ ...rotas, '/api/quiz/salas-abertas': { status: 200, corpo: [SALA] } });
    abrir('/');
    const aviso = await screen.findByRole('region', { name: 'Quiz aberto' });
    expect(aviso).toHaveTextContent('Abordagem');
    expect(within(aviso).getByRole('link', { name: 'Entrar na sala' })).toHaveAttribute('href', '/quiz/sala/s1');
  });

  // 6.205, decisão 16: o texto de ajuda do módulo também explica os pontos
  it('a tela das salas tem a ajuda do módulo', async () => {
    simularApi({
      ...rotas,
      '/api/quiz/salas-abertas': { status: 200, corpo: [] },
      '/api/unidades/u-1sb/ajuda': { status: 200, corpo: [{ chave: 'quiz', rotulo: 'Quiz da instrução', texto: 'Como funcionam os pontos: texto de teste.', origem: 'inicial', deQuem: null }] },
    });
    abrir('/quiz');
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Quiz da instrução' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Quiz da instrução' })).toHaveTextContent('Como funcionam os pontos: texto de teste.');
  });

  it('nas salas, quem conduz volta à condução ou projeta; quem não conduz entra', async () => {
    simularApi({
      ...rotas,
      '/api/quiz/salas-abertas': { status: 200, corpo: [{ ...SALA, conduzo: true }, { ...SALA, id: 's2', baralho: 'Incêndio', unidadeSigla: '2ª SB' }] },
      '/api/quiz/temas': { status: 403, corpo: { erro: 'Você não cuida da Instrução desta unidade.' } },
    });
    abrir('/quiz');
    const minha = (await screen.findByRole('heading', { name: 'Abordagem' })).closest('li')!;
    expect(within(minha).getByRole('link', { name: 'Conduzir' })).toHaveAttribute('href', '/quiz/conduzir/s1');
    expect(within(minha).getByRole('link', { name: 'Tela projetada' })).toHaveAttribute('href', '/quiz/projetar/s1');
    const outra = screen.getByRole('heading', { name: 'Incêndio' }).closest('li')!;
    expect(within(outra).getByRole('link', { name: 'Entrar na sala' })).toHaveAttribute('href', '/quiz/sala/s2');
    expect(within(outra).queryByRole('link', { name: 'Conduzir' })).toBeNull();
    // quem não pode conduzir não vê "Abrir uma sala"
    expect(screen.queryByRole('heading', { name: 'Abrir uma sala' })).toBeNull();
  });

  /** O primeiro pedido de abrir encontra uma sala aberta; o seguinte abre. */
  function comSalaAberta(podeMexer: boolean) {
    const f = simularApi({
      ...rotas,
      '/api/quiz/salas-abertas': { status: 200, corpo: [] },
      '/api/quiz/temas': { status: 200, corpo: [TEMA] },
      '/api/quiz/temas/t1': { status: 200, corpo: { ...COM_BARALHOS, podeMexer } },
      'POST /api/quiz/sessoes': { status: 201, corpo: { id: 's1' } },
      '/api/quiz/sessoes/s1/estado': { status: 200, corpo: NA_SALA },
    });
    const padrao = f.getMockImplementation()!;
    let pedidos = 0;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      if (url.pathname === '/api/quiz/sessoes' && init?.method === 'POST' && pedidos++ === 0) {
        await padrao(entrada, init);
        return new Response(JSON.stringify({ erro: 'Já há uma sala aberta nesta unidade.' }), { status: 409, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(entrada, init);
    });
    return f;
  }

  it('com uma sala aberta na unidade, quem cuida da Instrução pode encerrá-la e abrir a nova', async () => {
    const f = comSalaAberta(true);
    const router = abrir('/quiz');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir a sala com Abordagem' }));
    await responderConfirmacao('Encerrar e abrir');
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/quiz/sessoes')).toEqual({ baralhoId: 'b1', substituir: true }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/quiz/conduzir/s1'));
  });

  it('quem não cuida da Instrução só ouve que há uma sala aberta', async () => {
    const f = comSalaAberta(false);
    abrir('/quiz');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir a sala com Abordagem' }));
    expect(await screen.findByText('Já há uma sala aberta nesta unidade.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(chamadasA(f, 'POST /api/quiz/sessoes')).toBe(1);
  });

  it('quem pode conduzir abre a sala de um baralho e vai para a condução', async () => {
    const f = simularApi({
      ...rotas,
      '/api/quiz/salas-abertas': { status: 200, corpo: [] },
      '/api/quiz/temas': { status: 200, corpo: [TEMA] },
      '/api/quiz/temas/t1': { status: 200, corpo: COM_BARALHOS },
      '/api/minhas-instrucoes': { status: 200, corpo: { vigentes: [{ id: 'i1', titulo: 'Salvamento aquático' }], proximas: [], naoLidas: 0, registrarHoje: null } },
      'POST /api/quiz/sessoes': { status: 201, corpo: { id: 's1' } },
      '/api/quiz/sessoes/s1/estado': { status: 200, corpo: NA_SALA },
    });
    const router = abrir('/quiz');
    expect(await screen.findByLabelText('Quiz de qual instrução')).toHaveValue('i1');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir a sala com Abordagem' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/quiz/sessoes')).toEqual({ baralhoId: 'b1', instrucaoId: 'i1' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/quiz/conduzir/s1'));
  });
});
