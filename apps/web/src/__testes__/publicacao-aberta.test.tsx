import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ListaDePublicacoes, PublicacaoAberta } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.102.5, Tarefa 5: a publicação aberta, com endereço próprio, e a janela de publicar. Nomes fictícios.
const SB = '55555555-5555-4555-8555-555555555555';
const ID = '11111111-1111-4111-8111-111111111111';
const URL_DA_PUBLICACAO = '/publicacoes/operacao-verao';
type Aberta = Extract<PublicacaoAberta, { retirada: false }>;
const publicacao = (extra: Partial<Aberta> = {}): Aberta => ({
  retirada: false, id: ID, endereco: 'operacao-verao', titulo: 'Operação Verão 2027', resumo: 'Reforço nas praias.', autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, nova: true,
  texto: 'Linha um.\nLinha dois.', unidadeId: SB, unidadeSigla: '1ª SB', atualizadaEm: null, anexo: null, podeAlterar: false, abertaPor: null, ...extra,
});
const lista = (extra: Partial<ListaDePublicacoes> = {}): ListaDePublicacoes => ({
  publicacoes: [{ id: ID, endereco: 'operacao-verao', titulo: 'Operação Verão 2027', resumo: 'Reforço nas praias.', autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, anexo: null, nova: true }],
  ondePublicar: [],
  ...extra,
});

