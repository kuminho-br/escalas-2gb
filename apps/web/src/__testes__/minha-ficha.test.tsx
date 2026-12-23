import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeuPedidoDaFicha, MinhaFicha, PedidoDaFicha, SecaoDoPedido } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navegador, pedir } from '@/api/cliente';
import { descartarPendencias, haAlteracoesPendentes, MENSAGEM_PENDENTE } from '@/componentes/AlteracoesPendentes';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.127: a Minha ficha para consulta (1A: "Editar" libera uma seção por vez), em duas colunas (2B), com o valor pedido no lugar e o selo do estado (3C), o "Em análise por…" e o "Ciente" por campo. Nomes fictícios.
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

const TODAS: SecaoDoPedido[] = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'];
const SEM_PEDIDO: MeuPedidoDaFicha = { secoesEditaveis: TODAS, aguardando: null, ultimo: null, analisadoNaoVisto: false };
const PEDIR = 'POST /api/eu/ficha/pedido';
const ENVIADO: PedidoDaFicha = { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-06', concluidoEm: null, campos: [] };

const api = (extra: Parameters<typeof simularApi>[0] = {}, pedido: MeuPedidoDaFicha = SEM_PEDIDO, ficha: MinhaFicha = FICHA) =>
  simularApi({
    '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [] } },
    'GET /api/eu/ficha': { status: 200, corpo: ficha },
    'GET /api/eu/ficha/pedido': { status: 200, corpo: pedido },
    ...extra,
  });
/** A seção da ficha pelo título (o quadro com o nome dela). */
const secao = async (titulo: string) => within(await screen.findByRole('region', { name: titulo }));
const editar = async (titulo: string) => {
  await userEvent.click((await secao(titulo)).getByRole('button', { name: 'Editar' }));
  return secao(titulo);
};
const pedirEm = async (titulo: string) => userEvent.click((await secao(titulo)).getByRole('button', { name: 'Pedir atualização' }));
const campo = (c: string, valor: unknown, sec: string, extra: Partial<PedidoDaFicha['campos'][number]> = {}): PedidoDaFicha['campos'][number] => ({
  id: `c-${c}`, secao: sec as SecaoDoPedido, campo: c, pedido: valor, atual: null, noPedido: null, situacao: 'pendente', motivo: null, decididoEm: null, emAnalise: null, cienteEm: null, ...extra,
});
/** Um pedido que espera (de 03/12), com os campos dados. */
const aguardando = (...campos: PedidoDaFicha['campos'][number][]): MeuPedidoDaFicha => ({ ...SEM_PEDIDO, aguardando: { id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-03', concluidoEm: null, campos } });
/** Um pedido já concluído (analisado em 05/12). */
const concluido = (...campos: PedidoDaFicha['campos'][number][]): MeuPedidoDaFicha => ({ ...SEM_PEDIDO, analisadoNaoVisto: true, ultimo: { id: 'p0', situacao: 'concluido', pedidoEm: '2026-12-03', concluidoEm: '2026-12-05', campos } });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Minha ficha: a ficha para consulta (6.127, 1A e 2B)', () => {
  it('abre só para consulta: nenhum campo editável, e um "Editar" em cada seção que a unidade libera', async () => {
    api();
    abrir('/minha-ficha');
    expect(await screen.findByRole('heading', { level: 1, name: 'Minha ficha' })).toBeInTheDocument();
    const identificacao = await secao('Identificação');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Pedir atualização' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(5);
    expect(identificacao.getByText('Nome completo').nextSibling).toHaveTextContent('João da Silva Andrade');
    expect(identificacao.getByText('Nome de guerra').nextSibling).toHaveTextContent('ANDRADE');
    expect(identificacao.getByText('Sexo').nextSibling).toHaveTextContent('Masculino');
    expect((await secao('Contato')).getByText('E-mail pessoal').nextSibling).toHaveTextContent('andrade.pessoal@exemplo.test');
    expect((await secao('Dados pessoais')).getByText('Endereço').nextSibling).toHaveTextContent('Rua Fictícia, 10, Centro, Recife / PE, 50030-230');
    expect((await secao('Habilitações')).getByText('CNH').nextSibling).toHaveTextContent('D (e C e B pela hierarquia)');
    expect((await secao('Dados pessoais')).getByText('RG funcional').nextSibling).toHaveTextContent('Sem registro');
  });

  it('o cabeçalho diz quem é o militar e a situação dele: posto, nome de guerra, nome completo, matrícula, lotação, jornada e equipe, situação e comportamento', async () => {
    api();
    abrir('/minha-ficha');
    const quem = within(await screen.findByRole('region', { name: 'Resumo do militar' }));
    expect(quem.getByText('SD')).toBeInTheDocument();
    expect(quem.getByText('ANDRADE')).toBeInTheDocument();
    expect(quem.getByText('João da Silva Andrade')).toBeInTheDocument();
    for (const t of ['Matrícula', '100001-1', '1ª SB', 'Pronto, equipe Alfa', 'Ativa', 'Comportamento bom']) expect(quem.getByText(t), t).toBeInTheDocument();
  });

  it('duas colunas: "O que você pode pedir" (as cinco seções) e "Só consulta" (a Situação funcional, com tudo o que vem do Pecúlio, e a Senha)', async () => {
    api();
    abrir('/minha-ficha');
    const pede = within(await screen.findByRole('group', { name: 'O que você pode pedir' }));
    for (const t of ['Identificação', 'Contato', 'Dados pessoais', 'Habilitações', 'Voluntariado']) expect(pede.getByRole('region', { name: t }), t).toBeInTheDocument();
    expect(pede.queryByRole('region', { name: 'Situação funcional' })).toBeNull();
    const consulta = within(screen.getByRole('group', { name: 'Só consulta' }));
    const funcional = within(consulta.getByRole('region', { name: 'Situação funcional' }));
    expect(funcional.getByText(/Vem do Pecúlio e da unidade/)).toBeInTheDocument();
    for (const [rotulo, valor] of [['Patente', 'SD'], ['Função', 'Chefe de seção'], ['Abono de permanência', 'Não'], ['Comportamento', 'Bom (BG 12/2026)'], ['Lotação', '1ª SB'], ['Equipe', 'Alfa'], ['Jornada', 'Pronto'], ['Quadro', 'QBMG'], ['Situação', 'Ativa']]) {
      expect(funcional.getByText(rotulo!).nextSibling, rotulo).toHaveTextContent(valor!);
    }
    expect(consulta.getByRole('region', { name: 'Senha' })).toBeInTheDocument();
  });

  it('o militar sem lotação hoje: a Situação funcional diz que não há lotação, e o resto segue', async () => {
    api({}, SEM_PEDIDO, { ...FICHA, situacao: null });
    abrir('/minha-ficha');
    const funcional = within(await screen.findByRole('region', { name: 'Situação funcional' }));
    expect(funcional.getByText('Sem lotação neste momento.')).toBeInTheDocument();
    expect(funcional.getByText('Patente').nextSibling).toHaveTextContent('SD');
  });

  it('"Editar" libera só aquela seção, com "Pedir atualização" e "Cancelar"; "Cancelar" volta sem pedir nada', async () => {
    const f = api();
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    expect(contato.getByLabelText('Telefone')).toHaveValue('(81) 99999-0001');
    expect(contato.getByLabelText('E-mail pessoal')).toHaveValue('andrade.pessoal@exemplo.test');
    expect(contato.getByRole('button', { name: 'Pedir atualização' })).toBeDisabled();
    expect(contato.getByText('Editando')).toBeInTheDocument();
    // as outras seções seguem só para consulta
    expect(screen.queryByLabelText('Nome completo')).toBeNull();
    expect(screen.queryByLabelText('CPF')).toBeNull();
    await userEvent.click(contato.getByRole('button', { name: 'Cancelar' }));
    expect((await secao('Contato')).queryByLabelText('Telefone')).toBeNull();
    expect((await secao('Contato')).getByRole('button', { name: 'Editar' })).toHaveFocus();
    expect(chamadasA(f, PEDIR)).toBe(0);
  });

  it('Review Focus 4: com uma seção aberta, o "Editar" das outras fica apagado, e a que está aberta mostra a conta das mudanças', async () => {
    api();
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    for (const t of ['Identificação', 'Dados pessoais', 'Habilitações']) expect((await secao(t)).getByRole('button', { name: 'Editar' }), t).toBeDisabled();
    expect(contato.getByText('Nada mudou ainda')).toBeInTheDocument();
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), 'x');
    expect(contato.getByText('1 mudança para pedir')).toBeInTheDocument();
    expect(contato.getByRole('button', { name: 'Pedir atualização' })).toBeEnabled();
    await userEvent.click(contato.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(within(await screen.findByRole('group', { name: 'Descartar o que você mudou?' })).getByRole('button', { name: 'Descartar' }));
    expect((await secao('Identificação')).getByRole('button', { name: 'Editar' })).toBeEnabled();
  });

  it('Review Focus 4: "Cancelar" com alteração pergunta na própria seção (sem confirm do navegador); "Continuar editando" guarda o que foi digitado', async () => {
    const confirmar = vi.spyOn(window, 'confirm');
    api();
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), 'x');
    await userEvent.click(contato.getByRole('button', { name: 'Cancelar' }));
    const pergunta = within(await screen.findByRole('group', { name: 'Descartar o que você mudou?' }));
    await userEvent.click(pergunta.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.queryByRole('group', { name: 'Descartar o que você mudou?' })).toBeNull();
    expect(contato.getByLabelText('E-mail pessoal')).toHaveValue('andrade.pessoal@exemplo.testx');
    await userEvent.click(contato.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(within(await screen.findByRole('group', { name: 'Descartar o que você mudou?' })).getByRole('button', { name: 'Descartar' }));
    expect((await secao('Contato')).queryByLabelText('E-mail pessoal')).toBeNull();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('Review Focus 4: sair da página com alteração não enviada pergunta na página (sem confirm do navegador); "Cancelar" fica, "Sair mesmo assim" sai', async () => {
    const confirmar = vi.spyOn(window, 'confirm');
    api({ '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    const roteador = abrir('/minha-ficha');
    const contato = await editar('Contato');
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), 'x');
    void roteador.navigate({ to: '/' });
    const pergunta = within(await screen.findByRole('dialog', { name: 'Sair sem pedir a atualização?' }));
    expect(pergunta.getByText('O que você mudou nesta seção não foi enviado.')).toBeInTheDocument();
    await userEvent.click(pergunta.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sair sem pedir a atualização?' })).toBeNull());
    expect(roteador.state.location.pathname).toBe('/minha-ficha');
    expect(contato.getByLabelText('E-mail pessoal')).toHaveValue('andrade.pessoal@exemplo.testx');
    void roteador.navigate({ to: '/' });
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Sair sem pedir a atualização?' })).getByRole('button', { name: 'Sair mesmo assim' }));
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/'));
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('Final (Importante 2): o "Sair" do topo, com a seção alterada e não enviada, pergunta antes de encerrar a sessão (o que foi digitado entra nas pendências do sistema)', async () => {
    const f = api({ '/api/eu/acessos': { status: 200, corpo: { acessos: {} } }, '/api/auth/sign-out': { status: 200, corpo: { success: true } } });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    abrir('/minha-ficha');
    expect(haAlteracoesPendentes()).toBe(false);
    const contato = await editar('Contato');
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), 'x');
    expect(haAlteracoesPendentes()).toBe(true);
    await userEvent.click(await screen.findByRole('button', { name: /SD ANDRADE/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sair' }));
    await waitFor(() => expect(confirmar).toHaveBeenCalledWith(MENSAGEM_PENDENTE));
    expect(f.mock.calls.some(([e]) => String(typeof e === 'string' ? e : e instanceof URL ? e.href : (e as Request).url).includes('sign-out'))).toBe(false);
    expect(contato.getByLabelText('E-mail pessoal')).toHaveValue('andrade.pessoal@exemplo.testx');
    // cancelar a edição (descartar) tira a pendência
    await userEvent.click(contato.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(within(await screen.findByRole('group', { name: 'Descartar o que você mudou?' })).getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(haAlteracoesPendentes()).toBe(false));
  });

  it('Final (Importante 2): a sessão que termina com a seção alterada leva para entrar sem deixar pendência (nem o aviso "Sair do site?" do navegador)', async () => {
    let pendenteAoTrocar: boolean | null = null;
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {
      pendenteAoTrocar = haAlteracoesPendentes();
    });
    const f = api({ '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    abrir('/minha-ficha');
    await userEvent.type((await editar('Contato')).getByLabelText('E-mail pessoal'), 'x');
    expect(haAlteracoesPendentes()).toBe(true);
    f.mockImplementation(async () => new Response(JSON.stringify({ erro: 'Sessão inválida.' }), { status: 401, headers: { 'Content-Type': 'application/json' } }));
    await expect(pedir('GET', '/api/qualquer')).rejects.toMatchObject({ status: 401 });
    expect(ir).toHaveBeenCalledTimes(1);
    expect(pendenteAoTrocar).toBe(false);
    // o que o sistema descartou à força não segura mais a aba: o aviso do navegador ao fechar lê esse mesmo conjunto
    expect(haAlteracoesPendentes()).toBe(false);
    descartarPendencias();
    ir.mockRestore();
  });

  it('sair da página sem alteração não pergunta nada', async () => {
    api({ '/api/eu/acessos': { status: 200, corpo: { acessos: {} } } });
    const roteador = abrir('/minha-ficha');
    await editar('Contato');
    void roteador.navigate({ to: '/' });
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/'));
    expect(screen.queryByRole('dialog', { name: 'Sair sem pedir a atualização?' })).toBeNull();
  });

  it('a seção que a unidade não libera fica só para leitura, sem "Editar" e com o aviso de a quem pedir', async () => {
    api({}, { ...SEM_PEDIDO, secoesEditaveis: ['identificacao', 'contato', 'habilitacoes'] });
    abrir('/minha-ficha');
    const pessoais = await secao('Dados pessoais');
    expect(pessoais.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(pessoais.getByText('Só consulta')).toBeInTheDocument();
    expect(pessoais.getByText('A sua unidade não liberou pedidos nesta parte. Para mudar algo aqui, fale com quem cuida do Pecúlio.')).toBeInTheDocument();
    expect(pessoais.getByText('CPF').nextSibling).toHaveTextContent('529.982.247-25');
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(3);
  });

  it('sem nenhuma seção liberada, tudo é só para leitura: nenhum "Editar" e nenhum campo', async () => {
    api({}, { ...SEM_PEDIDO, secoesEditaveis: [] });
    abrir('/minha-ficha');
    await secao('Identificação');
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getAllByText('Só consulta').length).toBeGreaterThanOrEqual(5);
  });

  it('com pedido aguardando, a seção avisa que o novo soma ao que já espera; sem pedido, diz para onde o pedido vai', async () => {
    api({}, aguardando(campo('telefone', '(81) 91111-1111', 'contato'), campo('sexo', 'F', 'identificacao'), campo('cnh', ['B'], 'habilitacoes', { situacao: 'aprovado', decididoEm: '2026-12-04' })));
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    expect(contato.getByText('Você já tem um pedido aguardando, com 2 campos. O que mudar aqui entra nesse pedido. Se mudar um campo que já está em análise, quem analisa é avisado.')).toBeInTheDocument();
    cleanup();
    api();
    abrir('/minha-ficha');
    expect((await editar('Contato')).getByText('O pedido vai para quem cuida do Pecúlio, que aprova ou recusa cada campo. O que for aprovado vale na hora.')).toBeInTheDocument();
  });

  it('o campo que já espera aparece preenchido com o valor pedido, e a ajuda diz que mudar troca o valor pedido', async () => {
    api({}, aguardando(campo('telefone', '(81) 91111-1111', 'contato'), campo('emailPessoal', 'novo@exemplo.test', 'contato', { emAnalise: { por: '2º SGT QUIRINO', desde: '2026-12-04' } })));
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    expect(contato.getByLabelText('Telefone')).toHaveValue('(81) 91111-1111');
    expect(contato.getByText('Aguardando: mudar aqui troca o valor pedido.')).toBeInTheDocument();
    expect(contato.getByText('Em análise: mudar aqui troca o valor pedido.')).toBeInTheDocument();
  });
});

describe('Minha ficha: pedir a atualização', () => {
  it('pede só o que mudou, com o valor novo; a seção volta a ser só consulta e o aviso diz que o pedido foi enviado', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    const telefone = contato.getByLabelText('Telefone');
    await userEvent.clear(telefone);
    await userEvent.type(telefone, '81988880000');
    expect(telefone).toHaveValue('(81) 98888-0000');
    await userEvent.click(contato.getByRole('button', { name: 'Pedir atualização' }));
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'contato', campo: 'telefone', valor: '(81) 98888-0000' }] }));
    expect(await screen.findByText('Pedido enviado. Aguarde a análise de quem cuida do Pecúlio.')).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Contato' })).queryByLabelText('Telefone')).toBeNull());
  });

  it('com outro pedido já aguardando, o aviso diz quantos campos esperam agora', async () => {
    const pedido = aguardando(campo('telefone', '(81) 91111-1111', 'contato'));
    api({ [PEDIR]: { status: 200, corpo: { ...pedido.aguardando, campos: [campo('telefone', '(81) 91111-1111', 'contato'), campo('emailPessoal', 'x@exemplo.test', 'contato')] } } }, pedido);
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    fireEvent.change(contato.getByLabelText('E-mail pessoal'), { target: { value: 'x@exemplo.test' } });
    await userEvent.click(contato.getByRole('button', { name: 'Pedir atualização' }));
    expect(await screen.findByText('Pedido atualizado: agora são 2 campos esperando a decisão.')).toBeInTheDocument();
  });

  it('o nome de guerra vai em maiúsculas, junto com o sexo e o nome completo, só o que mudou', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    const identificacao = await editar('Identificação');
    fireEvent.change(identificacao.getByLabelText('Nome de guerra'), { target: { value: 'andrade silva' } });
    await userEvent.selectOptions(identificacao.getByLabelText('Sexo'), 'F');
    expect(identificacao.getByText('2 mudanças para pedir')).toBeInTheDocument();
    await pedirEm('Identificação');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'identificacao', campo: 'nomeGuerra', valor: 'ANDRADE SILVA' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }] }));
  });

  it('apagar o e-mail pessoal limpa o campo (null)', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    await userEvent.clear((await editar('Contato')).getByLabelText('E-mail pessoal'));
    await pedirEm('Contato');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'contato', campo: 'emailPessoal', valor: null }] }));
  });

  // 6.238: o formulário tem noValidate; quem fala é o contrato (a mensagem do e-mail pessoal), e não o balão do navegador do type="email"
  it('e-mail pessoal malformado mostra a mensagem do contrato, e o formulário não deixa o navegador falar antes', async () => {
    const f = api();
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    const email = contato.getByLabelText('E-mail pessoal');
    expect(email.closest('form')).toHaveAttribute('novalidate');
    await userEvent.clear(email);
    await userEvent.type(email, 'fulano@');
    await pedirEm('Contato');
    expect(await screen.findByText('Use um e-mail válido.')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(chamadasA(f, PEDIR)).toBe(0);
  });

  it('telefone inválido mostra a mensagem no campo e o pedido não é enviado', async () => {
    const f = api();
    abrir('/minha-ficha');
    const telefone = (await editar('Contato')).getByLabelText('Telefone');
    await userEvent.clear(telefone);
    await userEvent.type(telefone, '8199668');
    await pedirEm('Contato');
    expect(await screen.findByText('Use o DDD e o número: 10 ou 11 dígitos.')).toBeInTheDocument();
    expect(telefone).toHaveAttribute('aria-invalid', 'true');
    expect(chamadasA(f, PEDIR)).toBe(0);
  });

  it('CPF e nascimento inválidos também ficam no campo, sem ir ao servidor; o endereço vai só com o que mudou', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    const pessoais = await editar('Dados pessoais');
    fireEvent.change(pessoais.getByLabelText('CPF'), { target: { value: '11111111111' } });
    fireEvent.change(pessoais.getByLabelText('Dia'), { target: { value: '31' } });
    fireEvent.change(pessoais.getByLabelText('Mês'), { target: { value: '2' } });
    await pedirEm('Dados pessoais');
    expect(await screen.findByText('CPF inválido: confira os 11 dígitos.')).toBeInTheDocument();
    expect(screen.getByText('Esse dia não existe nesse mês.')).toBeInTheDocument();
    expect(chamadasA(f, PEDIR)).toBe(0);
    fireEvent.change(pessoais.getByLabelText('CPF'), { target: { value: '52998224725' } });
    fireEvent.change(pessoais.getByLabelText('Dia'), { target: { value: '3' } });
    fireEvent.change(pessoais.getByLabelText('Mês'), { target: { value: '7' } });
    fireEvent.change(pessoais.getByLabelText('Cidade'), { target: { value: 'Olinda' } });
    await pedirEm('Dados pessoais');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'dados_pessoais', campo: 'endereco', valor: { cidade: 'Olinda' } }] }));
  });

  it('Habilitações: marcar uma categoria da CNH manda a lista em ordem; mostra a hierarquia', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    const hab = await editar('Habilitações');
    expect(hab.getByRole('checkbox', { name: 'No quadro de motoristas' })).toBeChecked();
    expect(hab.getByRole('checkbox', { name: 'D' })).toBeChecked();
    await userEvent.click(hab.getByRole('checkbox', { name: 'B' }));
    await pedirEm('Habilitações');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'habilitacoes', campo: 'cnh', valor: ['B', 'D'] }] }));
  });

  it('a recusa do servidor aparece no campo, e a seção continua aberta', async () => {
    api({ [PEDIR]: { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { emailPessoal: 'Este é um e-mail institucional: use outro, pessoal.' } } } });
    abrir('/minha-ficha');
    const contato = await editar('Contato');
    await userEvent.type(contato.getByLabelText('E-mail pessoal'), '1');
    await pedirEm('Contato');
    expect(await screen.findByText('Este é um e-mail institucional: use outro, pessoal.')).toBeInTheDocument();
    expect(contato.getByLabelText('E-mail pessoal')).toBeInTheDocument();
  });
});

