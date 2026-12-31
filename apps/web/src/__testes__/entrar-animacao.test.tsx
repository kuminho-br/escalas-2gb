import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { relogio } from '@/lib/transicao-login/armazem';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// Neste arquivo a cena está sempre "pronta": a imagem carrega de mentira e o `canvas` aceita qualquer desenho (o jsdom não tem `canvas`).
// O relógio da cena é conduzido à mão: `avancar(s)` põe o tempo em `s` segundos desde o clique e roda um quadro.
const CHAVE = 'escalas2gb.login-animacao';
let agora = 0;
let pendente: ((agora: number) => void) | null = null;

function cenaDeMentira() {
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_v: string) {
      queueMicrotask(() => this.onload?.());
    }
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const alvo: Record<string | symbol, unknown> = { canvas: this };
    const ctx: unknown = new Proxy(alvo, {
      get: (a, p) => (p in a ? a[p] : () => ctx),
      set: (a, p, v) => {
        a[p] = v;
        return true;
      },
    });
    return ctx as CanvasRenderingContext2D;
  } as never);
}
async function avancar(segundos: number) {
  agora = segundos * 1000;
  await act(async () => {
    const f = pendente;
    pendente = null;
    f?.(agora);
    await Promise.resolve();
  });
}
/** Deixa as respostas do servidor (de mentira) chegarem, sem mexer no relógio da cena. */
const assentar = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));

