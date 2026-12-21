import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ListaDePublicacoes, MinhasMissoes, QuadroDeAvisos } from 'contratos';
import { describe, expect, it } from 'vitest';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.228 e 6.283: as três fichas do mural (antes, caixas de marcar) (avisos e publicações), a escolha na conta e o "chega a N militares" da janela de publicar. Nomes fictícios.
fixarHoje('2026-12-14');

const MISSOES: MinhasMissoes = { abertas: [], cumpridas: [], podeCadastrar: false, cadastrei: false };
const AVISOS: QuadroDeAvisos = {
  avisos: [{ id: 'a1', unidadeId: 'u-1sb', unidadeSigla: '1ª SB', titulo: 'Aviso da seção', texto: 'Texto.', fixado: false, valeAte: null, publicadoEm: '2026-12-10T12:00:00.000Z', autor: { patente: '2º TEN', nomeGuerra: 'MARQUES' }, podeAlterar: false }],
  podePublicar: true,
};
const PUBLICACOES: ListaDePublicacoes = {
  publicacoes: [{ id: 'p1', endereco: 'publicacao-1', titulo: 'Publicação 1', resumo: 'Resumo 1', autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, anexo: null, nova: false }],
  ondePublicar: [{ id: 'u-1sb', rotulo: '1ª SB' }],
};
const COMUM = { ...EU_EXEMPLO, papeis: [] };
const CAIXAS = ['Avisos das unidades acima', 'Avisos da minha unidade', 'Avisos das unidades abaixo'];

function montar(eu: object = EU_EXEMPLO, extra: Parameters<typeof simularApi>[0] = {}, caminho = '/') {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/avisos': { status: 200, corpo: AVISOS },
    'GET /api/missoes': { status: 200, corpo: MISSOES },
    'GET /api/missoes/automaticas': { status: 200, corpo: [] },
    'GET /api/publicacoes': { status: 200, corpo: PUBLICACOES },
    'GET /api/inicio/modulos': { status: 200, corpo: { evidencias: [], imagens: [] } },
    'PUT /api/eu/filtros-do-mural': { status: 204 },
    ...extra,
  });
  abrir(caminho);
  return f;
}
const pedidos = (f: ReturnType<typeof simularApi>, caminho: string) => f.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === caminho);
const painelDeAvisos = async () => (await screen.findByRole('heading', { name: 'Avisos' })).closest('section')!;
const painelDePublicacoes = async () => (await screen.findByRole('heading', { name: 'Publicações' })).closest('section')!;

