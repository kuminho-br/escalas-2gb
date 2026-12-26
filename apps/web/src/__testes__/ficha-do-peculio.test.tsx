import type { CampoDoPedido, FichaMilitar, PedidoNaFicha } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado } from './apoio';
import { apiDaFicha, FICHA, SEM_PEDIDO } from './apoio-ficha';

// 6.130, Task 3: a ficha do militar no estilo da Minha ficha. Dados fictícios.
const campo = (c: Partial<CampoDoPedido> & Pick<CampoDoPedido, 'id' | 'secao' | 'campo' | 'pedido' | 'atual'>): CampoDoPedido => ({ noPedido: c.atual, situacao: 'pendente', motivo: null, decididoEm: null, emAnalise: null, cienteEm: null, ...c });
const PEDIDO: PedidoNaFicha = {
  pedido: {
    id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-03', concluidoEm: null,
    campos: [
      campo({ id: 'c-nome', secao: 'identificacao', campo: 'nomeCompleto', pedido: 'Rafael Alencar Moreira Filho', atual: 'Rafael Alencar Moreira' }),
      campo({ id: 'c-tel', secao: 'contato', campo: 'telefone', pedido: '(81) 99123-4567', atual: '(81) 98765-4321', emAnalise: { por: 'SD OUTRO', desde: '2026-12-04' } }),
      campo({ id: 'c-mot', secao: 'habilitacoes', campo: 'motorista', pedido: false, atual: true, emAnalise: { por: 'SD ANDRADE', desde: '2026-12-05' } }),
    ],
  },
  podeDecidir: { identificacao: true, contato: true, dados_pessoais: true, habilitacoes: true, voluntariado: true },
};

const api = (extra: Parameters<typeof apiDaFicha>[0] = {}, ficha: FichaMilitar = FICHA, pedido: PedidoNaFicha = SEM_PEDIDO) => apiDaFicha(extra, ficha, { ...pedido });
const cartao = async (nome: string) => within(await screen.findByRole('region', { name: nome }));
async function editar(secao: string) {
  await userEvent.click((await cartao(secao)).getByRole('button', { name: 'Editar' }));
}

beforeEach(() => {
  // o jsdom não rola nem mede: o atalho do sumário e o do aviso só pedem que a tela role
  Element.prototype.scrollIntoView = vi.fn();
});

