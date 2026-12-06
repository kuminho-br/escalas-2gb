import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EnqueteNaLista } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, chamadasA, corpoEnviado, escolherNaArvore, EU_EXEMPLO, simularApi } from './apoio';

// 6.122, Tarefa 9: o cadastro da enquete, só do administrador. Dados fictícios.
const ID_DO_GB = '44444444-4444-4444-8444-444444444444';
const GB = { id: ID_DO_GB, sigla: '2º GB', caminho: ['CBMPE', '2º GB'], nivel: 1, tipo: 'grupamento', maeId: 'raiz' };
const ADMIN = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }],
  unidades: [{ id: 'raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao', maeId: null }, GB],
};
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: ID_DO_GB, unidadeSigla: '2º GB' }], unidades: [GB] };
const ABERTA: EnqueteNaLista = { id: 'e1', titulo: 'Destaques do 2º GB', unidadeSigla: '2º GB', abreEm: '2099-03-10T11:00:00.000Z', fechaEm: '2099-03-17T21:00:00.000Z', deTeste: true, oficiaisVotam: false, votaram: 3, total: 40 };
const TERMINADA: EnqueteNaLista = { ...ABERTA, id: 'e0', titulo: 'Anterior', abreEm: '2020-01-01T11:00:00.000Z', fechaEm: '2020-01-08T21:00:00.000Z', deTeste: false };

const api = (eu: typeof EU_EXEMPLO, lista: EnqueteNaLista[] = [], extra: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/enquetes': { status: 200, corpo: lista },
    'GET /api/consulta/unidades': { status: 200, corpo: [] },
    'POST /api/enquetes': { status: 201, corpo: { id: 'e2' } },
    'PATCH /api/enquetes/e1/prazo': { status: 200, corpo: ABERTA },
    'DELETE /api/enquetes/e1': { status: 204 },
    ...extra,
  });
