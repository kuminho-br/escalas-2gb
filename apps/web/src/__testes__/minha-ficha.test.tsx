import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeuPedidoDaFicha, MinhaFicha, PedidoDaFicha, SecaoDoPedido } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

const FICHA: MinhaFicha = {
  postoGrad: 'SD',
  nomeGuerra: 'ANDRADE',
  nomeCompleto: 'João da Silva Andrade',
  matricula: '100001-1',
  telefone: '(81) 99999-0001',
  emailPessoal: 'andrade.pessoal@exemplo.test',
  email: 'andrade@bombeiros.pe.gov.br',
  sexo: 'M',
  nascimento: { dia: 3, mes: 7 },
  cpf: '52998224725',
  rgFuncional: null,
  endereco: { cep: '50030230', logradouro: 'Rua Fictícia', numero: '10', complemento: null, bairro: 'Centro', cidade: 'Recife', uf: 'PE' },
  comportamento: 'Bom',
  comportamentoBoletim: 'BG 12/2026',
  situacao: { lotacao: '1ª SB', equipe: 'Alfa', jornada: 'pronto', quadro: 'QBMG', situacaoDoMilitar: 'Ativa' },
  motorista: true,
  cnh: ['D'],
  cnhPorHierarquia: ['B', 'C'],
  voluntarioPjes: true,
  funcao: 'Chefe de seção',
  abonoPermanencia: false,
};

const TODAS: SecaoDoPedido[] = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes'];
const SEM_PEDIDO: MeuPedidoDaFicha = { secoesEditaveis: TODAS, aguardando: null, ultimo: null, analisadoNaoVisto: false };
const PEDIR = 'POST /api/eu/ficha/pedido';

const api = (extra: Parameters<typeof simularApi>[0] = {}, pedido: MeuPedidoDaFicha = SEM_PEDIDO) =>
  simularApi({
    '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } },
    'GET /api/eu/ficha': { status: 200, corpo: FICHA },
    'GET /api/eu/ficha/pedido': { status: 200, corpo: pedido },
    ...extra,
  });
/** O bloco da ficha pelo título. */
const bloco = async (titulo: string) => within((await screen.findByRole('heading', { name: titulo })).closest('section')!);
const pedirEm = async (titulo: string) => userEvent.click((await bloco(titulo)).getByRole('button', { name: 'Pedir atualização' }));
const campo = (c: string, valor: unknown, secao: string, extra: Partial<PedidoDaFicha['campos'][number]> = {}): PedidoDaFicha['campos'][number] => ({
  id: `c-${c}`, secao: secao as SecaoDoPedido, campo: c, pedido: valor, atual: null, noPedido: null, situacao: 'pendente', motivo: null, decididoEm: null, ...extra,
});

