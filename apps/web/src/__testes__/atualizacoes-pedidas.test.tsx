import type { PedidoNaFila, SecaoEditavelNaUnidade } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.116: a tela "Atualizações pedidas" do Pecúlio: os pedidos da ficha aguardando, o valor atual ao lado do pedido, aprovar e recusar com motivo, e as seções que o militar edita. Dados fictícios (D7).
const GESTOR_GB: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const FILA_ROTA = 'GET /api/unidades/u-gb/pedidos-da-ficha';
const SECOES_ROTA = 'GET /api/unidades/u-gb/secoes-editaveis';
const campo = (id: string, c: string, secao: string, atual: unknown, pedido: unknown, extra: Partial<PedidoNaFila['campos'][number]> = {}): PedidoNaFila['campos'][number] => ({
  id, secao: secao as never, campo: c, atual, pedido, noPedido: atual, situacao: 'pendente', motivo: null, decididoEm: null, ...extra,
});
const PEDIDO: PedidoNaFila = {
  id: 'p1', situacao: 'aguardando', pedidoEm: '2026-12-05', concluidoEm: null,
  militar: { id: 'm1', posto: 'SD', nomeGuerra: 'ANDRADE', matricula: '100001-1', lotacao: '1ª SB / 2º GB' },
  campos: [
    campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000'),
    campo('c2', 'nascimento', 'dados_pessoais', { dia: 3, mes: 7, ano: null }, { dia: 4, mes: 7, ano: 1990 }),
    campo('c3', 'cnh', 'habilitacoes', ['D'], ['B', 'D']),
  ],
};
const SECOES: SecaoEditavelNaUnidade[] = [
  { secao: 'identificacao', editavel: true, origem: 'padrao', deUnidade: null },
  { secao: 'contato', editavel: false, origem: 'herdada', deUnidade: 'DInter/1' },
  { secao: 'dados_pessoais', editavel: true, origem: 'propria', deUnidade: null },
  { secao: 'habilitacoes', editavel: true, origem: 'padrao', deUnidade: null },
];

function api(fila: PedidoNaFila[] = [PEDIDO], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, [FILA_ROTA]: { status: 200, corpo: fila }, [SECOES_ROTA]: { status: 200, corpo: SECOES }, ...extra });
}
const pedido = async (quem = 'SD ANDRADE') => within(await screen.findByRole('region', { name: `Pedido de ${quem}` }));

afterEach(cleanup);

describe('a fila de pedidos', () => {
  it('mostra quem pediu (posto, nome, matrícula, lotação, dia) e, em cada campo, o valor atual e o pedido lado a lado', async () => {
    api();
    abrir('/peculio/atualizacoes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Atualizações pedidas' })).toBeInTheDocument();
    const p = await pedido();
    expect(p.getByRole('heading', { name: 'SD ANDRADE' })).toBeInTheDocument();
    expect(p.getByText('100001-1 · 1ª SB / 2º GB · pedido em 05/12')).toBeInTheDocument();
    const lista = within(p.getByRole('list'));
    const telefone = within(lista.getByText('Telefone').closest('li')!);
    expect(telefone.getByText('Atual').nextSibling).toHaveTextContent('(81) 90000-0001');
    expect(telefone.getByText('Pedido').nextSibling).toHaveTextContent('(81) 98888-0000');
    // o nascimento e a CNH como a ficha os escreve
    const nascimento = within(lista.getByText('Nascimento').closest('li')!);
    expect(nascimento.getByText('Atual').nextSibling).toHaveTextContent('03/07');
    expect(nascimento.getByText('Pedido').nextSibling).toHaveTextContent('04/07/1990');
    expect(within(lista.getByText('CNH').closest('li')!).getByText('Pedido').nextSibling).toHaveTextContent('B, D');
  });

  it('sem pedido aguardando, a tela diz que não há', async () => {
    api([]);
    abrir('/peculio/atualizacoes');
    expect(await screen.findByText('Nenhum pedido aguardando.')).toBeInTheDocument();
  });

  it('"Aprovar" decide o campo na hora e a fila é lida de novo (o campo decidido aparece como "Aprovado")', async () => {
    const decidido = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { situacao: 'aprovado', decididoEm: '2026-12-06' }), ...PEDIDO.campos.slice(1)] };
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/aprovar': { status: 200, corpo: decidido } });
    // depois da decisão, o servidor devolve a fila com o campo decidido
    const padrao = f.getMockImplementation()!;
    let aprovou = false;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if ((init?.method ?? 'GET') === 'POST' && url.includes('/aprovar')) aprovou = true;
      if (aprovou && (init?.method ?? 'GET') === 'GET' && url.includes('/pedidos-da-ficha')) return new Response(JSON.stringify([decidido]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Telefone de ANDRADE' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/aprovar')).toBe(1));
    // a decisão leva o valor que a tela mostrava (o servidor recusa se o militar mudou o pedido)
    expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c1/aprovar')).toEqual({ valor: '(81) 98888-0000' });
    expect(await p.findByText('Aprovado')).toBeInTheDocument();
    expect(p.getAllByRole('button', { name: /^Aprovar / })).toHaveLength(2);
  });

  it('"Recusar" pede o motivo, que é obrigatório: sem ele, a frase no campo e nada é enviado; com ele, vai o motivo', async () => {
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/recusar': { status: 200, corpo: PEDIDO } });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Recusar Telefone de ANDRADE' }));
    await userEvent.click(p.getByRole('button', { name: 'Confirmar recusa' }));
    expect(await p.findByText('Diga o motivo da recusa.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/recusar')).toBe(0);
    await userEvent.type(p.getByLabelText('Motivo da recusa de Telefone (de ANDRADE)'), 'Número errado.');
    await userEvent.click(p.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c1/recusar')).toEqual({ motivo: 'Número errado.', valor: '(81) 98888-0000' }));
  });

  it('"Voltar" desfaz a recusa sem enviar nada', async () => {
    const f = api();
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Recusar Telefone de ANDRADE' }));
    await userEvent.click(p.getByRole('button', { name: 'Voltar' }));
    expect(p.getByRole('button', { name: 'Aprovar Telefone de ANDRADE' })).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/recusar')).toBe(0);
  });

  it('o campo já decidido mostra como ficou: "Recusado: motivo"; o servidor que não aceita o valor aparece no campo, e o campo segue pendente', async () => {
    const recusado = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', 'a', 'b', { situacao: 'recusado', motivo: 'Sem documento.' }), campo('c2', 'cpf', 'dados_pessoais', null, '52998224725')] };
    api([recusado], { 'POST /api/pedidos-da-ficha/campos/c2/aprovar': { status: 409, corpo: { erro: 'Este CPF já é de BARRETO.' } } });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    expect(p.getByText('Recusado: Sem documento.')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar CPF de ANDRADE' }));
    expect(await p.findByRole('alert')).toHaveTextContent('Este CPF já é de BARRETO.');
    expect(p.getByRole('button', { name: 'Aprovar CPF de ANDRADE' })).toBeEnabled();
  });
});

