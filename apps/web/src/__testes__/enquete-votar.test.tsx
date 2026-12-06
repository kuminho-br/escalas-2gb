import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CandidatosDaEnquete, MinhaEnquete } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { CANDIDATOS, CAT_ADM, CAT_OP, ENQUETE_ID, ENQUETE_OFICIAL, ENQUETE_PENDENTE, ENQUETE_VOTADA } from './apoio-enquete';

// 6.122, Tarefa 7: a tela de votar em duas missões. Nomes fictícios.
const MINHA = '/api/enquetes/minha';
const LISTA = `/api/enquetes/${ENQUETE_ID}/candidatos`;
const VOTO = `POST /api/enquetes/${ENQUETE_ID}/voto`;
type Rotas = Parameters<typeof simularApi>[0];

const rotas = (extra: Rotas = {}, minha: MinhaEnquete = ENQUETE_PENDENTE, candidatos: CandidatosDaEnquete = CANDIDATOS): Rotas => ({
  '/api/eu': { status: 200, corpo: EU_EXEMPLO },
  [MINHA]: { status: 200, corpo: minha },
  [LISTA]: { status: 200, corpo: candidatos },
  [VOTO]: { status: 201, corpo: ENQUETE_VOTADA },
  ...extra,
});
const tela = () => document.querySelector<HTMLElement>('.ti.enq')!;
const fase = () => tela().dataset.fase;
const voz = () => tela().querySelector('.enq-voz')!.textContent;
const lista = (nome: string) => screen.findByRole('list', { name: nome });
const lado = (nome: string) => screen.getByRole('region', { name: nome });
const passar = async (ms: number) => {
  await act(() => vi.advanceTimersByTimeAsync(ms));
};
let user: ReturnType<typeof userEvent.setup>;