describe('as caixas do painel de avisos', () => {
  it('quem tem nível de acesso vê as três caixas, com "acima" e "minha" marcadas e "abaixo" não; o pedido leva as marcadas', async () => {
    const f = montar();
    const painel = await painelDeAvisos();
    for (const texto of CAIXAS) expect(within(painel).getByRole('button', { name: texto })).toBeInTheDocument();
    expect(within(painel).getByRole('button', { name: 'Avisos das unidades acima' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(painel).getByRole('button', { name: 'Avisos da minha unidade' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(painel).getByRole('button', { name: 'Avisos das unidades abaixo' })).toHaveAttribute('aria-pressed', 'false');
    await screen.findByText('Aviso da seção');
    expect(pedidos(f, '/api/avisos').map((u) => u.searchParams.get('origem'))).toContain('acima,minha');
  });

  it('quem só tem nível de acesso em unidade extinta não vê a caixa "abaixo" (as outras duas ficam)', async () => {
    montar({ ...EU_EXEMPLO, nivelSoEmUnidadeExtinta: true });
    const painel = await painelDeAvisos();
    expect(await within(painel).findByRole('button', { name: 'Avisos da minha unidade' })).toBeInTheDocument();
    expect(within(painel).getByRole('button', { name: 'Avisos das unidades acima' })).toBeInTheDocument();
    expect(within(painel).queryByRole('button', { name: 'Avisos das unidades abaixo' })).toBeNull();
  });

  it('o militar comum não vê caixa nenhuma, nem a "abaixo", e recebe o padrão da conta (o pedido não leva a query)', async () => {
    const f = montar({ ...COMUM, filtrosDoMural: undefined }, { 'GET /api/avisos': { status: 200, corpo: { ...AVISOS, podePublicar: false } } });
    const painel = await painelDeAvisos();
    expect(painel.querySelector('[data-caixas-do-mural]')).toBeNull();
    expect(pedidos(f, '/api/avisos').every((u) => u.searchParams.get('origem') === 'acima,minha')).toBe(true);
  });

  it('desmarcar "Da minha unidade" relê o painel só com as outras e grava na conta', async () => {
    const f = montar();
    const painel = await painelDeAvisos();
    await userEvent.click(await within(painel).findByRole('button', { name: 'Avisos da minha unidade' }));
    await waitFor(() => expect(pedidos(f, '/api/avisos').map((u) => u.searchParams.get('origem'))).toContain('acima'));
    expect(within(painel).getByRole('button', { name: 'Avisos da minha unidade' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['acima'] }));
  });

  it('ligar "Das unidades abaixo" soma, e a escolha guardada na conta volta marcada', async () => {
    const f = montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: ['minha', 'abaixo'], publicacoes: ['acima', 'minha'] } });
    const painel = await painelDeAvisos();
    expect(await within(painel).findByRole('button', { name: 'Avisos das unidades abaixo' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(painel).getByRole('button', { name: 'Avisos das unidades acima' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(pedidos(f, '/api/avisos').map((u) => u.searchParams.get('origem'))).toContain('minha,abaixo'));
    await userEvent.click(within(painel).getByRole('button', { name: 'Avisos das unidades acima' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['minha', 'abaixo', 'acima'] }));
  });

  it('se a gravação falha, a caixa volta ao que estava', async () => {
    montar(EU_EXEMPLO, { 'PUT /api/eu/filtros-do-mural': { status: 500, corpo: { erro: 'Falha.' } } });
    const painel = await painelDeAvisos();
    const minha = await within(painel).findByRole('button', { name: 'Avisos da minha unidade' });
    await userEvent.click(minha);
    await waitFor(() => expect(within(painel).getByRole('button', { name: 'Avisos da minha unidade' })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('com tudo desmarcado o painel continua na tela, para marcar de novo', async () => {
    montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: [], publicacoes: ['acima', 'minha'] } }, { 'GET /api/avisos': { status: 200, corpo: { avisos: [], podePublicar: false } } });
    const painel = await painelDeAvisos();
    expect(within(painel).getByText('Ligue uma das fichas para ver os avisos.')).toBeInTheDocument();
    expect(within(painel).getByRole('button', { name: 'Avisos da minha unidade' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('as caixas do painel de publicações e de "Todas as publicações"', () => {
  it('o painel tem as mesmas três caixas, cada painel com a sua escolha', async () => {
    const f = montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: ['acima', 'minha'], publicacoes: ['minha'] } });
    const painel = await painelDePublicacoes();
    expect(await within(painel).findByRole('button', { name: 'Publicações da minha unidade' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(painel).getByRole('button', { name: 'Publicações das unidades acima' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(pedidos(f, '/api/publicacoes').map((u) => u.searchParams.get('origem'))).toContain('minha'));
    await userEvent.click(within(painel).getByRole('button', { name: 'Publicações das unidades abaixo' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ publicacoes: ['minha', 'abaixo'] }));
  });

  it('o militar comum não vê caixa nenhuma no painel de publicações', async () => {
    montar(COMUM, { 'GET /api/publicacoes': { status: 200, corpo: { ...PUBLICACOES, ondePublicar: [] } } });
    const painel = await painelDePublicacoes();
    expect(painel.querySelector('[data-caixas-do-mural]')).toBeNull();
  });

  it('"Todas as publicações" usa as mesmas caixas e a mesma escolha', async () => {
    const f = montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: ['acima', 'minha'], publicacoes: ['abaixo'] } }, {}, '/publicacoes');
    expect(await screen.findByRole('button', { name: 'Publicações das unidades abaixo' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Publicações das unidades acima' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(pedidos(f, '/api/publicacoes').map((u) => u.searchParams.get('origem'))).toContain('abaixo'));
  });
});

describe('o "chega a N militares" da janela de publicar', () => {
  const abrirJanelaDeAviso = async (alcance: unknown) => {
    const f = montar(EU_EXEMPLO, { 'GET /api/unidades/u-1sb/alcance-do-mural': { status: 200, corpo: alcance } });
    await userEvent.click(await screen.findByRole('button', { name: 'Novo aviso' }));
    return { f, janela: await screen.findByRole('dialog') };
  };

  it('no plural, com a sigla da unidade', async () => {
    const { janela } = await abrirJanelaDeAviso({ militares: 12 });
    expect(await within(janela).findByText('Chega a 12 militares lotados na 1ª SB e nas unidades de baixo.')).toBeInTheDocument();
  });

  it('no singular', async () => {
    const { janela } = await abrirJanelaDeAviso({ militares: 1 });
    expect(await within(janela).findByText('Chega a 1 militar lotado na 1ª SB e nas unidades de baixo.')).toBeInTheDocument();
  });

  it('com zero, avisa que só quem tem nível de acesso vai ver, e a janela continua publicável', async () => {
    const { janela } = await abrirJanelaDeAviso({ militares: 0 });
    expect(await within(janela).findByText('Ninguém está lotado nessa unidade nem abaixo dela: só quem tem nível de acesso vai ver.')).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: /^Publicar/ })).toBeEnabled();
  });

  it('a janela de publicar uma publicação mostra a mesma frase', async () => {
    montar(EU_EXEMPLO, { 'GET /api/unidades/u-1sb/alcance-do-mural': { status: 200, corpo: { militares: 3 } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
    const janela = await screen.findByRole('dialog');
    expect(await within(janela).findByText('Chega a 3 militares lotados na 1ª SB e nas unidades de baixo.')).toBeInTheDocument();
  });
});

describe('as fichas Acima, Minha e Abaixo (6.283)', () => {
  const fichasDe = (painel: HTMLElement) => within(painel.querySelector<HTMLElement>('[data-caixas-do-mural]')!);

  it('são três fichas numa linha só, com os rótulos curtos, na ordem Acima, Minha, Abaixo, e a linha não quebra', async () => {
    montar();
    const painel = await painelDeAvisos();
    const grupo = painel.querySelector<HTMLElement>('[data-caixas-do-mural]')!;
    expect(fichasDe(painel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Acima', 'Minha', 'Abaixo']);
    expect(grupo).toHaveClass('flex-nowrap');
    expect(grupo).not.toHaveClass('flex-wrap');
  });

  it('a ficha ligada diz aria-pressed true e a desligada false, e a ligada é cheia e a desligada só o contorno', async () => {
    montar();
    const painel = await painelDeAvisos();
    const [acima, , abaixo] = fichasDe(painel).getAllByRole('button');
    expect([acima!.getAttribute('aria-pressed'), abaixo!.getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    expect(acima).toHaveClass('bg-vinho');
    expect(abaixo).not.toHaveClass('bg-vinho');
    expect(abaixo).toHaveClass('border');
  });

  it('um toque liga ou desliga e soma: com "minha" ligada, tocar em Acima grava as duas, e tocar em Minha tira só ela', async () => {
    const f = montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: ['minha'], publicacoes: ['acima', 'minha'] } });
    const painel = await painelDeAvisos();
    await userEvent.click(await within(painel).findByRole('button', { name: 'Avisos das unidades acima' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['minha', 'acima'] }));
    await userEvent.click(within(painel).getByRole('button', { name: 'Avisos da minha unidade' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['acima'] }));
  });

  it('Tab passa pelas três, e Espaço e Enter alternam', async () => {
    const f = montar();
    const painel = await painelDeAvisos();
    const minha = await within(painel).findByRole('button', { name: 'Avisos da minha unidade' });
    minha.focus();
    await userEvent.tab();
    expect(within(painel).getByRole('button', { name: 'Avisos das unidades abaixo' })).toHaveFocus();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['acima', 'minha', 'abaixo'] }));
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/eu/filtros-do-mural')).toEqual({ avisos: ['acima', 'minha'] }));
  });

  it('o nome acessível e a dica dizem a origem do quadro: Avisos nos avisos e Publicações nas publicações', async () => {
    montar();
    const avisos = await painelDeAvisos();
    expect(await within(avisos).findByRole('button', { name: 'Avisos das unidades acima' })).toHaveAttribute('title', 'Avisos das unidades acima');
    const publicacoes = await painelDePublicacoes();
    expect(within(publicacoes).getByRole('button', { name: 'Publicações da minha unidade' })).toHaveAttribute('title', 'Publicações da minha unidade');
  });

  it('sem a caixa "abaixo" (nível só em unidade extinta) só há as fichas Acima e Minha', async () => {
    montar({ ...EU_EXEMPLO, nivelSoEmUnidadeExtinta: true });
    const painel = await painelDeAvisos();
    await within(painel).findByRole('button', { name: 'Avisos da minha unidade' });
    expect(fichasDe(painel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Acima', 'Minha']);
  });

  it('com todas desligadas, o quadro diz para ligar uma ficha, e não "Nenhum aviso."; com alguma ligada e nada a mostrar, segue "Nenhum aviso."', async () => {
    montar({ ...EU_EXEMPLO, filtrosDoMural: { avisos: [], publicacoes: [] } }, { 'GET /api/avisos': { status: 200, corpo: { avisos: [], podePublicar: false } }, 'GET /api/publicacoes': { status: 200, corpo: { publicacoes: [], ondePublicar: [] } } });
    const avisos = await painelDeAvisos();
    expect(await within(avisos).findByText('Ligue uma das fichas para ver os avisos.')).toBeInTheDocument();
    expect(within(avisos).queryByText('Nenhum aviso.')).toBeNull();
    const publicacoes = await painelDePublicacoes();
    expect(await within(publicacoes).findByText('Ligue uma das fichas para ver as publicações.')).toBeInTheDocument();
    expect(within(publicacoes).queryByText('Nenhuma publicação.')).toBeNull();
  });

  it('com uma ficha ligada e nenhum aviso, continua "Nenhum aviso."', async () => {
    montar(EU_EXEMPLO, { 'GET /api/avisos': { status: 200, corpo: { avisos: [], podePublicar: false } } });
    const avisos = await painelDeAvisos();
    expect(await within(avisos).findByText('Nenhum aviso.')).toBeInTheDocument();
    expect(within(avisos).queryByText(/Ligue uma das fichas/)).toBeNull();
  });
});
