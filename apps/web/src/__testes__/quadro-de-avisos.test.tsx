import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Aviso, QuadroDeAvisos } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hoje } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.56 e 6.102.1: o quadro de avisos na tela inicial (o painel em lista ao lado da foto, a janela de publicar e editar). Nomes e datas fictícios.
const ROTA = 'GET /api/avisos';
const aviso = (n: number, extra: Partial<Aviso> = {}): Aviso => ({
  id: `av-${n}`, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', titulo: `Aviso ${n}`, texto: `Texto do aviso ${n}.`, fixado: false, valeAte: null, publicadoEm: '2026-11-24T15:00:00.000Z',
  autor: { patente: 'CAP', nomeGuerra: 'FOTO' }, podeAlterar: false, ...extra,
});
const quadro = (avisos: Aviso[], podePublicar = false): QuadroDeAvisos => ({ avisos, podePublicar });
const abrirComAvisos = async (q: QuadroDeAvisos, extra: Record<string, unknown> = {}) => {
  const fetchFalso = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: q }, ...extra } as Parameters<typeof simularApi>[0]);
  abrir('/');
  await screen.findByRole('heading', { level: 1 });
  return { fetchFalso };
};
/** Uma data que ainda não passou, seja qual for o dia em que o teste roda (a janela recusa a que já passou). */
const FUTURA = `${Number(hoje().slice(0, 4)) + 1}-06-30`;
const painel = () => screen.findByRole('region', { name: 'Avisos' });