describe('Minha ficha', () => {
  it('mostra a função e o abono de permanência, só para leitura (6.15)', async () => {
    api();
    abrir('/minha-ficha');
    const identificacao = await bloco('Identificação');
    expect(identificacao.getByText('Função').nextSibling).toHaveTextContent('Chefe de seção');
    expect(identificacao.getByText('Abono de permanência').nextSibling).toHaveTextContent('Não');
  });

  it('com as seções liberadas (o padrão), são formulários com o que a ficha tem; o que o Pecúlio não deixa pedir fica só para leitura', async () => {
    api();
    abrir('/minha-ficha');
    expect(await screen.findByRole('heading', { level: 1, name: 'Minha ficha' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Nome completo')).toHaveValue('João da Silva Andrade');
    expect(screen.getByLabelText('Nome de guerra')).toHaveValue('ANDRADE');
    expect(screen.getByLabelText('Sexo')).toHaveValue('M');
    expect(screen.getByLabelText('Telefone')).toHaveValue('(81) 99999-0001');
    expect(screen.getByLabelText('E-mail pessoal')).toHaveValue('andrade.pessoal@exemplo.test');
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25');
    expect(screen.getByLabelText('CEP')).toHaveValue('50030-230');
    expect(screen.getByLabelText('Cidade')).toHaveValue('Recife');
    expect(screen.getByLabelText('Dia')).toHaveValue(3);
    expect(screen.getByRole('checkbox', { name: 'No quadro de motoristas' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'D' })).toBeChecked();
    // o posto, a matrícula, o comportamento, a situação e o voluntário PJES não se pedem
    const principal = within(screen.getByRole('main'));
    for (const texto of ['SD', '100001-1', 'Chefe de seção', 'Bom', 'BG 12/2026', 'QBMG', 'Ativa']) expect(principal.getAllByText(texto).length, texto).toBeGreaterThan(0);
    expect(principal.getByText('Voluntário PJES').nextSibling).toHaveTextContent('Sim');
    expect(screen.queryByLabelText('Antiguidade')).toBeNull();
    expect(screen.queryByLabelText('Posto-graduação')).toBeNull();
  });

  it('sem nenhuma seção liberada, tudo é só para leitura: nenhum campo e nenhum botão de pedir', async () => {
    api({}, { ...SEM_PEDIDO, secoesEditaveis: [] });
    abrir('/minha-ficha');
    expect(await screen.findByRole('heading', { level: 1, name: 'Minha ficha' })).toBeInTheDocument();
    const principal = within(screen.getByRole('main'));
    for (const texto of ['João da Silva Andrade', '100001-1', 'andrade@bombeiros.pe.gov.br', 'andrade.pessoal@exemplo.test', '(81) 99999-0001', '03/07', '529.982.247-25', '50030-230', 'Rua Fictícia, 10', 'Recife / PE', 'QBMG', 'Ativa', 'Bom', 'BG 12/2026']) {
      expect(principal.getByText(texto), texto).toBeInTheDocument();
    }
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Pedir atualização' })).toBeNull();
  });

  it('a seção desmarcada pela unidade volta a ser só leitura; as outras seguem como formulário', async () => {
    api({}, { ...SEM_PEDIDO, secoesEditaveis: ['identificacao', 'dados_pessoais', 'habilitacoes'] });
    abrir('/minha-ficha');
    expect(await screen.findByLabelText('Nome completo')).toBeInTheDocument();
    expect(screen.queryByLabelText('Telefone')).toBeNull();
    expect(within(screen.getByRole('main')).getByText('(81) 99999-0001')).toBeInTheDocument();
  });

  it('o botão "Pedir atualização" fica apagado enquanto nada mudou', async () => {
    api();
    abrir('/minha-ficha');
    const contato = await bloco('Contato');
    expect(contato.getByRole('button', { name: 'Pedir atualização' })).toBeDisabled();
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), 'x');
    expect(contato.getByRole('button', { name: 'Pedir atualização' })).toBeEnabled();
  });

  it('pede só o que mudou, com o valor novo, e diz que o pedido foi enviado', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] } } });
    abrir('/minha-ficha');
    const telefone = await screen.findByLabelText('Telefone');
    await userEvent.clear(telefone);
    await userEvent.type(telefone, '81988880000');
    expect(telefone).toHaveValue('(81) 98888-0000');
    await pedirEm('Contato');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'contato', campo: 'telefone', valor: '(81) 98888-0000' }] }));
    expect(await screen.findByText('Pedido enviado. Aguarde a análise de quem cuida do Pecúlio.')).toBeInTheDocument();
  });

  it('o nome de guerra vai em maiúsculas, junto com o sexo e o nome completo, só o que mudou', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] } } });
    abrir('/minha-ficha');
    fireEvent.change(await screen.findByLabelText('Nome de guerra'), { target: { value: 'andrade silva' } });
    await userEvent.selectOptions(screen.getByLabelText('Sexo'), 'F');
    await pedirEm('Identificação');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'identificacao', campo: 'nomeGuerra', valor: 'ANDRADE SILVA' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }] }));
  });

  it('apagar o e-mail pessoal limpa o campo (null)', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] } } });
    abrir('/minha-ficha');
    await userEvent.clear(await screen.findByLabelText('E-mail pessoal'));
    await pedirEm('Contato');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'contato', campo: 'emailPessoal', valor: null }] }));
  });

  it('Review Focus 5: telefone inválido mostra a mensagem no campo e o pedido não é enviado', async () => {
    const f = api();
    abrir('/minha-ficha');
    const telefone = await screen.findByLabelText('Telefone');
    await userEvent.clear(telefone);
    await userEvent.type(telefone, '8199668');
    await pedirEm('Contato');
    expect(await screen.findByText('Use o DDD e o número: 10 ou 11 dígitos.')).toBeInTheDocument();
    expect(telefone).toHaveAttribute('aria-invalid', 'true');
    expect(chamadasA(f, PEDIR)).toBe(0);
  });

  it('CPF e nascimento inválidos também ficam no campo, sem ir ao servidor; o endereço vai só com o que mudou', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] } } });
    abrir('/minha-ficha');
    fireEvent.change(await screen.findByLabelText('CPF'), { target: { value: '11111111111' } });
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '31' } });
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2' } });
    await pedirEm('Dados pessoais');
    expect(await screen.findByText('CPF inválido: confira os 11 dígitos.')).toBeInTheDocument();
    expect(screen.getByText('Esse dia não existe nesse mês.')).toBeInTheDocument();
    expect(chamadasA(f, PEDIR)).toBe(0);
    // corrige: só o endereço mudou
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '52998224725' } });
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Olinda' } });
    await pedirEm('Dados pessoais');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'dados_pessoais', campo: 'endereco', valor: { cidade: 'Olinda' } }] }));
  });

  it('Habilitações: marcar uma categoria da CNH manda a lista em ordem; mostra a hierarquia', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] } } });
    abrir('/minha-ficha');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'B' }));
    await pedirEm('Habilitações');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'habilitacoes', campo: 'cnh', valor: ['B', 'D'] }] }));
  });

  it('a recusa do servidor aparece no campo', async () => {
    api({ [PEDIR]: { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { emailPessoal: 'Este é um e-mail institucional: use outro, pessoal.' } } } });
    abrir('/minha-ficha');
    await userEvent.type(await screen.findByLabelText('E-mail pessoal'), '1');
    await pedirEm('Contato');
    expect(await screen.findByText('Este é um e-mail institucional: use outro, pessoal.')).toBeInTheDocument();
  });

  it('o pedido que espera aparece no alto ("aguardando a análise"), e o campo pedido mostra o valor pedido com o aviso', async () => {
    api({}, { ...SEM_PEDIDO, aguardando: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-05', concluidoEm: null, campos: [campo('telefone', '(81) 91111-1111', 'contato'), campo('sexo', 'F', 'identificacao', { situacao: 'recusado', motivo: 'Confira no boletim.' })] } });
    abrir('/minha-ficha');
    expect(await screen.findByText('Atualização pedida em 05/12: aguardando a análise.')).toBeInTheDocument();
    const lista = within(screen.getByRole('list', { name: 'Campos do pedido que espera' }));
    expect(lista.getByText('Aguardando a análise')).toBeInTheDocument();
    expect(lista.getByText('Recusado: Confira no boletim.')).toBeInTheDocument();
    // o campo pendente mostra o que foi pedido, e o recusado volta ao da ficha
    expect(screen.getByLabelText('Telefone')).toHaveValue('(81) 91111-1111');
    expect(within((await bloco('Contato')).getByLabelText('Telefone').closest('div')!.parentElement!).getByText('Pedido aguardando análise.')).toBeInTheDocument();
    expect(screen.getByLabelText('Sexo')).toHaveValue('M');
  });

  it('depois da análise, mostra o resultado de cada campo: "Aprovado" ou "Recusado: motivo"', async () => {
    api({}, { ...SEM_PEDIDO, analisadoNaoVisto: true, ultimo: { id: 'p0', situacao: 'concluido', pedidoEm: '2026-12-01', concluidoEm: '2026-12-03', campos: [campo('telefone', '(81) 92222-2222', 'contato', { situacao: 'aprovado' }), campo('nomeGuerra', 'NOVO', 'identificacao', { situacao: 'recusado', motivo: 'Sem boletim.' })] } });
    abrir('/minha-ficha');
    expect(await screen.findByText('Atualização pedida em 01/12 e analisada em 03/12.')).toBeInTheDocument();
    const lista = within(screen.getByRole('list', { name: 'Resultado do último pedido' }));
    expect(lista.getByText('Aprovado')).toBeInTheDocument();
    expect(lista.getByText('Recusado: Sem boletim.')).toBeInTheDocument();
  });

  it('abrir "Minha ficha" com resultado ainda não visto marca como visto, uma vez só', async () => {
    const f = api({ 'POST /api/eu/ficha/pedido/visto': { status: 204 } }, { ...SEM_PEDIDO, analisadoNaoVisto: true, ultimo: { id: 'p0', situacao: 'concluido', pedidoEm: '2026-12-01', concluidoEm: '2026-12-03', campos: [campo('sexo', 'F', 'identificacao', { situacao: 'aprovado' })] } });
    abrir('/minha-ficha');
    await screen.findByText('Atualização pedida em 01/12 e analisada em 03/12.');
    await waitFor(() => expect(chamadasA(f, 'POST /api/eu/ficha/pedido/visto')).toBe(1));
  });
});