const campo = (rotulo: string | RegExp) => screen.getByLabelText(rotulo);
const mudar = (rotulo: string | RegExp, valor: string) => fireEvent.change(campo(rotulo), { target: { value: valor } });
async function formulario() {
  const f = await screen.findByRole('form', { name: 'Nova enquete' });
  await escolherNaArvore(within(f).getByLabelText('Unidade'), /2º GB/);
  mudar('Abertura', '2027-03-10T08:00');
  mudar('Encerramento', '2027-03-17T18:00');
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe('excluir a enquete (6.123)', () => {
  const item = async (indice = 0) => within(within(await screen.findByRole('list', { name: 'Enquetes cadastradas' })).getAllByRole('listitem')[indice]!);

  it('toda linha tem "Excluir", ao lado de "Mudar prazo": também a da enquete terminada', async () => {
    api(ADMIN, [ABERTA, TERMINADA]);
    abrir('/destaques/enquetes');
    expect((await item(0)).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect((await item(1)).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect((await item(1)).queryByRole('button', { name: 'Mudar prazo' })).toBeNull();
  });

  it('"Excluir" pede a confirmação na própria linha, com o número de votos e "Não dá para desfazer."; "Cancelar" fecha sem chamar a API', async () => {
    const fetchFalso = api(ADMIN, [ABERTA]);
    abrir('/destaques/enquetes');
    const linha = await item();
    await userEvent.click(linha.getByRole('button', { name: 'Excluir' }));
    expect(linha.getByText('Excluir a enquete "Destaques do 2º GB"?')).toBeInTheDocument();
    expect(linha.getByText(/Os votos de 3 militares serão apagados\./)).toBeInTheDocument();
    expect(linha.getByText(/Não dá para desfazer\./)).toBeInTheDocument();
    // a confirmação toma o lugar dos botões da linha
    expect(linha.queryByRole('button', { name: 'Mudar prazo' })).toBeNull();
    await userEvent.click(linha.getByRole('button', { name: 'Cancelar' }));
    expect(linha.queryByText(/Não dá para desfazer/)).toBeNull();
    expect(linha.getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'DELETE /api/enquetes/e1')).toBe(0);
  });

  it('confirmar chama DELETE /api/enquetes/:id e a lista é lida de novo (a enquete some)', async () => {
    const fetchFalso = api(ADMIN, [ABERTA]);
    const padrao = fetchFalso.getMockImplementation()!;
    let excluiu = false;
    fetchFalso.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if ((init?.method ?? 'GET') === 'DELETE') excluiu = true;
      if (excluiu && (init?.method ?? 'GET') === 'GET' && new URL(url, 'http://localhost').pathname === '/api/enquetes') return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    abrir('/destaques/enquetes');
    const linha = await item();
    await userEvent.click(linha.getByRole('button', { name: 'Excluir' }));
    await userEvent.click(linha.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'DELETE /api/enquetes/e1')).toBe(1));
    expect(await screen.findByText('Nenhuma enquete cadastrada.')).toBeInTheDocument();
  });

  it('o voto único diz "militar" no singular, e sem voto a frase é "Ninguém votou ainda."', async () => {
    api(ADMIN, [{ ...ABERTA, votaram: 1 }, { ...TERMINADA, votaram: 0 }]);
    abrir('/destaques/enquetes');
    await userEvent.click((await item(0)).getByRole('button', { name: 'Excluir' }));
    expect((await item(0)).getByText(/Os votos de 1 militar serão apagados\./)).toBeInTheDocument();
    await userEvent.click((await item(1)).getByRole('button', { name: 'Excluir' }));
    expect((await item(1)).getByText(/Ninguém votou ainda\./)).toBeInTheDocument();
    expect((await item(1)).getByText(/Não dá para desfazer\./)).toBeInTheDocument();
  });

  it('o erro do servidor aparece na confirmação, que continua aberta', async () => {
    api(ADMIN, [ABERTA], { 'DELETE /api/enquetes/e1': { status: 403, corpo: { erro: 'Só o administrador cadastra enquetes.' } } });
    abrir('/destaques/enquetes');
    const linha = await item();
    await userEvent.click(linha.getByRole('button', { name: 'Excluir' }));
    await userEvent.click(linha.getByRole('button', { name: 'Excluir' }));
    expect(await linha.findByRole('alert')).toHaveTextContent('Só o administrador cadastra enquetes.');
    expect(linha.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});

describe('o cadastro da enquete', () => {
  it('só o administrador vê o item e a tela', async () => {
    api(GESTOR);
    abrir('/configuracoes');
    await screen.findAllByRole('tab');
    expect(screen.queryByRole('tab', { name: 'Enquetes' })).toBeNull();
    cleanup();
    const fetchFalso = api(GESTOR);
    const barrado = abrir('/destaques/enquetes');
    await waitFor(() => expect(barrado.state.location.pathname).toBe('/'));
    expect(chamadasA(fetchFalso, 'GET /api/enquetes')).toBe(0);
    cleanup();
    api(ADMIN);
    const router = abrir('/configuracoes');
    await userEvent.click(await screen.findByRole('tab', { name: 'Enquetes' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/destaques/enquetes'));
    expect(await screen.findByRole('form', { name: 'Nova enquete' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Configurações');
    expect(screen.getByRole('tab', { name: 'Enquetes' })).toHaveAttribute('aria-selected', 'true');
    // a tela é clara, com o cabeçalho do sistema
    expect(document.documentElement.dataset.tema).toBeUndefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Minhas preferências' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/configuracoes'));
  });

  it('a lista diz a unidade, o prazo, quantos votaram e se é de teste', async () => {
    api(ADMIN, [ABERTA, TERMINADA]);
    abrir('/destaques/enquetes');
    const itens = within(await screen.findByRole('list', { name: 'Enquetes cadastradas' })).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('Destaques do 2º GB');
    expect(itens[0]).toHaveTextContent('2º GB');
    expect(itens[0]).toHaveTextContent('De 10/03/2099, às 08h00, a 17/03/2099, às 18h00');
    expect(itens[0]).toHaveTextContent('3 de 40 votaram');
    expect(itens[0]).toHaveTextContent('De teste');
    expect(within(itens[0]!).getByRole('button', { name: 'Mudar prazo' })).toBeInTheDocument();
    expect(itens[1]).not.toHaveTextContent('De teste');
    expect(within(itens[1]!).queryByRole('button', { name: 'Mudar prazo' })).toBeNull();
  });

  it('cria a enquete com as duas categorias padrão', async () => {
    const fetchFalso = api(ADMIN);
    abrir('/destaques/enquetes');
    const f = await formulario();
    expect(campo('Título')).toHaveValue('Destaques do 2º GB');
    expect(campo('Nome da primeira categoria')).toHaveValue('Destaque operacional');
    expect(campo('Nome da segunda categoria')).toHaveValue('Destaque administrativo');
    expect(f).toHaveTextContent('Candidatos do Pronto, com a imagem operacional.');
    expect(f).toHaveTextContent('Candidatos do ADM, com a imagem administrativa.');
    await userEvent.click(within(f).getByRole('button', { name: 'Criar a enquete' }));
    expect(await screen.findByText('Enquete criada.')).toBeInTheDocument();
    expect(corpoEnviado(fetchFalso, 'POST /api/enquetes')).toEqual({
      titulo: 'Destaques do 2º GB',
      unidadeId: ID_DO_GB,
      abreEm: '2027-03-10T08:00:00-03:00',
      fechaEm: '2027-03-17T18:00:00-03:00',
      oficiaisVotam: false,
      categorias: [
        { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
        { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
      ],
    });
  });

  it('o formulário não oferece mais "Enquete de teste"; tem "Os oficiais (QOC e QOA) também votam", desmarcada, e o envio leva a escolha (6.123)', async () => {
    const fetchFalso = api(ADMIN);
    abrir('/destaques/enquetes');
    const f = await formulario();
    expect(within(f).queryByRole('checkbox', { name: /Enquete de teste/ })).toBeNull();
    const caixa = within(f).getByRole('checkbox', { name: 'Os oficiais (QOC e QOA) também votam' });
    expect(caixa).not.toBeChecked();
    await userEvent.click(caixa);
    await userEvent.click(within(f).getByRole('button', { name: 'Criar a enquete' }));
    await screen.findByText('Enquete criada.');
    expect(corpoEnviado(fetchFalso, 'POST /api/enquetes')).toMatchObject({ oficiaisVotam: true });
    expect(corpoEnviado(fetchFalso, 'POST /api/enquetes')).not.toHaveProperty('deTeste');
  });

  it('mostra o erro do encerramento antes da abertura no campo', async () => {
    const fetchFalso = api(ADMIN);
    abrir('/destaques/enquetes');
    const f = await formulario();
    mudar('Encerramento', '2027-03-09T18:00');
    await userEvent.click(within(f).getByRole('button', { name: 'Criar a enquete' }));
    expect(campo('Encerramento')).toHaveAccessibleDescription('O encerramento precisa ser depois da abertura.');
    expect(chamadasA(fetchFalso, 'POST /api/enquetes')).toBe(0);
  });

  it('pede o que falta', async () => {
    api(ADMIN);
    abrir('/destaques/enquetes');
    const f = await screen.findByRole('form', { name: 'Nova enquete' });
    await userEvent.click(within(f).getByRole('button', { name: 'Criar a enquete' }));
    expect(f).toHaveTextContent('Escolha a unidade.');
    expect(campo('Abertura')).toHaveAccessibleDescription('Informe a data e a hora.');
  });

  it('muda o prazo', async () => {
    const fetchFalso = api(ADMIN, [ABERTA]);
    abrir('/destaques/enquetes');
    const item = within(await screen.findByRole('list', { name: 'Enquetes cadastradas' })).getByRole('listitem');
    await userEvent.click(within(item).getByRole('button', { name: 'Mudar prazo' }));
    const prazo = within(item).getByRole('form', { name: 'Prazo de Destaques do 2º GB' });
    expect(within(prazo).getByLabelText('Abertura')).toHaveValue('2099-03-10T08:00');
    fireEvent.change(within(prazo).getByLabelText('Encerramento'), { target: { value: '2099-03-20T18:30' } });
    await userEvent.click(within(prazo).getByRole('button', { name: 'Salvar prazo' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Prazo de Destaques do 2º GB' })).toBeNull());
    expect(corpoEnviado(fetchFalso, 'PATCH /api/enquetes/e1/prazo')).toEqual({ abreEm: '2099-03-10T08:00:00-03:00', fechaEm: '2099-03-20T18:30:00-03:00' });
  });

  it('a enquete com a opção ligada leva a etiqueta "Oficiais votam"; a outra, não (6.123)', async () => {
    api(ADMIN, [{ ...ABERTA, oficiaisVotam: true }, TERMINADA]);
    abrir('/destaques/enquetes');
    const itens = within(await screen.findByRole('list', { name: 'Enquetes cadastradas' })).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('Oficiais votam');
    expect(itens[1]).not.toHaveTextContent('Oficiais votam');
  });

  it('os títulos da aba', () => {
    expect(tituloDaAba('/destaques')).toBe('Destaques do 2º GB · Sistema de Gestão - 2º GB');
    expect(tituloDaAba('/destaques/acompanhamento')).toBe('Destaques do 2º GB · Sistema de Gestão - 2º GB');
    expect(tituloDaAba('/destaques/enquetes')).toBe('Enquetes · Sistema de Gestão - 2º GB');
  });
});