describe('o painel de avisos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('o texto longo, com linhas em branco, vem inteiro, guarda as quebras, e a lista rola por dentro do painel', async () => {
    const longo = `${'Linha comprida. '.repeat(20)}\n\nSegundo parágrafo.\n\nTerceiro parágrafo.`;
    await abrirComAvisos(quadro([aviso(1, { texto: longo, titulo: 'T'.repeat(80) })]));
    const p = await painel();
    const texto = within(p).getByText(/Segundo parágrafo/);
    expect(texto.className).toMatch(/whitespace-pre-line/);
    expect(texto.className).toMatch(/break-words/);
    expect(within(p).getByRole('list').className).toMatch(/min-h-0 .*overflow-y-auto/);
    // ao lado da foto o painel ocupa a altura dela, sem esticar a linha
    expect(p.className).toMatch(/lg:absolute lg:inset-0/);
  });

  it('sem aviso e sem poder publicar, o painel não aparece', async () => {
    // quem não tem nível de acesso (6.228: quem tem fica com as caixas no painel, mesmo vazio)
    await abrirComAvisos(quadro([], false), { '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } } });
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('region', { name: 'Avisos' })).toBeNull();
  });

  it('sem aviso, quem pode publicar vê o painel com "Nenhum aviso." e "Novo aviso"', async () => {
    await abrirComAvisos(quadro([], true));
    const p = await painel();
    expect(within(p).getByText('Nenhum aviso.')).toBeInTheDocument();
    expect(within(p).getByRole('button', { name: 'Novo aviso' })).toBeInTheDocument();
  });

  it('quem não pode publicar não vê "Novo aviso"', async () => {
    await abrirComAvisos(quadro([aviso(1)], false));
    const p = await painel();
    expect(within(p).queryByRole('button', { name: 'Novo aviso' })).toBeNull();
  });

  it('Editar e Retirar só aparecem no aviso que a conta pode alterar', async () => {
    await abrirComAvisos(quadro([aviso(1, { podeAlterar: true }), aviso(2)], true));
    const [primeiro, segundo] = within(await painel()).getAllByRole('listitem');
    expect(within(primeiro!).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(within(primeiro!).getByRole('button', { name: 'Retirar' })).toBeInTheDocument();
    expect(within(segundo!).queryByRole('button')).toBeNull();
  });

  it('resposta que não tem a forma esperada (corpo vazio): nenhum painel e a tela inicial não quebra', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: {} } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('navigation', { name: 'Módulos' });
    expect(screen.queryByRole('region', { name: 'Avisos' })).toBeNull();
  });

  it('API sem resposta (404 ou erro): nenhum painel e a tela inicial segue igual', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 500, corpo: { erro: 'falhou' } } });
    abrir('/');
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('region', { name: 'Avisos' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a janela de publicar, editar e retirar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('publica com os campos e textos fixos, fecha e busca os avisos de novo', async () => {
    const { fetchFalso } = await abrirComAvisos(quadro([aviso(1)], true), { 'POST /api/avisos': { status: 201, corpo: aviso(9) } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    expect(within(janela).getByRole('combobox', { name: 'Unidade' })).toHaveTextContent('1ª SB');
    await userEvent.type(within(janela).getByLabelText('Título'), 'Reunião às 9h');
    await userEvent.type(within(janela).getByLabelText('Texto'), 'Na sala de reuniões.');
    await userEvent.click(within(janela).getByRole('checkbox', { name: 'Fixar no topo' }));
    await userEvent.type(within(janela).getByLabelText('Vale até (opcional)'), FUTURA);
    const antes = chamadasA(fetchFalso, ROTA);
    await userEvent.click(within(janela).getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'POST /api/avisos')).toEqual({ unidadeId: 'u-1sb', titulo: 'Reunião às 9h', texto: 'Na sala de reuniões.', fixado: true, valeAte: FUTURA });
    await waitFor(() => expect(chamadasA(fetchFalso, ROTA)).toBeGreaterThan(antes));
  });

  it('sem data, "valeAte" não vai preenchido; "Cancelar" fecha sem enviar', async () => {
    const { fetchFalso } = await abrirComAvisos(quadro([], true), { 'POST /api/avisos': { status: 201, corpo: aviso(9) } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(fetchFalso, 'POST /api/avisos')).toBe(0);
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const outra = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    await userEvent.type(within(outra).getByLabelText('Título'), 'Sem data');
    await userEvent.type(within(outra).getByLabelText('Texto'), 'Corpo.');
    await userEvent.click(within(outra).getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'POST /api/avisos')).toBe(1));
    expect(corpoEnviado(fetchFalso, 'POST /api/avisos')).toMatchObject({ fixado: false, valeAte: null });
  });

  it('o erro da API aparece na janela, que fica aberta', async () => {
    await abrirComAvisos(quadro([], true), { 'POST /api/avisos': { status: 403, corpo: { erro: 'Você não tem nível de acesso nesta unidade.' } } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    await userEvent.type(within(janela).getByLabelText('Título'), 'X');
    await userEvent.type(within(janela).getByLabelText('Texto'), 'Y');
    await userEvent.click(within(janela).getByRole('button', { name: 'Publicar' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Você não tem nível de acesso nesta unidade.');
    expect(screen.getByRole('dialog', { name: 'Publicar aviso' })).toBeInTheDocument();
  });

  it('o erro de um campo (a data que já passou) aparece junto do campo', async () => {
    await abrirComAvisos(quadro([], true), { 'POST /api/avisos': { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { valeAte: 'A data já passou.' } } } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    await userEvent.type(within(janela).getByLabelText('Título'), 'X');
    await userEvent.type(within(janela).getByLabelText('Texto'), 'Y');
    // uma data que ainda não passou: a janela a deixa seguir, e quem recusa é a API (o erro do campo vem de lá)
    await userEvent.type(within(janela).getByLabelText('Vale até (opcional)'), FUTURA);
    await userEvent.click(within(janela).getByRole('button', { name: 'Publicar' }));
    expect(await within(janela).findByText('A data já passou.')).toBeInTheDocument();
    expect(within(janela).getByLabelText('Vale até (opcional)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('o título e o texto têm o limite dito antes de enviar (80 e 400)', async () => {
    const { fetchFalso } = await abrirComAvisos(quadro([], true), { 'POST /api/avisos': { status: 201, corpo: aviso(9) } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
    const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
    await userEvent.type(within(janela).getByLabelText('Título'), 'T'.repeat(81));
    await userEvent.type(within(janela).getByLabelText('Texto'), 'x');
    await userEvent.click(within(janela).getByRole('button', { name: 'Publicar' }));
    expect(await within(janela).findByText('O título tem até 80 caracteres.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'POST /api/avisos')).toBe(0);
  });

  it('Editar abre "Editar aviso" com os valores, a unidade parada, e salva pelo PATCH', async () => {
    const { fetchFalso } = await abrirComAvisos(quadro([aviso(1, { podeAlterar: true, fixado: true, valeAte: FUTURA })]), { 'PATCH /api/avisos/av-1': { status: 200, corpo: aviso(1) } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Editar' }));
    const janela = await screen.findByRole('dialog', { name: 'Editar aviso' });
    expect(within(janela).getByLabelText('Título')).toHaveValue('Aviso 1');
    expect(within(janela).getByLabelText('Texto')).toHaveValue('Texto do aviso 1.');
    expect(within(janela).getByRole('checkbox', { name: 'Fixar no topo' })).toBeChecked();
    expect(within(janela).getByLabelText('Vale até (opcional)')).toHaveValue(FUTURA);
    // a unidade não muda na edição
    expect(within(janela).getByRole('combobox', { name: 'Unidade' })).toBeDisabled();
    await userEvent.clear(within(janela).getByLabelText('Título'));
    await userEvent.type(within(janela).getByLabelText('Título'), 'Título novo');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'PATCH /api/avisos/av-1')).toEqual({ titulo: 'Título novo', texto: 'Texto do aviso 1.', fixado: true, valeAte: FUTURA });
  });

  it('Retirar pede a confirmação na própria janela; confirmar retira, cancelar não', async () => {
    const { fetchFalso } = await abrirComAvisos(quadro([aviso(1, { podeAlterar: true })]), { 'POST /api/avisos/av-1/retirar': { status: 204 } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Retirar' }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByText('Retirar este aviso? Ele sai da tela inicial de todos.')).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(fetchFalso, 'POST /api/avisos/av-1/retirar')).toBe(0);
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Retirar' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'POST /api/avisos/av-1/retirar')).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('acabamento do painel de avisos (6.65, pool 51)', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A lista da API que muda quando a tela grava: `depois` é a lista que o GET passa a devolver depois do primeiro POST ou PATCH. */
  const comListaQueMuda = async (antes: Aviso[], depois: Aviso[], rotas: Record<string, unknown>) => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: quadro(antes, true) }, ...rotas } as Parameters<typeof simularApi>[0]);
    const padrao = f.getMockImplementation()!;
    let gravou = false;
    f.mockImplementation(async (entrada, init) => {
      const metodo = (init?.method ?? 'GET').toUpperCase();
      if (metodo !== 'GET') gravou = true;
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (metodo === 'GET' && new URL(url, 'http://localhost').pathname === '/api/avisos' && gravou) {
        return new Response(JSON.stringify(quadro(depois, true)), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(entrada, init);
    });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    return f;
  };

  it('(e) quem publica passa a ver o próprio aviso: a lista rola até ele', async () => {
    const rolou: string[] = [];
    const antes = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      rolou.push(this.getAttribute('data-aviso') ?? '');
    };
    try {
      await comListaQueMuda([aviso(1), aviso(2)], [aviso(1), aviso(2), aviso(9, { titulo: 'Meu aviso novo' })], { 'POST /api/avisos': { status: 201, corpo: aviso(9, { titulo: 'Meu aviso novo' }) } });
      await userEvent.click(within(await painel()).getByRole('button', { name: 'Novo aviso' }));
      const janela = await screen.findByRole('dialog', { name: 'Publicar aviso' });
      await userEvent.type(within(janela).getByLabelText('Título'), 'Meu aviso novo');
      await userEvent.type(within(janela).getByLabelText('Texto'), 'Corpo.');
      await userEvent.click(within(janela).getByRole('button', { name: 'Publicar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(async () => expect(await painel()).toHaveTextContent('Meu aviso novo'));
      await waitFor(() => expect(rolou).toContain('av-9'));
    } finally {
      Element.prototype.scrollIntoView = antes;
    }
  });

  it('(e) retirar tira o aviso da lista, a contagem acompanha, e o foco vai para o painel (f)', async () => {
    await comListaQueMuda([aviso(1), aviso(2), aviso(3, { podeAlterar: true })], [aviso(1), aviso(2)], { 'POST /api/avisos/av-3/retirar': { status: 204 } });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Retirar' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(within(await painel()).getAllByRole('listitem')).toHaveLength(2));
    expect((await painel()).querySelector('[data-quantos-avisos]')).toHaveTextContent('2');
    await waitFor(async () => expect(await painel()).toHaveFocus());
  });

  it('(k) as alturas de linha e a borda de cima vêm dos tokens do sistema, sem medida à mão', async () => {
    await abrirComAvisos(quadro([aviso(1, { podeAlterar: true })], true));
    const p = await painel();
    const classes = [p, ...p.querySelectorAll('*')].map((e) => e.getAttribute('class') ?? '').join(' ');
    expect(classes).not.toMatch(/leading-\[/);
    expect(classes).not.toMatch(/border-t-\[/);
  });
});