describe('Minha ficha: o voluntariado PJES (6.272, item 210)', () => {
  it('o cartão Voluntariado mostra o Voluntário PJES com o Editar, e a Situação funcional não tem mais a linha', async () => {
    api();
    abrir('/minha-ficha');
    const v = await secao('Voluntariado');
    expect(v.getByText('Voluntário PJES').nextSibling).toHaveTextContent('Sim');
    expect(v.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    const funcional = within(await screen.findByRole('region', { name: 'Situação funcional' }));
    expect(funcional.queryByText('Voluntário PJES')).toBeNull();
  });

  // 6.295 (item 256): quem saiu do voluntariado mantém o processo de entrada na ficha, apagado, com "Saiu em [data]"
  it('quem saiu mostra "Não", o processo apagado e "Saiu em" com o dia', async () => {
    api({}, SEM_PEDIDO, { ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: '10/2026', voluntarioPjesSaiuEm: '2026-12-20' });
    abrir('/minha-ficha');
    const v = await secao('Voluntariado');
    const dd = v.getByText('Voluntário PJES').nextSibling as HTMLElement;
    expect(dd).toHaveTextContent('Não');
    const processo = dd.querySelector('[data-processo-do-voluntariado]') as HTMLElement;
    expect(processo).toHaveTextContent('Processo 10/2026');
    expect(processo).toHaveClass('text-apagado');
    expect(processo).toHaveTextContent('Saiu em 20/12/2026');
  });

  it('quem é voluntário mostra o processo normal, sem "Saiu em"', async () => {
    api({}, SEM_PEDIDO, { ...FICHA, voluntarioPjes: true, voluntarioPjesProcesso: '10/2026', voluntarioPjesSaiuEm: null });
    abrir('/minha-ficha');
    const v = await secao('Voluntariado');
    const processo = (v.getByText('Voluntário PJES').nextSibling as HTMLElement).querySelector('[data-processo-do-voluntariado]') as HTMLElement;
    expect(processo).toHaveTextContent('Processo 10/2026');
    expect(processo).not.toHaveClass('text-apagado');
    expect(processo).not.toHaveTextContent('Saiu em');
  });

  it('quem saiu antes de o dia ser gravado mostra o processo apagado, sem "Saiu em"; quem nunca foi voluntário mostra só "Não"', async () => {
    api({}, SEM_PEDIDO, { ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: '10/2026', voluntarioPjesSaiuEm: null });
    abrir('/minha-ficha');
    const antigo = (await secao('Voluntariado')).getByText('Voluntário PJES').nextSibling as HTMLElement;
    expect(antigo.querySelector('[data-processo-do-voluntariado]')).toHaveClass('text-apagado');
    expect(antigo).not.toHaveTextContent('Saiu em');
    cleanup();
    api({}, SEM_PEDIDO, { ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: null, voluntarioPjesSaiuEm: null });
    abrir('/minha-ficha');
    const nunca = (await secao('Voluntariado')).getByText('Voluntário PJES').nextSibling as HTMLElement;
    expect(nunca).toHaveTextContent('Não');
    expect(nunca.querySelector('[data-processo-do-voluntariado]')).toBeNull();
  });

  it('quem saiu e teve o processo apagado pela SP mostra só "Saiu em", como a ficha do Pecúlio', async () => {
    api({}, SEM_PEDIDO, { ...FICHA, voluntarioPjes: false, voluntarioPjesProcesso: null, voluntarioPjesSaiuEm: '2026-12-20' });
    abrir('/minha-ficha');
    const dd = (await secao('Voluntariado')).getByText('Voluntário PJES').nextSibling as HTMLElement;
    const linha = dd.querySelector('[data-processo-do-voluntariado]') as HTMLElement;
    expect(linha).toHaveTextContent('Saiu em 20/12/2026');
    expect(linha).not.toHaveTextContent('Processo');
  });

  it('Editar abre a escolha "Sou voluntário PJES" com a nota da SP; desmarcar e pedir manda só sim ou não', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    const v = await editar('Voluntariado');
    const caixa = v.getByRole('checkbox', { name: 'Sou voluntário PJES' });
    expect(caixa).toBeChecked();
    expect(v.getByText('A SP confere e preenche o número do processo.')).toBeInTheDocument();
    await userEvent.click(caixa);
    await pedirEm('Voluntariado');
    await waitFor(() => expect(corpoEnviado(f, PEDIR)).toEqual({ campos: [{ secao: 'voluntariado', campo: 'voluntarioPjes', valor: false }] }));
  });

  it('sem mudança, o Pedir atualização não manda nada', async () => {
    const f = api({ [PEDIR]: { status: 201, corpo: ENVIADO } });
    abrir('/minha-ficha');
    await editar('Voluntariado');
    expect((await secao('Voluntariado')).getByRole('button', { name: 'Pedir atualização' })).toBeDisabled();
    expect(chamadasA(f, PEDIR)).toBe(0);
  });

  it('o pedido pendente aparece no cartão: o valor pedido no lugar, com o selo Aguardando', async () => {
    api({}, aguardando(campo('voluntarioPjes', false, 'voluntariado', { atual: true, noPedido: true })));
    abrir('/minha-ficha');
    const v = await secao('Voluntariado');
    expect(v.getByText('Voluntário PJES').nextSibling).toHaveTextContent('Não');
    expect(v.getByText('Aguardando')).toBeInTheDocument();
  });

  it('a unidade que não liberou a seção mostra só a leitura, sem Editar', async () => {
    api({}, { ...SEM_PEDIDO, secoesEditaveis: TODAS.filter((s) => s !== 'voluntariado') });
    abrir('/minha-ficha');
    const v = await secao('Voluntariado');
    expect(v.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(v.getByText('Só consulta')).toBeInTheDocument();
  });
});

describe('Minha ficha: o valor pedido no lugar, com o selo (6.127, 3C)', () => {
  it('"Aguardando": o valor pedido fica no lugar e o selo abre o "Valor atual"', async () => {
    api({}, aguardando(campo('telefone', '(81) 91111-1111', 'contato')));
    abrir('/minha-ficha');
    const contato = await secao('Contato');
    expect(contato.getByText('Telefone').nextSibling).toHaveTextContent('(81) 91111-1111');
    expect(contato.queryByText('(81) 99999-0001')).toBeNull();
    const selo = contato.getByRole('button', { name: /Aguardando/ });
    expect(selo).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(selo);
    expect(await screen.findByText('Valor atual: (81) 99999-0001.')).toBeInTheDocument();
    expect(selo).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Valor atual: (81) 99999-0001.')).toBeNull());
    expect(selo).toHaveFocus();
  });

  it('Final (Importante 3): ao abrir o selo, o foco vai para a janelinha (o leitor de tela lê o valor atual e o motivo da recusa); Esc devolve o foco ao selo', async () => {
    api({}, concluido(campo('sexo', 'F', 'identificacao', { situacao: 'recusado', decididoEm: '2026-12-05', motivo: 'Confira no boletim.' })));
    abrir('/minha-ficha');
    const selo = (await secao('Identificação')).getByRole('button', { name: /Recusado em 05\/12/ });
    await userEvent.click(selo);
    const janelinha = await screen.findByRole('dialog', { name: 'Detalhes de Sexo' });
    expect(janelinha).toHaveTextContent('Você pediu Feminino. Motivo: Confira no boletim.');
    await waitFor(() => expect(janelinha).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(selo).toHaveFocus());
  });

  it('sem registro: o "Valor atual" diz "sem registro"', async () => {
    api({}, aguardando(campo('rgFuncional', '12345', 'dados_pessoais')));
    abrir('/minha-ficha');
    await userEvent.click((await secao('Dados pessoais')).getByRole('button', { name: /Aguardando/ }));
    expect(await screen.findByText('Valor atual: sem registro.')).toBeInTheDocument();
  });

  it('"Em análise por 2º SGT QUIRINO desde 04/12": quem analisa e desde quando, no selo, com o valor atual ao tocar', async () => {
    api({}, aguardando(campo('cnh', ['D'], 'habilitacoes', { emAnalise: { por: '2º SGT QUIRINO', desde: '2026-12-04' } })));
    abrir('/minha-ficha');
    const hab = await secao('Habilitações');
    await userEvent.click(hab.getByRole('button', { name: 'Em análise por 2º SGT QUIRINO desde 04/12' }));
    expect(await screen.findByText('Valor atual: D (e C e B pela hierarquia).')).toBeInTheDocument();
  });

  it('"Aprovado em 05/12": o selo abre o "Valor antigo" e diz que o novo já vale', async () => {
    api({}, concluido(campo('telefone', '(81) 99999-0001', 'contato', { situacao: 'aprovado', decididoEm: '2026-12-05', noPedido: '(81) 90000-0000' })));
    abrir('/minha-ficha');
    await userEvent.click((await secao('Contato')).getByRole('button', { name: /Aprovado em 05\/12/ }));
    expect(await screen.findByText('Valor antigo: (81) 90000-0000. O novo já vale.')).toBeInTheDocument();
  });

  it('"Recusado em 05/12": o valor registrado volta, e o selo abre o que foi pedido e o motivo', async () => {
    api({}, concluido(campo('sexo', 'F', 'identificacao', { situacao: 'recusado', decididoEm: '2026-12-05', motivo: 'Confira no boletim.' })));
    abrir('/minha-ficha');
    const identificacao = await secao('Identificação');
    expect(identificacao.getByText('Sexo').nextSibling).toHaveTextContent('Masculino');
    await userEvent.click(identificacao.getByRole('button', { name: /Recusado em 05\/12/ }));
    expect(await screen.findByText('Você pediu Feminino. Motivo: Confira no boletim.')).toBeInTheDocument();
  });

  it('os textos de antes não aparecem mais: "Aguardando a análise", "Vale até a análise", "Antes" e "Pedido aguardando análise."', async () => {
    api({}, aguardando(campo('telefone', '(81) 91111-1111', 'contato'), campo('sexo', 'F', 'identificacao', { situacao: 'aprovado', decididoEm: '2026-12-04', noPedido: null })));
    abrir('/minha-ficha');
    await userEvent.click((await secao('Contato')).getByRole('button', { name: /Aguardando/ }));
    expect(screen.queryByText(/Aguardando a análise/)).toBeNull();
    expect(screen.queryByText(/Vale até a análise/)).toBeNull();
    expect(screen.queryByText('Antes')).toBeNull();
    expect(screen.queryByText('Pedido aguardando análise.')).toBeNull();
  });

  it('"Ciente" em cada campo decidido: chama a API daquele campo, e o campo volta a mostrar só o valor que vale', async () => {
    let dado = false;
    const base = concluido(campo('telefone', '(81) 99999-0001', 'contato', { situacao: 'aprovado', decididoEm: '2026-12-05' }), campo('sexo', 'F', 'identificacao', { situacao: 'recusado', decididoEm: '2026-12-05', motivo: 'Sem boletim.' }));
    const f = api({ 'POST /api/eu/ficha/pedido/campos/c-telefone/ciente': { status: 204 } }, base);
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const metodo = (init?.method ?? 'GET').toUpperCase();
      if (metodo === 'POST' && url.includes('/c-telefone/ciente')) dado = true;
      if (dado && metodo === 'GET' && new URL(url, 'http://localhost').pathname === '/api/eu/ficha/pedido') {
        const depois: MeuPedidoDaFicha = { ...base, ultimo: { ...base.ultimo!, campos: [{ ...base.ultimo!.campos[0]!, cienteEm: '2026-12-06' }, base.ultimo!.campos[1]!] } };
        return new Response(JSON.stringify(depois), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(entrada, init);
    });
    abrir('/minha-ficha');
    const contato = await secao('Contato');
    await userEvent.click(contato.getByRole('button', { name: 'Ciente: Telefone aprovado' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/eu/ficha/pedido/campos/c-telefone/ciente')).toBe(1));
    await waitFor(() => expect(contato.queryByRole('button', { name: /Aprovado em/ })).toBeNull());
    expect(contato.queryByRole('button', { name: 'Ciente: Telefone aprovado' })).toBeNull();
    expect(contato.getByText('Telefone').nextSibling).toHaveTextContent('(81) 99999-0001');
    // o outro campo decidido ainda pede o ciente dele
    expect((await secao('Identificação')).getByRole('button', { name: 'Ciente: Sexo recusado' })).toBeInTheDocument();
  });

  it('um campo decidido com ciente não mostra mais a marca: só o valor da ficha, e sem aviso no alto', async () => {
    api({}, { ...concluido(campo('telefone', '(81) 99999-0001', 'contato', { situacao: 'aprovado', decididoEm: '2026-12-05', cienteEm: '2026-12-06' })), analisadoNaoVisto: false });
    abrir('/minha-ficha');
    const contato = await secao('Contato');
    expect(contato.getByText('Telefone').nextSibling).toHaveTextContent('(81) 99999-0001');
    expect(contato.queryByRole('button', { name: /Aprovado/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Seu pedido' })).toBeNull();
  });
});

describe('Minha ficha: o aviso do pedido, no alto', () => {
  it('resume o pedido que espera (quantos campos, em que estado) e cada campo é um atalho para o lugar dele', async () => {
    api({}, aguardando(
      campo('nomeCompleto', 'João da Silva Andrade Filho', 'identificacao', { situacao: 'aprovado', decididoEm: '2026-12-04' }),
      campo('telefone', '(81) 91111-1111', 'contato', { emAnalise: { por: '2º SGT QUIRINO', desde: '2026-12-04' } }),
      campo('emailPessoal', 'novo@exemplo.test', 'contato'),
      campo('cnh', ['D'], 'habilitacoes', { emAnalise: { por: 'CB SOUZA', desde: '2026-12-05' } }),
    ));
    abrir('/minha-ficha');
    const aviso = within(await screen.findByRole('region', { name: 'Seu pedido' }));
    expect(aviso.getByRole('heading', { name: 'Seu pedido de 03/12: 4 campos' })).toBeInTheDocument();
    expect(aviso.getByText(/1 aguardando, 2 em análise e 1 aprovado\./)).toBeInTheDocument();
    expect(aviso.getByText(/Marque "Ciente" em cada campo decidido para tirar a marca\./)).toBeInTheDocument();
    expect(aviso.getAllByRole('button')).toHaveLength(4);
    expect(aviso.getByRole('button', { name: 'Telefone, em análise' })).toBeInTheDocument();
  });

  it('com o pedido todo analisado, diz quando foi analisado e leva ao motivo da recusa', async () => {
    api({}, concluido(campo('telefone', '(81) 99999-0001', 'contato', { situacao: 'aprovado', decididoEm: '2026-12-05' }), campo('sexo', 'F', 'identificacao', { situacao: 'recusado', decididoEm: '2026-12-05', motivo: 'Sem boletim.' })));
    abrir('/minha-ficha');
    const aviso = within(await screen.findByRole('region', { name: 'Seu pedido' }));
    expect(aviso.getByRole('heading', { name: 'Seu pedido de 03/12 foi analisado em 05/12' })).toBeInTheDocument();
    expect(aviso.getByText(/1 aprovado e 1 recusado\. O motivo da recusa está no campo\./)).toBeInTheDocument();
  });

  it('sem pedido nenhum, não há aviso', async () => {
    api();
    abrir('/minha-ficha');
    await secao('Identificação');
    expect(screen.queryByRole('region', { name: 'Seu pedido' })).toBeNull();
  });

  it('abrir a ficha NÃO marca nada como visto (o aviso só sai com o último "Ciente"): nenhuma chamada de "visto"', async () => {
    const f = api({}, concluido(campo('sexo', 'F', 'identificacao', { situacao: 'aprovado', decididoEm: '2026-12-05' })));
    abrir('/minha-ficha');
    await screen.findByRole('region', { name: 'Seu pedido' });
    await new Promise((r) => setTimeout(r, 50));
    expect(chamadasA(f, 'POST /api/eu/ficha/pedido/visto')).toBe(0);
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