type Rotas = Parameters<typeof simularApi>[0];
function montar(caminho: string, extra: Rotas = {}) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/publicacoes': { status: 200, corpo: lista() },
    'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao() },
    [`POST /api/publicacoes/${ID}/aberta`]: { status: 204 },
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir(caminho);
  return { rotas, fetchFalso, router };
}
const janela = (nome = 'Operação Verão 2027') => screen.findByRole('dialog', { name: nome });
const painel = () => screen.findByRole('region', { name: 'Publicações' });
const acessos = (fetchFalso: ReturnType<typeof simularApi>) => chamadasA(fetchFalso, 'POST /api/eu/acessos');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a publicação aberta (6.102.5)', () => {
  it('o endereço colado abre a publicação por cima da tela inicial', async () => {
    const { fetchFalso } = montar(URL_DA_PUBLICACAO);
    const d = await janela();
    expect(within(d).getByText('Publicação de 2º TEN MARQUES, em 1/12/2026, para 1ª SB e abaixo')).toBeInTheDocument();
    const texto = within(d).getByText(/Linha um\./);
    expect(texto.textContent).toBe('Linha um.\nLinha dois.');
    expect(texto.className).toContain('whitespace-pre-line');
    expect(within(d).queryByText(/Aberta por/)).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Editar' })).toBeNull();
    // a tela inicial está montada por baixo
    expect(document.querySelector('#titulo-dos-modulos')).not.toBeNull();
    await waitFor(() => expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/aberta`)).toBe(1));
    expect(document.title).toBe('Publicações · Sistema de Gestão - 2º GB');
  });

  it('abrir e fechar não desmonta a tela inicial', async () => {
    const { fetchFalso, router } = montar('/');
    const p = await painel();
    const mosaico = await screen.findByRole('navigation', { name: 'Módulos' });
    await userEvent.click(within(p).getByRole('link', { name: /Operação Verão 2027/ }));
    const d = await janela();
    expect(router.state.location.pathname).toBe(URL_DA_PUBLICACAO);
    expect(mosaico.isConnected).toBe(true);
    await userEvent.click(within(d).getByRole('button', { name: 'Voltar à tela inicial' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/');
    expect(mosaico.isConnected).toBe(true);
    expect(chamadasA(fetchFalso, 'GET /api/eu/acessos')).toBe(1);
    // o foco volta ao item da lista, e a lista busca de novo para perder o "Nova"
    await waitFor(() => expect(within(p).getByRole('link', { name: /Operação Verão 2027/ })).toHaveFocus());
    await waitFor(() => expect(chamadasA(fetchFalso, 'GET /api/publicacoes')).toBeGreaterThan(1));
  });

  it('Esc fecha e volta para o início', async () => {
    const { router } = montar(URL_DA_PUBLICACAO);
    await janela();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/');
  });

  it('abrir uma publicação não conta acesso a módulo', async () => {
    const { fetchFalso, router } = montar(URL_DA_PUBLICACAO);
    await janela();
    await router.navigate({ to: '/' });
    await screen.findByRole('navigation', { name: 'Módulos' });
    await new Promise((r) => setTimeout(r, 30));
    expect(acessos(fetchFalso)).toBe(0);
    expect(document.querySelector('[data-volta-do-modulo]')).toBeNull();
  });

  it('copiar o endereço copia o caminho completo', async () => {
    const escrever = vi.fn(async () => {});
    const { rotas } = montar(URL_DA_PUBLICACAO);
    const d = await janela();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escrever } });
    fireEvent.click(within(d).getByRole('button', { name: 'Copiar o endereço' }));
    expect(await within(d).findByText('Endereço copiado.')).toBeInTheDocument();
    expect(escrever).toHaveBeenCalledWith(`${window.location.origin}${URL_DA_PUBLICACAO}`);
    // a área de transferência recusou: o endereço aparece selecionado num campo
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => { throw new Error('negado'); }) } });
    fireEvent.click(within(d).getByRole('button', { name: 'Copiar o endereço' }));
    const campo = await within(d).findByRole('textbox', { name: 'Endereço da publicação' });
    expect(campo).toHaveValue(`${window.location.origin}${URL_DA_PUBLICACAO}`);
    await waitFor(() => expect((campo as HTMLInputElement).selectionEnd).toBe((campo as HTMLInputElement).value.length));
    expect(within(d).queryByText('Endereço copiado.')).toBeNull();
    void rotas;
  });

  it('o anexo: o link abre em aba nova; o arquivo se baixa; o apagado diz', async () => {
    const link = montar(URL_DA_PUBLICACAO, { 'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao({ anexo: { tipo: 'link', nome: 'Passo a passo', link: 'https://exemplo.test/passo' } }) } });
    let d = await janela();
    const abrirLink = within(d).getByRole('link', { name: 'Abrir' });
    expect(abrirLink).toHaveAttribute('href', 'https://exemplo.test/passo');
    expect(abrirLink).toHaveAttribute('target', '_blank');
    expect(abrirLink).toHaveAttribute('rel', 'noopener noreferrer');
    void link;
    cleanup();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const arq = montar(URL_DA_PUBLICACAO, { 'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao({ anexo: { tipo: 'arquivo', nome: 'Plano.pdf', mime: 'application/pdf', tamanho: 1258291 } }) }, [`GET /api/publicacoes/${ID}/anexo`]: { status: 200, corpo: {} } });
    d = await janela();
    expect(within(d).getByText('Plano.pdf')).toBeInTheDocument();
    expect(within(d).getByText('PDF, 1,2 MB')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(chamadasA(arq.fetchFalso, `GET /api/publicacoes/${ID}/anexo`)).toBe(1));
    cleanup();
    montar(URL_DA_PUBLICACAO, { 'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao({ anexo: { tipo: 'apagado', nome: 'Plano.pdf' } }) } });
    d = await janela();
    expect(within(d).getByText('Arquivo apagado')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: 'Abrir' })).toBeNull();
  });

  it('a capa fica abaixo do "Fechar", sem encostar nele', async () => {
    montar(URL_DA_PUBLICACAO, { 'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao({ temCapa: true }) } });
    const d = await janela();
    expect(d.querySelector('[data-capa-da-aberta]')?.className).toContain('mt-4');
  });

  it('a retirada mostra só a frase', async () => {
    const { fetchFalso } = montar(URL_DA_PUBLICACAO, { 'GET /api/publicacoes/operacao-verao': { status: 200, corpo: { retirada: true } } });
    const d = await janela('Esta publicação foi retirada.');
    expect(within(d).getByRole('button', { name: 'Voltar à tela inicial' })).toBeInTheDocument();
    expect(within(d).queryByText('Operação Verão 2027')).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Copiar o endereço' })).toBeNull();
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/aberta`)).toBe(0);
  });

  it('endereço que não existe diz que não foi encontrada', async () => {
    montar('/publicacoes/outra', { 'GET /api/publicacoes/outra': { status: 404, corpo: { erro: 'Publicação não encontrada.' } } });
    expect(await janela('Publicação não encontrada.')).toBeInTheDocument();
  });

  it('sem sessão o endereço volta depois de entrar', async () => {
    const { router } = montar(URL_DA_PUBLICACAO, { '/api/eu': { status: 401, corpo: { erro: 'Não autenticado' } } });
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect((router.state.location.search as { voltar?: string }).voltar).toBe(URL_DA_PUBLICACAO);
  });

  it('quem pode alterar vê quantos abriram, edita e retira', async () => {
    const { rotas, fetchFalso, router } = montar(URL_DA_PUBLICACAO, {
      'GET /api/publicacoes/operacao-verao': { status: 200, corpo: publicacao({ podeAlterar: true, abertaPor: 1, atualizadaEm: '2026-12-03T13:00:00.000Z', anexo: { tipo: 'link', nome: 'Portal', link: 'https://exemplo.test' } }) },
      [`PATCH /api/publicacoes/${ID}`]: { status: 204 },
      [`POST /api/publicacoes/${ID}/retirar`]: { status: 204 },
    });
    const d = await janela();
    expect(within(d).getByText('Aberta por 1 militar')).toBeInTheDocument();
    expect(within(d).getByText('atualizada em 3/12/2026')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Editar' }));
    const e = await janela('Editar publicação');
    expect(within(e).getByRole('combobox', { name: 'Unidade' })).toBeDisabled();
    expect(within(e).getByLabelText('Título')).toHaveValue('Operação Verão 2027');
    expect(within(e).getByRole('radio', { name: 'Link' })).toBeChecked();
    await userEvent.clear(within(e).getByLabelText('Título'));
    await userEvent.type(within(e).getByLabelText('Título'), 'Operação Inverno');
    await userEvent.click(within(e).getByRole('radio', { name: 'Nenhum' }));
    await userEvent.click(within(e).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar publicação' })).toBeNull());
    expect(corpoEnviado(fetchFalso, `PATCH /api/publicacoes/${ID}`)).toEqual({ titulo: 'Operação Inverno', resumo: 'Reforço nas praias.', texto: 'Linha um.\nLinha dois.', tirarAnexo: true });
    const outra = await janela();
    await userEvent.click(within(outra).getByRole('button', { name: 'Retirar' }));
    await responderConfirmacao('Cancelar');
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/retirar`)).toBe(0);
    rotas['GET /api/publicacoes'] = { status: 200, corpo: lista({ publicacoes: [] }) };
    await userEvent.click(within(await janela()).getByRole('button', { name: 'Retirar' }));
    await responderConfirmacao('Retirar');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/retirar`)).toBe(1);
  });
});