describe('a ficha do Pecúlio no estilo da Minha ficha (6.130)', () => {
  it('sumário lateral em tela larga', async () => {
    api();
    abrir('/peculio/militar/m1');
    const sumario = within(await screen.findByRole('navigation', { name: 'Seções da ficha' }));
    // uma entrada por seção, na ordem da ficha; o Pecúlio traz Dados pessoais e Comportamento
    expect(sumario.getAllByRole('link').map((a) => a.textContent)).toEqual(['Identificação', 'Contato', 'Dados pessoais', 'Habilitações', 'Voluntariado', 'Histórico funcional', 'Comportamento', 'Afastamentos', 'Acesso ao sistema']);
    // em tela larga (900 px de ficha ou mais) o sumário é uma coluna fixa ao lado das seções, e abaixo disso uma fileira de etiquetas
    const nav = screen.getByRole('navigation', { name: 'Seções da ficha' });
    expect(nav).toHaveClass('@min-[900px]:sticky');
    expect(nav.parentElement).toHaveClass('@min-[900px]:grid-cols-[200px_minmax(0,1fr)]');
    expect(document.querySelector('[data-ficha-nova]')).toHaveClass('@container');
    // clicar numa entrada leva à seção
    await userEvent.click(sumario.getByRole('link', { name: 'Contato' }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(document.getElementById('pf-sec-contato')).not.toBeNull();
  });

  it('a ficha abre para leitura, com o módulo e o "Voltar" no alto', async () => {
    api();
    abrir('/peculio/militar/m1');
    const alto = within(await screen.findByRole('navigation', { name: 'Onde você está' }));
    expect(alto.getByText('Pecúlio')).toBeInTheDocument();
    expect(alto.getByRole('link', { name: 'Pecúlio da 1ª SB' })).toHaveAttribute('href', '/peculio');
    // leitura: os dados aparecem, sem formulário
    const identificacao = await cartao('Identificação');
    expect(identificacao.getByText('Rafael Alencar Moreira')).toBeInTheDocument();
    expect(identificacao.getByText('Chefe de guarnição')).toBeInTheDocument();
    expect(identificacao.queryByLabelText('Nome completo')).toBeNull();
    expect((await cartao('Dados pessoais')).getByText('111.444.777-35')).toBeInTheDocument();
  });

  it('"Editar" libera só a seção, com Salvar e Cancelar, e grava direto', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/peculio/militar/m1');
    await editar('Contato');
    // só a seção aberta ganha o formulário; as outras ficam em leitura, com o "Editar" apagado (uma por vez)
    const telefone = await screen.findByLabelText('Telefone');
    expect(screen.queryByLabelText('Nome completo')).toBeNull();
    expect(within(await screen.findByRole('region', { name: 'Identificação' })).getByRole('button', { name: 'Editar' })).toBeDisabled();
    // "Cancelar" volta para leitura, sem gravar
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Telefone')).toBeNull();
    expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(0);
    expect(within(screen.getByRole('region', { name: 'Identificação' })).getByRole('button', { name: 'Editar' })).toBeEnabled();
    // abrir de novo, mudar e "Salvar contato": grava direto (sem pedido), avisa e volta para leitura
    await editar('Contato');
    fireEvent.change(await screen.findByLabelText('Telefone'), { target: { value: '81988881111' } });
    expect(telefone).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ telefone: '(81) 98888-1111' }));
    expect(await screen.findByText('Contato: salvo. Já vale na ficha.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByLabelText('Telefone')).toBeNull());
  });

  it('a seção sem poder mostra o cadeado com "Quem muda: …"', async () => {
    api({}, { ...FICHA, podeEditar: { peculio: false, escala: true } });
    abrir('/peculio/militar/m1');
    for (const secao of ['Identificação', 'Contato', 'Comportamento', 'Voluntariado']) {
      const c = await cartao(secao);
      expect(c.getByText('Quem muda: o Pecúlio'), secao).toBeInTheDocument();
      expect(c.queryByRole('button', { name: 'Editar' }), secao).toBeNull();
    }
    // as Habilitações são das Escalas e do Pecúlio: quem escala edita
    expect((await cartao('Habilitações')).getByRole('button', { name: 'Editar' })).toBeEnabled();
  });

  it('as Habilitações: quem cuida só do Pecúlio, quem cuida só das Escalas e quem não cuida de nenhuma', async () => {
    // item 144: o Pecúlio também muda motorista e CNH
    api({}, { ...FICHA, podeEditar: { peculio: true, escala: false } });
    abrir('/peculio/militar/m1');
    expect((await cartao('Habilitações')).getByRole('button', { name: 'Editar' })).toBeEnabled();
  });
});