async function comecar() {
  await user.click(await screen.findByRole('button', { name: 'Começar a votação' }));
  await lista('Destaque operacional');
}
async function escolher(categoria: string, nome: RegExp) {
  await user.click(within(await lista(categoria)).getByRole('button', { name: nome }));
}
async function ateARevisao() {
  await comecar();
  await escolher('Destaque operacional', /BETA/);
  await passar(1050);
  await escolher('Destaque administrativo', /GAMA/);
  await passar(1050);
  expect(fase()).toBe('revisao');
}
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a votação em duas missões', () => {
  it('a abertura chama para começar', async () => {
    simularApi(rotas());
    abrir('/destaques');
    expect(await screen.findByRole('heading', { name: 'Escolha os destaques do 2º GB' })).toBeInTheDocument();
    expect(screen.getByText('Um militar do Pronto e um do Adm. Você vota uma vez só.')).toBeInTheDocument();
    expect(screen.getByText('Faltam 98 votos, e um deles é o seu.')).toBeInTheDocument();
    expect(tela().querySelector('.enq-tropa')).toHaveTextContent('214 de 312 militares já votaram');
    expect(screen.getByRole('heading', { level: 1, name: 'Destaques do 2º GB' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tela inicial' })).toHaveAttribute('href', '/');
    expect(fase()).toBe('abertura');
    // a tela é só a votação: o único cabeçalho é o da enquete, sem o do sistema
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getByRole('banner')).toHaveClass('enq-topo');
    expect(document.documentElement.dataset.tema).toBe('escuro');
  });

  it('vota nas duas missões, revisa e confirma', async () => {
    const fetchFalso = simularApi(rotas());
    abrir('/destaques');
    await comecar();
    expect(within(lado('Destaque operacional')).getByText('Missão 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('Quem mais se destacou no serviço do Pronto.')).toBeInTheDocument();
    expect(screen.getByText('2 militares do Pronto. Você não aparece na lista.')).toBeInTheDocument();
    await escolher('Destaque operacional', /BETA/);
    expect(fase()).toBe('m1');
    const selo = lado('Destaque operacional').querySelector('.enq-cravo')!;
    expect(selo).toHaveClass('bate');
    expect(selo).toHaveTextContent('CB BETA');
    expect(selo).toHaveTextContent('1ª SB / 2º GB');
    expect(lado('Destaque operacional')).toHaveClass('treme');
    await passar(1050);
    expect(fase()).toBe('m2');
    expect(screen.getByText('Quem mais se destacou no trabalho do Adm.')).toBeInTheDocument();
    expect(screen.getByText('1 militar do Adm.')).toBeInTheDocument();
    await escolher('Destaque administrativo', /GAMA/);
    await passar(1050);
    expect(fase()).toBe('revisao');
    expect(screen.getByText('Depois de confirmar, o voto não muda.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    expect(await screen.findByRole('heading', { name: 'Você ajudou a escolher os destaques do 2º GB' })).toBeInTheDocument();
    expect(corpoEnviado(fetchFalso, VOTO)).toEqual({ votos: [{ categoriaId: CAT_OP, votadoId: 'a1' }, { categoriaId: CAT_ADM, votadoId: 'a2' }] });
    expect(screen.getByText('Voto registrado em 12/03/2027, às 12h14')).toBeInTheDocument();
    expect(tela()).toHaveClass('vivo');
    const tropa = tela().querySelector('.enq-final .tropa')!;
    expect(tropa).toHaveTextContent('Você é um dos 214 militares do 2º GB que já votaram');
    await passar(1900);
    expect(tropa).toHaveTextContent('Você é um dos 215 militares do 2º GB que já votaram');
    expect(tropa.querySelector('b')).toHaveClass('enq-brilha');
    expect(screen.getByRole('link', { name: 'Voltar à tela inicial' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: 'Trocar' })).toBeNull();
  });

  it('a busca ignora acento', async () => {
    simularApi(rotas());
    abrir('/destaques');
    await comecar();
    const busca = screen.getByRole('searchbox', { name: 'Buscar pelo nome de guerra' });
    await user.type(busca, 'falcao');
    const itens = within(await lista('Destaque operacional')).getAllByRole('button');
    expect(itens).toHaveLength(1);
    expect(itens[0]).toHaveTextContent('3º SGT FALCÃO');
    expect(screen.getByText('1 militar com esse nome')).toBeInTheDocument();
    await user.clear(busca);
    await user.type(busca, 'zzz');
    expect(screen.getByText('Ninguém com esse nome no Pronto. Confira como se escreve o nome de guerra.')).toBeInTheDocument();
    expect(screen.getByText('0 militares com esse nome')).toBeInTheDocument();
  });

  it('Trocar volta à missão antes de confirmar', async () => {
    simularApi(rotas());
    abrir('/destaques');
    await ateARevisao();
    await user.click(within(lado('Destaque operacional')).getByRole('button', { name: 'Trocar' }));
    expect(fase()).toBe('m1');
    expect(lado('Destaque operacional').querySelector('.enq-cravo')).toBeNull();
    expect(lado('Destaque administrativo').querySelector('.enq-cravo')).toHaveTextContent('GAMA');
    await escolher('Destaque operacional', /FALCÃO/);
    await passar(1050);
    expect(fase()).toBe('revisao');
    // tocar no lado travado também volta à missão dele
    await user.click(lado('Destaque administrativo').querySelector<HTMLElement>('.enq-selo')!);
    expect(fase()).toBe('m2');
  });

  it('as setas andam pela lista e Enter escolhe', async () => {
    simularApi(rotas());
    abrir('/destaques');
    await comecar();
    screen.getByRole('searchbox', { name: 'Buscar pelo nome de guerra' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveTextContent('BETA');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveTextContent('FALCÃO');
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toHaveTextContent('BETA');
    await user.keyboard('{Enter}');
    expect(lado('Destaque operacional').querySelector('.enq-cravo')).toHaveTextContent('CB BETA');
  });

  it('a imagem segue o sexo', async () => {
    for (const [sexo, sufixo] of [['F', 'f'], [null, 'm']] as const) {
      simularApi(rotas({}, { ...ENQUETE_PENDENTE, sexo }));
      abrir('/destaques');
      await screen.findByRole('button', { name: 'Começar a votação' });
      expect(lado('Destaque operacional').querySelector<HTMLElement>('.foto')!.style.backgroundImage).toContain(`/enquete/enquete-operacional-${sufixo}.jpg`);
      expect(lado('Destaque administrativo').querySelector<HTMLElement>('.foto')!.style.backgroundImage).toContain(`/enquete/enquete-administrativo-${sufixo}.jpg`);
      document.body.innerHTML = '';
    }
  });

  it('erro ao gravar mantém as escolhas', async () => {
    simularApi(rotas({ [VOTO]: { status: 500 } }));
    abrir('/destaques');
    await ateARevisao();
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O voto não foi gravado. Tente de novo.');
    expect(fase()).toBe('revisao');
    expect(lado('Destaque operacional').querySelector('.enq-cravo')).toHaveTextContent('BETA');
    expect(screen.getByRole('button', { name: 'Confirmar o voto' })).toBeEnabled();
  });

  it('voto já dado em outro aparelho mostra o cartão do voto', async () => {
    const mapa = rotas({ [VOTO]: { status: 409, corpo: { erro: 'Você já votou.' } } });
    simularApi(mapa);
    abrir('/destaques');
    await ateARevisao();
    mapa[MINHA] = { status: 200, corpo: ENQUETE_VOTADA };
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    expect(await screen.findByRole('heading', { name: 'Você escolheu os destaques do 2º GB' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tela()).not.toHaveClass('vivo');
  });

  it('a votação que fechou no meio diz quando terminou', async () => {
    const mapa = rotas({ [VOTO]: { status: 409, corpo: { erro: 'A votação não está aberta.' } } });
    simularApi(mapa);
    abrir('/destaques');
    await ateARevisao();
    mapa[MINHA] = { status: 200, corpo: { ...ENQUETE_PENDENTE, enquete: { ...ENQUETE_PENDENTE.enquete, aberta: false, encerrada: true } } };
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    expect(await screen.findByText('A votação terminou em 17/03.')).toBeInTheDocument();
  });

  it('categoria sem candidatos segue sem ela', async () => {
    const fetchFalso = simularApi(rotas({}, ENQUETE_PENDENTE, [CANDIDATOS[0]!, { categoriaId: CAT_ADM, candidatos: [], foraDaLista: true }]));
    abrir('/destaques');
    await comecar();
    await escolher('Destaque operacional', /BETA/);
    await passar(1050);
    expect(fase()).toBe('m2');
    expect(screen.getByText('Ninguém para escolher nesta categoria.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Seguir' }));
    expect(fase()).toBe('revisao');
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    await screen.findByRole('heading', { name: 'Você ajudou a escolher os destaques do 2º GB' });
    expect(corpoEnviado(fetchFalso, VOTO)).toEqual({ votos: [{ categoriaId: CAT_OP, votadoId: 'a1' }] });
  });

  it('a voz anuncia a missão, a escolha e o voto registrado', async () => {
    simularApi(rotas());
    abrir('/destaques');
    await comecar();
    expect(voz()).toBe('Destaque operacional, escolha 1 de 2.');
    await escolher('Destaque operacional', /BETA/);
    expect(voz()).toBe('Escolhido: CB BETA, 1ª SB / 2º GB.');
    await passar(1050);
    expect(voz()).toBe('Destaque administrativo, escolha 2 de 2.');
    await escolher('Destaque administrativo', /GAMA/);
    await passar(1050);
    expect(voz()).toBe('Confira os dois nomes e confirme o voto.');
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    await waitFor(() => expect(voz()).toBe('Voto registrado.'));
  });

  it('com menos movimento passa de lado sem esperar, e o final aparece pronto', async () => {
    menosMovimento();
    simularApi(rotas());
    abrir('/destaques');
    await comecar();
    await escolher('Destaque operacional', /BETA/);
    await passar(1);
    expect(fase()).toBe('m2');
    await escolher('Destaque administrativo', /GAMA/);
    await passar(1);
    await user.click(screen.getByRole('button', { name: 'Confirmar o voto' }));
    await screen.findByRole('heading', { name: 'Você ajudou a escolher os destaques do 2º GB' });
    await passar(1);
    expect(tela()).not.toHaveClass('vivo');
    expect(tela().querySelector('.enq-final .tropa')).toHaveTextContent('Você é um dos 215 militares');
  });

  it('voltando depois do voto, o cartão do voto', async () => {
    const fetchFalso = simularApi(rotas({}, ENQUETE_VOTADA));
    abrir('/destaques');
    expect(await screen.findByRole('heading', { name: 'Você escolheu os destaques do 2º GB' })).toBeInTheDocument();
    expect(lado('Destaque operacional')).toHaveTextContent('CB BETA');
    expect(lado('Destaque administrativo')).toHaveTextContent('3º SGT GAMA');
    expect(screen.getByText('Voto registrado em 12/03/2027, às 12h14')).toBeInTheDocument();
    expect(tela().querySelector('.enq-final .tropa')).toHaveTextContent('Você é um dos 215 militares do 2º GB que já votaram');
    expect(chamadasA(fetchFalso, `GET ${LISTA}`)).toBe(0);
  });

  it('o primeiro a votar não é "um dos 1"', async () => {
    simularApi(rotas({}, { ...ENQUETE_VOTADA, participacao: { votaram: 1, total: 312 } }));
    abrir('/destaques');
    await screen.findByRole('heading', { name: 'Você escolheu os destaques do 2º GB' });
    expect(tela().querySelector('.enq-final .tropa')).toHaveTextContent('Você é o primeiro militar do 2º GB a votar');
  });

  it('o QBMG não vê ranking', async () => {
    const fetchFalso = simularApi(rotas({}, ENQUETE_VOTADA));
    abrir('/destaques');
    await screen.findByRole('heading', { name: 'Você escolheu os destaques do 2º GB' });
    expect(chamadasA(fetchFalso, `GET /api/enquetes/${ENQUETE_ID}/acompanhamento`)).toBe(0);
    expect(document.body).not.toHaveTextContent('Apuração');
  });

  it('encerrada ou sem enquete não mostra lista', async () => {
    simularApi(rotas({}, { ...ENQUETE_PENDENTE, enquete: { ...ENQUETE_PENDENTE.enquete, aberta: false, encerrada: true } }));
    abrir('/destaques');
    expect(await screen.findByText('A votação terminou em 17/03.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
    document.body.innerHTML = '';
    simularApi(rotas({}, null));
    abrir('/destaques');
    expect(await screen.findByText('Não há votação aberta para você.')).toBeInTheDocument();
  });

  it('o oficial que abre a votação vai para o acompanhamento', async () => {
    simularApi(rotas({}, ENQUETE_OFICIAL));
    const router = abrir('/destaques');
    await waitFor(() => expect(router.state.location.pathname).toBe('/destaques/acompanhamento'));
  });
});
