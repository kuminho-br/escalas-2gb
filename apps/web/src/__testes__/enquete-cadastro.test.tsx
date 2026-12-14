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
const CATEGORIAS_GUARDADAS: EnqueteNaLista['categorias'] = [
  { id: 'k1', nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' },
  { id: 'k2', nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' },
];
// `votaram: 3` é uma enquete com votos (a edição fica só no título e no prazo); SEM_VOTOS é a mesma, ainda sem nenhum
const ABERTA: EnqueteNaLista = { id: 'e1', titulo: 'Destaques do 2º GB', unidadeId: ID_DO_GB, unidadeSigla: '2º GB', abreEm: '2099-03-10T11:00:00.000Z', fechaEm: '2099-03-17T21:00:00.000Z', deTeste: true, oficiaisVotam: false, categorias: CATEGORIAS_GUARDADAS, votaram: 3, total: 40 };
const SEM_VOTOS: EnqueteNaLista = { ...ABERTA, votaram: 0 };
const TERMINADA: EnqueteNaLista = { ...ABERTA, id: 'e0', titulo: 'Anterior', abreEm: '2020-01-01T11:00:00.000Z', fechaEm: '2020-01-08T21:00:00.000Z', deTeste: false };

const api = (eu: typeof EU_EXEMPLO, lista: EnqueteNaLista[] = [], extra: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/enquetes': { status: 200, corpo: lista },
    'GET /api/consulta/unidades': { status: 200, corpo: [] },
    'POST /api/enquetes': { status: 201, corpo: { id: 'e2' } },
    'PUT /api/enquetes/e1': { status: 200, corpo: ABERTA },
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

  it('as Enquetes saíram do menu das Configurações (6.183), mas a página delas mostra a seção marcada, também na lista de opções do celular', async () => {
    api(ADMIN, [ABERTA]);
    abrir('/destaques/enquetes');
    await item();
    expect(screen.getByRole('tab', { name: 'Enquetes' })).toHaveAttribute('aria-selected', 'true');
    const lista = screen.getByRole('combobox', { name: 'Seção das configurações' });
    expect(lista).toHaveValue('enquetes');
    expect(within(lista).getByRole('option', { name: 'Enquetes' })).toBeInTheDocument();
  });

  it('toda linha tem "Excluir", ao lado de "Editar": também a da enquete terminada, que só se exclui', async () => {
    api(ADMIN, [ABERTA, TERMINADA]);
    abrir('/destaques/enquetes');
    expect((await item(0)).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect((await item(0)).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect((await item(1)).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect((await item(1)).queryByRole('button', { name: 'Editar' })).toBeNull();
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
    expect(linha.queryByRole('button', { name: 'Editar' })).toBeNull();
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

describe('editar a enquete (6.123)', () => {
  const linhaDa = async (indice = 0) => within(within(await screen.findByRole('list', { name: 'Enquetes cadastradas' })).getAllByRole('listitem')[indice]!);
  async function abrirEdicao(titulo = 'Destaques do 2º GB') {
    const linha = await linhaDa();
    await userEvent.click(linha.getByRole('button', { name: 'Editar' }));
    return within(linha.getByRole('form', { name: `Editar ${titulo}` }));
  }

  it('"Editar" abre o formulário na própria linha, já preenchido, no lugar dos botões da linha; o do cadastro não muda', async () => {
    api(ADMIN, [SEM_VOTOS]);
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    expect(f.getByLabelText('Título')).toHaveValue('Destaques do 2º GB');
    expect(f.getByLabelText('Unidade')).toHaveTextContent('2º GB');
    expect(f.getByLabelText('Abertura')).toHaveValue('2099-03-10T08:00');
    expect(f.getByLabelText('Encerramento')).toHaveValue('2099-03-17T18:00');
    expect(f.getByLabelText('Nome da primeira categoria')).toHaveValue('Destaque operacional');
    expect(f.getByLabelText('Nome da segunda categoria')).toHaveValue('Destaque administrativo');
    expect(f.getByRole('checkbox', { name: 'Os oficiais (QOC e QOA) também votam' })).not.toBeChecked();
    // sem voto, nada fica travado e a frase não aparece
    for (const campoDoForm of [f.getByLabelText('Título'), f.getByLabelText('Unidade'), f.getByLabelText('Nome da primeira categoria'), f.getByLabelText('Nome da segunda categoria'), f.getByRole('checkbox')]) expect(campoDoForm).toBeEnabled();
    expect(screen.queryByText('Já há votos: só o título e o prazo mudam.')).toBeNull();
    expect(f.getByRole('button', { name: 'Salvar enquete' })).toBeInTheDocument();
    expect(f.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    // o botão "Editar" da linha dá lugar ao formulário, e o cadastro de uma nova continua lá embaixo
    expect((await linhaDa()).queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.getByRole('form', { name: 'Nova enquete' })).toBeInTheDocument();
  });

  it('com votos, a unidade, as categorias e a opção ficam desligadas, com a frase; o título e o prazo seguem livres', async () => {
    api(ADMIN, [{ ...ABERTA, oficiaisVotam: true }]);
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    expect(f.getByText('Já há votos: só o título e o prazo mudam.')).toBeInTheDocument();
    for (const travado of [f.getByLabelText('Unidade'), f.getByLabelText('Nome da primeira categoria'), f.getByLabelText('Nome da segunda categoria'), f.getByRole('checkbox')]) expect(travado).toBeDisabled();
    expect(f.getByRole('checkbox')).toBeChecked();
    for (const livre of [f.getByLabelText('Título'), f.getByLabelText('Abertura'), f.getByLabelText('Encerramento')]) expect(livre).toBeEnabled();
  });

  it('"Salvar enquete" chama PUT /api/enquetes/:id com o formulário inteiro, fecha a edição e a lista é lida de novo', async () => {
    const fetchFalso = api(ADMIN, [SEM_VOTOS]);
    const padrao = fetchFalso.getMockImplementation()!;
    let salvou = false;
    fetchFalso.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const metodo = init?.method ?? 'GET';
      if (metodo === 'PUT') salvou = true;
      if (salvou && metodo === 'GET' && new URL(url, 'http://localhost').pathname === '/api/enquetes') {
        return new Response(JSON.stringify([{ ...SEM_VOTOS, titulo: 'Destaques de março' }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(entrada, init);
    });
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    fireEvent.change(f.getByLabelText('Título'), { target: { value: 'Destaques de março' } });
    fireEvent.change(f.getByLabelText('Encerramento'), { target: { value: '2099-03-20T18:30' } });
    await userEvent.click(f.getByRole('checkbox', { name: 'Os oficiais (QOC e QOA) também votam' }));
    await userEvent.click(f.getByRole('button', { name: 'Salvar enquete' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar Destaques do 2º GB' })).toBeNull());
    expect(corpoEnviado(fetchFalso, 'PUT /api/enquetes/e1')).toEqual({
      titulo: 'Destaques de março',
      unidadeId: ID_DO_GB,
      abreEm: '2099-03-10T08:00:00-03:00',
      fechaEm: '2099-03-20T18:30:00-03:00',
      oficiaisVotam: true,
      categorias: [
        { nome: 'Destaque operacional', jornada: 'pronto', arte: 'operacional' },
        { nome: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo' },
      ],
    });
    expect(await screen.findByText('Destaques de março')).toBeInTheDocument();
  });

  it('o envio mantém a jornada e a arte que a enquete já tem (o formulário só muda os nomes)', async () => {
    const trocadas: EnqueteNaLista['categorias'] = [
      { id: 'k1', nome: 'Primeira', ordem: 1, jornada: 'adm', arte: 'administrativo' },
      { id: 'k2', nome: 'Segunda', ordem: 2, jornada: 'pronto', arte: 'operacional' },
    ];
    const fetchFalso = api(ADMIN, [{ ...SEM_VOTOS, categorias: trocadas }]);
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    await userEvent.click(f.getByRole('button', { name: 'Salvar enquete' }));
    await waitFor(() => expect(chamadasA(fetchFalso, 'PUT /api/enquetes/e1')).toBe(1));
    expect(corpoEnviado(fetchFalso, 'PUT /api/enquetes/e1')).toMatchObject({
      categorias: [{ nome: 'Primeira', jornada: 'adm', arte: 'administrativo' }, { nome: 'Segunda', jornada: 'pronto', arte: 'operacional' }],
    });
  });

  it('o erro do servidor aparece no formulário, que continua aberto; o do esquema aparece no campo, sem chamar a API', async () => {
    const fetchFalso = api(ADMIN, [ABERTA], { 'PUT /api/enquetes/e1': { status: 409, corpo: { erro: 'Já há votos: só o título e o prazo mudam.' } } });
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    fireEvent.change(f.getByLabelText('Encerramento'), { target: { value: '2099-03-09T18:00' } });
    await userEvent.click(f.getByRole('button', { name: 'Salvar enquete' }));
    expect(f.getByLabelText('Encerramento')).toHaveAccessibleDescription('O encerramento precisa ser depois da abertura.');
    expect(chamadasA(fetchFalso, 'PUT /api/enquetes/e1')).toBe(0);
    fireEvent.change(f.getByLabelText('Encerramento'), { target: { value: '2099-03-20T18:00' } });
    await userEvent.click(f.getByRole('button', { name: 'Salvar enquete' }));
    expect(await f.findByRole('alert')).toHaveTextContent('Já há votos: só o título e o prazo mudam.');
    expect(f.getByRole('button', { name: 'Salvar enquete' })).toBeInTheDocument();
  });

  it('"Cancelar" fecha o formulário sem chamar a API, e os botões da linha voltam', async () => {
    const fetchFalso = api(ADMIN, [SEM_VOTOS]);
    abrir('/destaques/enquetes');
    const f = await abrirEdicao();
    fireEvent.change(f.getByLabelText('Título'), { target: { value: 'Outro' } });
    await userEvent.click(f.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('form', { name: 'Editar Destaques do 2º GB' })).toBeNull();
    expect((await linhaDa()).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'PUT /api/enquetes/e1')).toBe(0);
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
    // 6.183: as Enquetes saíram do menu das Configurações; o endereço continua valendo, e o antigo (?aba=enquetes) leva a ele
    abrir('/configuracoes');
    await screen.findAllByRole('tab');
    expect(screen.queryByRole('tab', { name: 'Enquetes' })).toBeNull();
    cleanup();
    api(ADMIN);
    const router = abrir('/configuracoes?aba=enquetes');
    await waitFor(() => expect(router.state.location.pathname).toBe('/destaques/enquetes'));
    expect(await screen.findByRole('form', { name: 'Nova enquete' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Configurações');
    expect(screen.getByRole('tab', { name: 'Enquetes' })).toHaveAttribute('aria-selected', 'true');
    // a tela é clara, com o cabeçalho do sistema
    expect(document.documentElement.dataset.tema).toBeUndefined();
    await userEvent.click(screen.getByRole('tab', { name: 'Preferências' }));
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
    expect(within(itens[0]!).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(itens[1]).not.toHaveTextContent('De teste');
    expect(within(itens[1]!).queryByRole('button', { name: 'Editar' })).toBeNull();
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