describe('o pedido do militar no próprio campo (6.130)', () => {
  it('o pedido do militar aparece no próprio campo, com Aprovar, Recusar, Analisar, Assumir e Largar', async () => {
    const f = api({
      'POST /api/pedidos-da-ficha/campos/c-nome/aprovar': { status: 200, corpo: {} },
      'POST /api/pedidos-da-ficha/campos/c-nome/recusar': { status: 200, corpo: {} },
      'POST /api/pedidos-da-ficha/campos/c-nome/assumir': { status: 200, corpo: {} },
      'POST /api/pedidos-da-ficha/campos/c-tel/assumir': { status: 200, corpo: {} },
      'POST /api/pedidos-da-ficha/campos/c-mot/largar': { status: 200, corpo: {} },
    }, FICHA, PEDIDO);
    abrir('/peculio/militar/m1');
    // o aviso no alto: quantos campos, em que dia, quantos esperam e quantos estão em análise
    const aviso = within(await screen.findByRole('region', { name: 'Pedido do militar' }));
    expect(aviso.getByRole('heading', { name: 'O militar pediu atualização de 3 campos, em 03/12' })).toBeInTheDocument();
    expect(aviso.getByText(/1 aguardando e 2 em análise\. Aprove ou recuse em cada campo, ou na fila "Atualizações pedidas"\./)).toBeInTheDocument();
    // no campo: o que ele pediu, o estado e as ações; cada campo tem as suas
    const nome = within(document.querySelector('[data-pedido-no-campo="nomeCompleto"]') as HTMLElement);
    expect(nome.getByText('Rafael Alencar Moreira Filho')).toBeInTheDocument();
    expect(nome.getByText('Aguardando')).toBeInTheDocument();
    for (const acao of ['Aprovar o pedido de Nome completo', 'Recusar o pedido de Nome completo', 'Analisar o pedido de Nome completo']) expect(nome.getByRole('button', { name: acao })).toBeInTheDocument();
    const tel = within(document.querySelector('[data-pedido-no-campo="telefone"]') as HTMLElement);
    expect(tel.getByText('Em análise por SD OUTRO desde 04/12')).toBeInTheDocument();
    expect(tel.getByRole('button', { name: 'Assumir a análise de Telefone' })).toBeInTheDocument();
    const mot = within(document.querySelector('[data-pedido-no-campo="motorista"]') as HTMLElement);
    expect(mot.getByText('Em análise por você desde 05/12')).toBeInTheDocument();
    expect(mot.getByRole('button', { name: 'Largar a análise de No quadro de motoristas' })).toBeInTheDocument();
    // Aprovar: a decisão leva o valor que a tela mostrava
    await userEvent.click(nome.getByRole('button', { name: 'Aprovar o pedido de Nome completo' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c-nome/aprovar')).toEqual({ valor: 'Rafael Alencar Moreira Filho' }));
    // Assumir e Largar só marcam quem analisa
    await userEvent.click(tel.getByRole('button', { name: 'Assumir a análise de Telefone' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c-tel/assumir')).toBe(1));
    await userEvent.click(mot.getByRole('button', { name: 'Largar a análise de No quadro de motoristas' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c-mot/largar')).toBe(1));
  });

  it('Recusar pede o motivo (até 300 caracteres) e manda o motivo com o valor que a tela mostrava', async () => {
    const f = api({ 'POST /api/pedidos-da-ficha/campos/c-nome/recusar': { status: 200, corpo: {} } }, FICHA, PEDIDO);
    abrir('/peculio/militar/m1');
    const nome = within(await waitFor(() => {
      const el = document.querySelector('[data-pedido-no-campo="nomeCompleto"]');
      if (!el) throw new Error('sem pedido ainda');
      return el as HTMLElement;
    }));
    await userEvent.click(nome.getByRole('button', { name: 'Recusar o pedido de Nome completo' }));
    const motivo = nome.getByLabelText('Motivo da recusa de Nome completo');
    expect(motivo).toHaveAttribute('maxlength', '300');
    // sem motivo, não recusa
    await userEvent.click(nome.getByRole('button', { name: 'Confirmar recusa' }));
    expect(await nome.findByText('Diga o motivo da recusa.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c-nome/recusar')).toBe(0);
    await userEvent.type(motivo, 'Falta a certidão.');
    expect(nome.getByText('17 de 300')).toBeInTheDocument();
    await userEvent.click(nome.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c-nome/recusar')).toEqual({ motivo: 'Falta a certidão.', valor: 'Rafael Alencar Moreira Filho' }));
  });

  it('quem não decide vê "Quem cuida do Pecúlio decide."', async () => {
    api({}, FICHA, { ...PEDIDO, podeDecidir: { identificacao: false, contato: false, dados_pessoais: false, habilitacoes: false, voluntariado: false } });
    abrir('/peculio/militar/m1');
    const aviso = within(await screen.findByRole('region', { name: 'Pedido do militar' }));
    expect(aviso.getByText(/Quem cuida do Pecúlio decide cada campo\./)).toBeInTheDocument();
    const nome = within(document.querySelector('[data-pedido-no-campo="nomeCompleto"]') as HTMLElement);
    expect(nome.getByText('Quem cuida do Pecúlio decide.')).toBeInTheDocument();
    expect(nome.queryByRole('button', { name: /Aprovar/ })).toBeNull();
    expect(nome.queryByRole('button', { name: /Recusar/ })).toBeNull();
  });
});

describe('Habilitações: Escalas e Pecúlio (item 144)', () => {
  const SO_HABILITACOES: PedidoNaFicha = { pedido: PEDIDO.pedido, podeDecidir: { identificacao: false, contato: false, dados_pessoais: false, habilitacoes: true, voluntariado: false } };

  it('Habilitações: quem cuida das Escalas e quem cuida do Pecúlio editam e decidem o pedido', async () => {
    // quem só escala: edita as Habilitações e decide o pedido delas; o resto do pedido espera o Pecúlio
    const f = api({ 'POST /api/pedidos-da-ficha/campos/c-mot/aprovar': { status: 200, corpo: {} } }, { ...FICHA, podeEditar: { peculio: false, escala: true } }, SO_HABILITACOES);
    abrir('/peculio/militar/m1');
    expect((await cartao('Habilitações')).getByRole('button', { name: 'Editar' })).toBeEnabled();
    const mot = within(await waitFor(() => {
      const el = document.querySelector('[data-pedido-no-campo="motorista"]');
      if (!el) throw new Error('sem pedido ainda');
      return el as HTMLElement;
    }));
    expect(mot.getByRole('button', { name: 'Aprovar o pedido de No quadro de motoristas' })).toBeInTheDocument();
    expect(within(document.querySelector('[data-pedido-no-campo="nomeCompleto"]') as HTMLElement).getByText('Quem cuida do Pecúlio decide.')).toBeInTheDocument();
    await userEvent.click(mot.getByRole('button', { name: 'Aprovar o pedido de No quadro de motoristas' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c-mot/aprovar')).toEqual({ valor: false }));
  });

  it('a ficha das Escalas mostra só o pedido das Habilitações, e o aviso não manda para a fila do Pecúlio', async () => {
    api({}, FICHA, SO_HABILITACOES);
    abrir('/militares/m1');
    const aviso = within(await screen.findByRole('region', { name: 'Pedido do militar' }));
    expect(aviso.getByRole('heading', { name: 'O militar pediu atualização de 1 campo, em 03/12' })).toBeInTheDocument();
    expect(aviso.getByText(/Aprove ou recuse em cada campo\./)).toBeInTheDocument();
    expect(aviso.queryByText(/Atualizações pedidas/)).toBeNull();
    expect(document.querySelector('[data-pedido-no-campo="nomeCompleto"]')).toBeNull();
    expect(document.querySelector('[data-pedido-no-campo="motorista"]')).not.toBeNull();
  });
});

describe('o voluntário PJES pedido pelo militar (6.272)', () => {
  const COM_VOLUNTARIADO = (valor: boolean): PedidoNaFicha => ({
    pedido: { id: 'p2', situacao: 'aguardando', pedidoEm: '2026-12-03', concluidoEm: null, campos: [campo({ id: 'c-vol', secao: 'voluntariado', campo: 'voluntarioPjes', pedido: valor, atual: !valor, processoAtual: '2026.0418' })] },
    podeDecidir: { identificacao: true, contato: true, dados_pessoais: true, habilitacoes: true, voluntariado: true },
  });
  const ROTA = 'POST /api/pedidos-da-ficha/campos/c-vol/aprovar';
  const noCampo = async () => within(await waitFor(() => {
    const el = document.querySelector('[data-pedido-no-campo="voluntarioPjes"]');
    if (!el) throw new Error('sem pedido no campo');
    return el as HTMLElement;
  }));

  it('o pedido aparece na seção Voluntariado, e aprovar "sim" pede o número do processo, já preenchido', async () => {
    const f = api({ [ROTA]: { status: 200, corpo: {} } }, FICHA, COM_VOLUNTARIADO(true));
    abrir('/peculio/militar/m1');
    const pedido = await noCampo();
    expect(pedido.getByText('Sim')).toBeInTheDocument();
    await userEvent.click(pedido.getByRole('button', { name: 'Aprovar o pedido de Voluntário PJES' }));
    expect(chamadasA(f, ROTA)).toBe(0);
    expect(pedido.getByLabelText('Número do processo')).toHaveValue('2026.0418');
    await userEvent.click(pedido.getByRole('button', { name: 'Confirmar aprovação' }));
    await waitFor(() => expect(corpoEnviado(f, ROTA)).toEqual({ valor: true, processo: '2026.0418' }));
  });

  it('aprovar "não" decide direto, sem pedir processo', async () => {
    const f = api({ [ROTA]: { status: 200, corpo: {} } }, FICHA, COM_VOLUNTARIADO(false));
    abrir('/peculio/militar/m1');
    const pedido = await noCampo();
    await userEvent.click(pedido.getByRole('button', { name: 'Aprovar o pedido de Voluntário PJES' }));
    await waitFor(() => expect(corpoEnviado(f, ROTA)).toEqual({ valor: false }));
  });

  it('a recusa do servidor por falta de processo aparece no campo', async () => {
    api({ [ROTA]: { status: 400, corpo: { erro: 'Escreva o número do processo.', campos: { processo: 'Escreva o número do processo.' } } } }, FICHA, COM_VOLUNTARIADO(true));
    abrir('/peculio/militar/m1');
    const pedido = await noCampo();
    await userEvent.click(pedido.getByRole('button', { name: 'Aprovar o pedido de Voluntário PJES' }));
    await userEvent.clear(pedido.getByLabelText('Número do processo'));
    await userEvent.click(pedido.getByRole('button', { name: 'Confirmar aprovação' }));
    expect(await pedido.findByText('Escreva o número do processo.')).toBeInTheDocument();
  });
});