describe('a janela de publicar (6.102.5)', () => {
  const comPoder = lista({ publicacoes: [], ondePublicar: [{ id: SB, rotulo: '1ª SB' }] });
  async function abrirJanela(extra: Rotas = {}) {
    const x = montar('/', { 'GET /api/publicacoes': { status: 200, corpo: comPoder }, ...extra });
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Publicar' }));
    return { ...x, d: await janela('Publicar') };
  }
  const preencher = async (d: HTMLElement) => {
    await userEvent.type(within(d).getByLabelText('Título'), 'Operação Verão 2027');
    await userEvent.type(within(d).getByLabelText('Resumo'), 'Reforço nas praias.');
    await userEvent.type(within(d).getByLabelText('Texto'), 'Linha um.');
  };
  const enviar = (d: HTMLElement, nome = 'Publicar') => userEvent.click(within(d).getByRole('button', { name: nome }));

  it('publica com link e abre a publicação nova', async () => {
    const { fetchFalso, router, d } = await abrirJanela({ 'POST /api/publicacoes': { status: 201, corpo: { id: ID, endereco: 'operacao-verao' } } });
    await preencher(d);
    await userEvent.click(within(d).getByRole('radio', { name: 'Link' }));
    await userEvent.type(within(d).getByLabelText('Nome do link'), 'Portal');
    await userEvent.type(within(d).getByLabelText('Endereço do link'), 'https://exemplo.test');
    await enviar(d);
    await waitFor(() => expect(router.state.location.pathname).toBe(URL_DA_PUBLICACAO));
    expect(corpoEnviado(fetchFalso, 'POST /api/publicacoes')).toEqual({ unidadeId: SB, titulo: 'Operação Verão 2027', resumo: 'Reforço nas praias.', texto: 'Linha um.', anexoLink: { nome: 'Portal', link: 'https://exemplo.test' } });
    expect(await janela()).toBeInTheDocument();
  });

  it('os botões de arquivo têm a altura de toque, e não a pequena', async () => {
    const { d } = await abrirJanela();
    await userEvent.click(within(d).getByRole('radio', { name: 'Arquivo' }));
    const escolher = within(d).getAllByRole('button', { name: 'Escolher arquivo' });
    expect(escolher).toHaveLength(2);
    for (const b of escolher) expect(b).toHaveAttribute('data-size', 'default');
    await userEvent.upload(within(d).getByLabelText('Capa (opcional)'), new File([new Uint8Array(10)], 'capa.png', { type: 'image/png' }));
    expect(within(d).getByRole('button', { name: 'Trocar' })).toHaveAttribute('data-size', 'default');
  });

  it('o que falta é dito antes de enviar', async () => {
    const { fetchFalso, d } = await abrirJanela();
    await userEvent.click(within(d).getByRole('radio', { name: 'Arquivo' }));
    await enviar(d);
    for (const frase of ['Dê um título à publicação.', 'Escreva o resumo.', 'Escreva o texto.', 'Escolha o arquivo.']) expect(within(d).getByText(frase)).toBeInTheDocument();
    await userEvent.upload(within(d).getByLabelText('Arquivo do anexo'), new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' }));
    await enviar(d);
    expect(within(d).getByText('O arquivo passa de 4 MB.')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('radio', { name: 'Link' }));
    await userEvent.type(within(d).getByLabelText('Nome do link'), 'x');
    await userEvent.type(within(d).getByLabelText('Endereço do link'), 'javascript:alert(1)');
    await enviar(d);
    expect(within(d).getByText('Use um endereço com http:// ou https://.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'POST /api/publicacoes')).toBe(0);
  });

  it('se o arquivo não sobe, a janela diz e a publicação fica', async () => {
    const { rotas, fetchFalso, router, d } = await abrirJanela({
      'POST /api/publicacoes': { status: 201, corpo: { id: ID, endereco: 'operacao-verao' } },
      [`POST /api/publicacoes/${ID}/capa`]: { status: 204 },
      [`POST /api/publicacoes/${ID}/anexo`]: { status: 400, corpo: { erro: 'Este tipo de arquivo não é aceito.' } },
      [`PATCH /api/publicacoes/${ID}`]: { status: 204 },
    });
    await preencher(d);
    await userEvent.upload(within(d).getByLabelText('Capa (opcional)'), new File([new Uint8Array(10)], 'capa.png', { type: 'image/png' }));
    await userEvent.click(within(d).getByRole('radio', { name: 'Arquivo' }));
    await userEvent.upload(within(d).getByLabelText('Arquivo do anexo'), new File([new Uint8Array(10)], 'plano.pdf', { type: 'application/pdf' }));
    await enviar(d);
    const e = await janela('Editar publicação');
    expect(within(e).getByRole('alert')).toHaveTextContent('A publicação está no ar, mas o anexo não subiu: Este tipo de arquivo não é aceito.');
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/capa`)).toBe(1);
    expect(router.state.location.pathname).toBe('/');
    rotas[`POST /api/publicacoes/${ID}/anexo`] = { status: 204 };
    await enviar(e, 'Salvar');
    await waitFor(() => expect(router.state.location.pathname).toBe(URL_DA_PUBLICACAO));
    expect(chamadasA(fetchFalso, 'POST /api/publicacoes')).toBe(1);
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/capa`)).toBe(1);
    expect(chamadasA(fetchFalso, `POST /api/publicacoes/${ID}/anexo`)).toBe(2);
  });

  it('a recusa fica na janela', async () => {
    const { d } = await abrirJanela({ 'POST /api/publicacoes': { status: 403, corpo: { erro: 'Você não tem nível de acesso nesta unidade.' } } });
    await preencher(d);
    await enviar(d);
    expect(await within(d).findByRole('alert')).toHaveTextContent('Você não tem nível de acesso nesta unidade.');
    expect(within(d).getByLabelText('Título')).toHaveValue('Operação Verão 2027');
  });
});