describe('as seções que o militar edita', () => {
  const secao = async () => within(await screen.findByRole('region', { name: 'Seções que o militar edita' }));

  it('lista as quatro seções, marcadas ou não, com de onde vem a regra', async () => {
    api();
    abrir('/peculio/atualizacoes');
    const s = await secao();
    expect(await s.findByRole('checkbox', { name: /Identificação/ })).toBeChecked();
    expect(s.getByRole('checkbox', { name: /Contato/ })).not.toBeChecked();
    expect(s.getByRole('checkbox', { name: /Dados pessoais/ })).toBeChecked();
    expect(s.getByRole('checkbox', { name: /Habilitações/ })).toBeChecked();
    expect(s.getByText('definido em DInter/1')).toBeInTheDocument();
    expect(s.getByText('definido nesta unidade')).toBeInTheDocument();
    expect(s.getAllByText('padrão do sistema')).toHaveLength(2);
  });

  it('marcar e desmarcar uma seção manda a escolha para a unidade e mostra o que o servidor devolveu', async () => {
    const nova = SECOES.map((x) => (x.secao === 'contato' ? { ...x, editavel: true, origem: 'propria' as const, deUnidade: null } : x));
    const f = api([], { 'PUT /api/unidades/u-gb/secoes-editaveis': { status: 200, corpo: nova } });
    abrir('/peculio/atualizacoes');
    const s = await secao();
    await userEvent.click(await s.findByRole('checkbox', { name: /Contato/ }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-gb/secoes-editaveis')).toEqual({ secao: 'contato', editavel: true }));
    await waitFor(() => expect(s.getByRole('checkbox', { name: /Contato/ })).toBeChecked());
    expect(s.getAllByText('definido nesta unidade')).toHaveLength(2);
  });

  it('a recusa do servidor ao marcar aparece na tela', async () => {
    api([], { 'PUT /api/unidades/u-gb/secoes-editaveis': { status: 403, corpo: { erro: 'Você não cuida do Pecúlio deste militar.' } } });
    abrir('/peculio/atualizacoes');
    const s = await secao();
    await userEvent.click(await s.findByRole('checkbox', { name: /Identificação/ }));
    expect(await s.findByRole('alert')).toHaveTextContent('Você não cuida do Pecúlio deste militar.');
  });
});

describe('o caminho até a tela', () => {
  it('quem cuida do Pecúlio vê "Atualizações pedidas" no trilho do Pecúlio; a aba diz o nome da tela', async () => {
    api();
    abrir('/peculio/atualizacoes');
    await screen.findByRole('heading', { level: 1, name: 'Atualizações pedidas' });
    const trilho = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(trilho).getByRole('link', { name: 'Atualizações pedidas' })).toHaveAttribute('aria-current', 'page');
    expect(document.title).toContain('Atualizações pedidas');
  });

  it('quem não cuida do Pecúlio não tem o item no trilho do Pecúlio', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, papeis: [], assuntos: [] } }, 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [] } });
    abrir('/peculio/pesquisar');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(trilho).queryByRole('link', { name: 'Atualizações pedidas' })).toBeNull();
  });
});