beforeEach(() => {
  agora = 0;
  pendente = null;
  localStorage.clear();
  cenaDeMentira();
  vi.spyOn(relogio, 'agora').mockImplementation(() => agora);
  vi.spyOn(relogio, 'quadro').mockImplementation((f) => {
    pendente = f;
    return 1;
  });
  vi.spyOn(relogio, 'cancelar').mockImplementation(() => {
    pendente = null;
  });
});
afterEach(async () => {
  // deixa a cena acabar, para um teste não começar com a do anterior
  for (let i = 0; i < 4 && pendente; i++) await avancar(1000 + i);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function preencherEEntrar() {
  await userEvent.type(await screen.findByLabelText('E-mail'), 'andrade@exemplo.test');
  await userEvent.type(screen.getByLabelText('Senha'), 'senha-qualquer-123');
  await assentar();
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}
function depoisDeEntrar(api: ReturnType<typeof simularApi>) {
  api.mockImplementation(async (entrada: RequestInfo | URL) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const corpo = url.includes('/api/eu') ? EU_EXEMPLO : url.includes('/militares') ? [] : { user: {} };
    return new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
}
const cartaoEscondido = () => screen.getByRole('main').getAttribute('data-cena') === 'tocando';

describe('entrar com a animação', () => {
  it('com a animação, o cartão some no clique e a mensagem de erro só aparece depois do recuo (Review Focus 1)', async () => {
    simularApi({ '/api/eu': { status: 401 }, '/api/auth/sign-in/email': 'rede' });
    abrir('/entrar');
    await preencherEEntrar();
    await assentar();
    expect(cartaoEscondido()).toBe(true);
    // o servidor já falhou, mas o erro nunca vem antes de 0,85 s, e o recuo dura 0,5 s
    await avancar(0.6);
    await avancar(1.2);
    expect(screen.queryByText('Não foi possível falar com o servidor. Tente de novo.')).toBeNull();
    expect(cartaoEscondido()).toBe(true);
    await avancar(1.36);
    expect(await screen.findByText('Não foi possível falar com o servidor. Tente de novo.')).toBeInTheDocument();
    expect(cartaoEscondido()).toBe(false);
    expect(screen.getByLabelText('E-mail')).toHaveValue('andrade@exemplo.test');
    expect(screen.getByLabelText('Senha')).toHaveValue('senha-qualquer-123');
    // o foco vai para a senha por um efeito, depois de o cartão voltar: espera o efeito rodar
    await waitFor(() => expect(screen.getByLabelText('Senha')).toHaveFocus());
    // a animação que termina em erro não conta para as 12 h
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  // 9.3, Review Focus 1 da animação v3: com a resposta lenta e a senha errada, a cena espera encostada (as garras não giram), as mangueiras recuam, o formulário volta com a mensagem e nada trava
  it('login errado depois de uma espera longa: a cena espera, o recuo leva 0,5 s, o formulário volta com a mensagem, e tentar de novo começa a cena outra vez', async () => {
    let responder!: () => void;
    const demora = new Promise<void>((ok) => (responder = ok));
    simularApi({ '/api/eu': { status: 401 }, 'POST /api/auth/sign-in/email': { status: 401, corpo: { code: 'INVALID_EMAIL_OR_PASSWORD' }, espera: demora } });
    abrir('/entrar');
    await preencherEEntrar();
    await assentar();
    await avancar(2.2);
    // o servidor ainda não respondeu: o formulário segue escondido e sem erro (o engate espera encostado)
    expect(cartaoEscondido()).toBe(true);
    expect(screen.queryByText('E-mail ou senha incorretos.')).toBeNull();
    responder();
    await assentar();
    // a resposta recusada chega aos 2,2 s: o recuo vai até 2,7 s, e a tela clareia até 3,0 s
    await avancar(2.4);
    expect(screen.queryByText('E-mail ou senha incorretos.')).toBeNull();
    await avancar(2.75);
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeInTheDocument();
    expect(cartaoEscondido()).toBe(false);
    await avancar(3.1);
    // tentar de novo: a cena começa outra vez, e nada ficou travado da vez anterior
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await assentar();
    expect(cartaoEscondido()).toBe(true);
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('o 403 do servidor mostra a mensagem dele depois do recuo (Review Focus 2)', async () => {
    const vencida = 'Sua senha provisória venceu. Peça uma senha nova ao auxiliar administrativo da sua seção.';
    simularApi({ '/api/eu': { status: 401 }, 'POST /api/auth/sign-in/email': { status: 403, corpo: { message: vencida } } });
    abrir('/entrar');
    await preencherEEntrar();
    await assentar();
    await avancar(0.9);
    expect(screen.queryByText(vencida)).toBeNull();
    await avancar(1.4);
    expect(await screen.findByRole('alert')).toHaveTextContent(vencida);
  });

  it('"Entrando…" aparece 1,6 s depois do clique, se o servidor ainda não respondeu', async () => {
    let soltar = () => {};
    const espera = new Promise<void>((r) => (soltar = r));
    simularApi({ '/api/eu': { status: 401 }, '/api/auth/sign-in/email': { status: 401, corpo: {}, espera } });
    abrir('/entrar');
    await preencherEEntrar();
    await avancar(1.5);
    expect(screen.getByRole('status')).toHaveTextContent('');
    await avancar(1.7);
    expect(screen.getByRole('status')).toHaveTextContent('Entrando…');
    soltar();
    await assentar();
    await avancar(1.8);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('só marca as 12 h quando a animação inteira chega às boas-vindas, e a saudação recebe o foco', async () => {
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await assentar();
    // aprovada logo depois do clique: a tela de login só dá lugar à inicial quando o escuro cobre tudo (0,40 s)
    await avancar(0.3);
    await assentar();
    expect(router.state.location.pathname).toBe('/entrar');
    await avancar(0.45);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    const titulo = await screen.findByRole('heading', { level: 1 });
    // a água só começa com a tela inicial já montada, nunca antes de 0,90 s; as boas-vindas chegam 1,7 s depois dela
    await avancar(1);
    await avancar(2.5);
    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect(titulo).not.toHaveFocus();
    await avancar(2.65);
    expect(localStorage.getItem(CHAVE)).not.toBeNull();
    await waitFor(() => expect(titulo).toHaveFocus());
  });

  /** A entrada até a câmera estar se afastando: o clique, a aprovação com a tela inicial montada e a água. Devolve o roteador. */
  async function entrarAteOAfastamento() {
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await assentar();
    await avancar(0.3);
    await assentar();
    await avancar(0.75);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await screen.findByRole('heading', { level: 1 });
    // aprovada aos 0,75 s (depois da trava), a água começa 0,3 s depois (9.3), em 1,05 s; a câmera começa a se afastar em 1,47 s e passa dos 55% do afastamento em 2,17 s; o pouso é em 2,75 s
    await avancar(1);
    await avancar(2.1);
    return router;
  }
  const chegadas = () => [...document.querySelectorAll('[data-chegada]')].map((e) => e.getAttribute('data-chegada'));

  it('a tela inicial só entra depois do pouso: durante todo o afastamento da câmera, mesmo passados os 55%, tudo fica escondido (6.102.10)', async () => {
    await entrarAteOAfastamento();
    // a saudação, os cartões e o rodapé: mais de um grupo, todos escondidos
    expect(chegadas().length).toBeGreaterThan(2);
    expect(new Set(chegadas())).toEqual(new Set(['escondida']));
    await avancar(2.8);
    expect(new Set(chegadas())).toEqual(new Set(['entrando']));
  });

  it('quem sai da tela inicial durante a animação e volta depois a encontra inteira, sem nada escondido (6.102.10, Review Focus 3)', async () => {
    const router = await entrarAteOAfastamento();
    expect(new Set(chegadas())).toEqual(new Set(['escondida']));
    await act(() => router.navigate({ to: '/minha-ficha' }));
    // a camada vê que a faixa de boas-vindas saiu da tela e se desfaz
    await avancar(2.2);
    await act(() => router.navigate({ to: '/' }));
    await screen.findByRole('heading', { level: 1 });
    expect(chegadas()).toHaveLength(0);
  });

  it('a tela inicial que demora a montar segura a água: a cena espera na junta e pousa do mesmo jeito (achado da revisão final)', async () => {
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await assentar();
    // o escuro cobre a tela aos 0,40 s e a troca de tela começa; a tela inicial só fica pronta aos 3 s (o relógio salta enquanto ela monta)
    await act(async () => {
      const f = pendente;
      pendente = null;
      agora = 450;
      f?.(agora);
      agora = 3000;
      await Promise.resolve();
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await screen.findByRole('heading', { level: 1 });
    // a cena esperou na junta: a água começa aos 3,3 s (3 s da aprovação mais 0,3 s para as garras travarem), e não aos 0,90 s; as boas-vindas vêm 1,7 s depois dela
    await avancar(3.4);
    await avancar(4.5);
    expect(screen.getByRole('main').closest('[inert]')).not.toBeNull();
    expect(localStorage.getItem(CHAVE)).toBeNull();
    await avancar(5.05);
    expect(localStorage.getItem(CHAVE)).not.toBeNull();
  });

  it('se o desenho de um quadro falhar, a cena não prende a tela: o erro do servidor aparece do mesmo jeito (achado da revisão final)', async () => {
    simularApi({ '/api/eu': { status: 401 }, '/api/auth/sign-in/email': 'rede' });
    abrir('/entrar');
    await preencherEEntrar();
    await assentar();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('canvas quebrou');
    });
    await avancar(0.6);
    await avancar(1.4);
    expect(await screen.findByText('Não foi possível falar com o servidor. Tente de novo.')).toBeInTheDocument();
    expect(cartaoEscondido()).toBe(false);
  });

  it('a segunda entrada dentro das 12 h é curta: não inicia a animação', async () => {
    localStorage.setItem(CHAVE, String(Date.now() - 60_000));
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(relogio.quadro).not.toHaveBeenCalled();
  });

  it('com "voltar", a entrada é curta e a pessoa cai na página em que estava (Review Focus 4)', async () => {
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir(`/entrar?sessao=terminou&voltar=${encodeURIComponent('/militares?busca=x')}`);
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await waitFor(() => expect(router.state.location.pathname).toBe('/militares'));
    expect(relogio.quadro).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('com "nunca" gravado, a animação não inicia (6.14)', async () => {
    localStorage.setItem('escalas2gb.login-animacao-quando', 'nunca');
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(relogio.quadro).not.toHaveBeenCalled();
  });

  it('com "sempre" gravado, a animação inicia mesmo logo depois de ter tocado inteira (6.14)', async () => {
    localStorage.setItem('escalas2gb.login-animacao-quando', 'sempre');
    localStorage.setItem(CHAVE, String(Date.now() - 60_000));
    const api = simularApi({ '/api/eu': { status: 401 } });
    abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await assentar();
    expect(relogio.quadro).toHaveBeenCalled();
    expect(cartaoEscondido()).toBe(true);
  });

  it('com menos movimento, não inicia a animação', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    const api = simularApi({ '/api/eu': { status: 401 } });
    const router = abrir('/entrar');
    await screen.findByLabelText('E-mail');
    depoisDeEntrar(api);
    await preencherEEntrar();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(relogio.quadro).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });
});