describe('Minha ficha: trocar a senha (6.68, Task 5)', () => {
  const SENHA_NOVA = 'senha-trocada-456';
  const abrirTroca = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Trocar senha' }));
    return within(await screen.findByRole('dialog'));
  };
  const preencher = async (janela: ReturnType<typeof within>, atual = 'senha-atual-123456', nova = SENHA_NOVA, repita = nova) => {
    await userEvent.type(janela.getByLabelText('Senha atual'), atual);
    await userEvent.type(janela.getByLabelText('Senha nova'), nova);
    await userEvent.type(janela.getByLabelText('Repita a senha nova'), repita);
  };

  it('o bloco "Senha" tem o botão "Trocar senha", que abre a janela com os três campos e os requisitos', async () => {
    api();
    abrir('/minha-ficha');
    expect(await screen.findByRole('heading', { name: 'Senha' })).toBeInTheDocument();
    const janela = await abrirTroca();
    expect(janela.getByRole('heading', { name: 'Trocar senha' })).toBeInTheDocument();
    for (const campo of ['Senha atual', 'Senha nova', 'Repita a senha nova']) expect(janela.getByLabelText(campo)).toBeInTheDocument();
    expect(janela.getByRole('list', { name: 'Requisitos da senha' })).toBeInTheDocument();
    expect(janela.getByLabelText('Senha atual')).toHaveFocus();
  });

  it('os requisitos marcam enquanto digita, e "Trocar senha" só habilita com eles cumpridos e a senha atual preenchida', async () => {
    api();
    abrir('/minha-ficha');
    const janela = await abrirTroca();
    const enviar = janela.getByRole('button', { name: 'Trocar senha' });
    expect(enviar).toBeDisabled();
    await userEvent.type(janela.getByLabelText('Senha atual'), 'senha-atual-123456');
    await userEvent.type(janela.getByLabelText('Senha nova'), 'curta');
    await userEvent.type(janela.getByLabelText('Repita a senha nova'), 'curta');
    expect(janela.getByText(/Pelo menos 10 caracteres/).closest('li')).toHaveTextContent('falta');
    expect(janela.getByText(/As duas senhas iguais/).closest('li')).toHaveTextContent('cumprido');
    expect(enviar).toBeDisabled();
    await userEvent.clear(janela.getByLabelText('Senha nova'));
    await userEvent.clear(janela.getByLabelText('Repita a senha nova'));
    await userEvent.type(janela.getByLabelText('Senha nova'), SENHA_NOVA);
    await userEvent.type(janela.getByLabelText('Repita a senha nova'), SENHA_NOVA);
    expect(janela.getByText(/Pelo menos 10 caracteres/).closest('li')).toHaveTextContent('cumprido');
    expect(enviar).toBeEnabled();
  });

  it('sucesso: chama a troca do better-auth com as outras sessões revogadas, fecha a janela e avisa', async () => {
    const f = api({ 'POST /api/auth/change-password': { status: 200, corpo: { status: true } } });
    abrir('/minha-ficha');
    const janela = await abrirTroca();
    await preencher(janela);
    await userEvent.click(janela.getByRole('button', { name: 'Trocar senha' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(f, 'POST /api/auth/change-password')).toEqual({ currentPassword: 'senha-atual-123456', newPassword: SENHA_NOVA, revokeOtherSessions: true });
    expect(await screen.findByRole('status')).toHaveTextContent('Senha trocada. As outras sessões abertas foram encerradas.');
  });

  it('senha atual errada: "A senha atual não confere." no campo, e a janela fica aberta com o que foi digitado', async () => {
    api({ 'POST /api/auth/change-password': { status: 400, corpo: { message: 'Invalid password', code: 'INVALID_PASSWORD' } } });
    abrir('/minha-ficha');
    const janela = await abrirTroca();
    await preencher(janela);
    await userEvent.click(janela.getByRole('button', { name: 'Trocar senha' }));
    expect(await janela.findByText('A senha atual não confere.')).toBeInTheDocument();
    expect(janela.getByLabelText('Senha atual')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(janela.getByLabelText('Senha atual')).toHaveFocus());
    expect(janela.getByLabelText('Senha nova')).toHaveValue(SENHA_NOVA);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('outra falha (rede, servidor): a frase na janela, sem fechar', async () => {
    api({ 'POST /api/auth/change-password': { status: 500, corpo: {} } });
    abrir('/minha-ficha');
    const janela = await abrirTroca();
    await preencher(janela);
    await userEvent.click(janela.getByRole('button', { name: 'Trocar senha' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Não foi possível trocar a senha. Tente de novo.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
