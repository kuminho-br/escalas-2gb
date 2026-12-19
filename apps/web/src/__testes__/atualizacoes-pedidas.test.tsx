import type { PedidoNaFila, SecaoEditavelNaUnidade } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.116 e 6.127: a tela "Atualizações pedidas" do Pecúlio: cada campo pedido é um item, agrupado por militar e por seção, com o valor registrado ao lado do pedido; aprovar, recusar, assumir e largar a análise valem por campo
// ("Em análise por … desde …" é só um sinal para o setor, sem trava); e as seções que o militar edita. Dados fictícios (D7).
const GESTOR_GB: EuDaApi = {
  ...EU_EXEMPLO,
  militar: { matricula: '100900-0', postoGrad: '2º SGT', nomeGuerra: 'QUIRINO' },
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const FILA_ROTA = 'GET /api/unidades/u-gb/pedidos-da-ficha';
const SECOES_ROTA = 'GET /api/unidades/u-gb/secoes-editaveis';
const campo = (id: string, c: string, secao: string, atual: unknown, pedido: unknown, extra: Partial<PedidoNaFila['campos'][number]> = {}): PedidoNaFila['campos'][number] => ({
  id, secao: secao as never, campo: c, atual, pedido, noPedido: atual, situacao: 'pendente', motivo: null, decididoEm: null, emAnalise: null, cienteEm: null, ...extra,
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
const OUTRO: PedidoNaFila = {
  id: 'p2', situacao: 'aguardando', pedidoEm: '2026-12-04', concluidoEm: null,
  militar: { id: 'm2', posto: 'CB', nomeGuerra: 'FALCÃO', matricula: '100002-2', lotacao: '2ª SB / 2º GB' },
  campos: [campo('c4', 'emailPessoal', 'contato', null, 'falcao@exemplo.test'), campo('c5', 'sexo', 'identificacao', null, 'M', { situacao: 'aprovado', decididoEm: '2026-12-03' })],
};
const SECOES: SecaoEditavelNaUnidade[] = [
  { secao: 'identificacao', editavel: true, origem: 'padrao', deUnidade: null },
  { secao: 'contato', editavel: false, origem: 'herdada', deUnidade: 'DInter/1' },
  { secao: 'dados_pessoais', editavel: true, origem: 'propria', deUnidade: null },
  { secao: 'habilitacoes', editavel: true, origem: 'padrao', deUnidade: null },
  { secao: 'voluntariado', editavel: true, origem: 'padrao', deUnidade: null },
];
const EU_ANALISA = { por: '2º SGT QUIRINO', desde: '2026-12-06' };
const OUTRA_PESSOA = { por: 'CB SOUZA', desde: '2026-12-05' };

function api(fila: PedidoNaFila[] = [PEDIDO], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, [FILA_ROTA]: { status: 200, corpo: fila }, [SECOES_ROTA]: { status: 200, corpo: SECOES }, ...extra });
}
/** A fila passa a devolver `depois` assim que a chamada de `quando` acontece (POST cujo caminho contém o texto). */
function filaMuda(f: ReturnType<typeof simularApi>, quando: string, depois: PedidoNaFila[]) {
  const padrao = f.getMockImplementation()!;
  let aconteceu = false;
  f.mockImplementation(async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if ((init?.method ?? 'GET') === 'POST' && url.includes(quando)) aconteceu = true;
    if (aconteceu && (init?.method ?? 'GET') === 'GET' && url.includes('/pedidos-da-ficha')) return new Response(JSON.stringify(depois), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return padrao(entrada, init);
  });
}
const pedido = async (quem = 'SD ANDRADE') => within(await screen.findByRole('region', { name: `Pedido de ${quem}` }));
/** O item de um campo (a linha com o nome dele) dentro do pedido. */
const item = (p: ReturnType<typeof within>, nome: string) => within(p.getByText(nome, { selector: 'p' }).closest('li')!);

afterEach(cleanup);

describe('a fila de pedidos (6.127: cada campo é um item)', () => {
  it('cada campo pedido é um item, agrupado por militar e, dentro dele, por seção; o militar mostra quem é, a matrícula, a lotação e o dia', async () => {
    api([PEDIDO, OUTRO]);
    abrir('/peculio/atualizacoes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Atualizações pedidas' })).toBeInTheDocument();
    const p = await pedido();
    expect(p.getByRole('heading', { name: 'SD ANDRADE' })).toBeInTheDocument();
    expect(p.getByText('Matrícula 100001-1. 1ª SB / 2º GB. Pedido em 05/12.')).toBeInTheDocument();
    // as seções, na ordem do pedido, cada uma com os campos dela
    expect(p.getAllByRole('heading', { level: 5 }).map((h) => h.textContent)).toEqual(['Contato', 'Dados pessoais', 'Habilitações']);
    expect(p.getAllByRole('listitem')).toHaveLength(3);
    // o outro militar é outro quadro, com os campos dele
    const o = await pedido('CB FALCÃO');
    expect(o.getAllByRole('heading', { level: 5 }).map((h) => h.textContent)).toEqual(['Identificação', 'Contato']);
    expect(o.getAllByRole('listitem')).toHaveLength(2);
  });

  it('cada campo mostra o valor registrado ao lado do pedido, como a ficha os escreve (nascimento, CNH com a hierarquia, sem registro)', async () => {
    api([PEDIDO, OUTRO]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    const tel = item(p, 'Telefone');
    expect(tel.getByText('Registrado').nextSibling).toHaveTextContent('(81) 90000-0001');
    expect(tel.getByText('Pedido').nextSibling).toHaveTextContent('(81) 98888-0000');
    expect(item(p, 'Nascimento').getByText('Registrado').nextSibling).toHaveTextContent('03/07');
    expect(item(p, 'Nascimento').getByText('Pedido').nextSibling).toHaveTextContent('04/07/1990');
    expect(item(p, 'CNH').getByText('Registrado').nextSibling).toHaveTextContent('D (e C e B pela hierarquia)');
    expect(item(p, 'CNH').getByText('Pedido').nextSibling).toHaveTextContent('B, D (e C pela hierarquia)');
    const o = await pedido('CB FALCÃO');
    expect(item(o, 'E-mail pessoal').getByText('Registrado').nextSibling).toHaveTextContent('Sem registro');
  });

  it('sem pedido aguardando, a tela diz que não há', async () => {
    api([]);
    abrir('/peculio/atualizacoes');
    expect(await screen.findByText('Nenhum pedido aguardando.')).toBeInTheDocument();
  });

  it('"Aprovar" decide o campo na hora e a fila é lida de novo (o campo decidido aparece como "Aprovado em dd/mm. Já vale.")', async () => {
    const decidido = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { situacao: 'aprovado', decididoEm: '2026-12-06' }), ...PEDIDO.campos.slice(1)] };
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/aprovar': { status: 200, corpo: decidido } });
    filaMuda(f, '/aprovar', [decidido]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Telefone de ANDRADE' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/aprovar')).toBe(1));
    // a decisão leva o valor que a tela mostrava (o servidor recusa se o militar mudou o pedido)
    expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c1/aprovar')).toEqual({ valor: '(81) 98888-0000' });
    expect(await p.findByText('Aprovado em 06/12. Já vale.')).toBeInTheDocument();
    expect(p.getAllByRole('button', { name: /^Aprovar / })).toHaveLength(2);
    expect(await screen.findByText('Telefone de ANDRADE aprovado. Já vale na ficha.')).toBeInTheDocument();
  });

  it('"Recusar" pede o motivo, que é obrigatório: sem ele, a frase no campo e nada é enviado; com ele, vai o motivo', async () => {
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/recusar': { status: 200, corpo: PEDIDO } });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Recusar Telefone de ANDRADE' }));
    expect(p.getByText('0 de 300')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Confirmar recusa' }));
    expect(await p.findByText('Diga o motivo da recusa.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/recusar')).toBe(0);
    await userEvent.type(p.getByLabelText('Motivo da recusa de Telefone (de ANDRADE)'), 'Número errado.');
    expect(p.getByText('14 de 300')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/pedidos-da-ficha/campos/c1/recusar')).toEqual({ motivo: 'Número errado.', valor: '(81) 98888-0000' }));
    expect(await screen.findByText('Telefone de ANDRADE recusado. O militar vê o motivo na ficha.')).toBeInTheDocument();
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

  it('o campo já decidido mostra como ficou ("Recusado em dd/mm" e o motivo); o servidor que não aceita o valor aparece no campo, e o campo segue pendente', async () => {
    const recusado = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', 'a', 'b', { situacao: 'recusado', motivo: 'Sem documento.', decididoEm: '2026-12-04' }), campo('c2', 'cpf', 'dados_pessoais', null, '52998224725')] };
    api([recusado], { 'POST /api/pedidos-da-ficha/campos/c2/aprovar': { status: 409, corpo: { erro: 'Este CPF já é de BARRETO.' } } });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    expect(item(p, 'Telefone').getByText('Recusado em 04/12')).toBeInTheDocument();
    expect(item(p, 'Telefone').getByText('Motivo: Sem documento.')).toBeInTheDocument();
    expect(item(p, 'Telefone').queryByRole('button', { name: /^Aprovar / })).toBeNull();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar CPF de ANDRADE' }));
    expect(await p.findByRole('alert')).toHaveTextContent('Este CPF já é de BARRETO.');
    expect(p.getByRole('button', { name: 'Aprovar CPF de ANDRADE' })).toBeEnabled();
  });

  it('o 409 relê a fila: se o militar mudou o pedido enquanto a pessoa olhava, a frase aparece e a fila vem com o valor novo', async () => {
    const mudado = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 97777-1111'), ...PEDIDO.campos.slice(1)] };
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/aprovar': { status: 409, corpo: { erro: 'O militar mudou o pedido. Confira o valor novo e decida de novo.' } } });
    // depois do 409, a fila volta com o valor novo
    filaMuda(f, '/aprovar', [mudado]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    const leituras = () => chamadasA(f, FILA_ROTA);
    const antes = leituras();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Telefone de ANDRADE' }));
    expect(await p.findByRole('alert')).toHaveTextContent('O militar mudou o pedido. Confira o valor novo e decida de novo.');
    await waitFor(() => expect(leituras()).toBeGreaterThan(antes));
    await waitFor(() => expect(item(p, 'Telefone').getByText('Pedido').nextSibling).toHaveTextContent('(81) 97777-1111'));
  });
});

describe('o "Em análise" por campo (6.127)', () => {
  it('"Analisar" marca que a pessoa está analisando o campo, e a fila mostra "Em análise por você desde dd/mm/aaaa." (todos do setor veem quem é)', async () => {
    const analisando = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { emAnalise: EU_ANALISA }), ...PEDIDO.campos.slice(1)] };
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/assumir': { status: 200, corpo: analisando } });
    filaMuda(f, '/assumir', [analisando]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    expect(p.getAllByText('Aguardando')).toHaveLength(3);
    await userEvent.click(p.getByRole('button', { name: 'Analisar Telefone de ANDRADE' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/assumir')).toBe(1));
    expect(await item(p, 'Telefone').findByText('Em análise por você desde 06/12/2026.')).toBeInTheDocument();
    expect(item(p, 'Telefone').getByRole('button', { name: 'Largar a análise de Telefone de ANDRADE' })).toBeInTheDocument();
    expect(await screen.findByText('Você está analisando Telefone de ANDRADE. O setor vê.')).toBeInTheDocument();
  });

  it('o campo que outra pessoa analisa mostra "Em análise por CB SOUZA desde dd/mm/aaaa."; não trava: aprovar, recusar e "Assumir a análise" seguem à mão', async () => {
    const dele = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { emAnalise: OUTRA_PESSOA }), ...PEDIDO.campos.slice(1)] };
    api([dele]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    const tel = item(p, 'Telefone');
    expect(tel.getByText('Em análise por CB SOUZA desde 05/12/2026.')).toBeInTheDocument();
    expect(tel.getByRole('button', { name: 'Aprovar Telefone de ANDRADE' })).toBeEnabled();
    expect(tel.getByRole('button', { name: 'Recusar Telefone de ANDRADE' })).toBeEnabled();
    expect(tel.getByRole('button', { name: 'Assumir a análise de Telefone de ANDRADE' })).toBeEnabled();
    expect(tel.queryByRole('button', { name: /^Largar/ })).toBeNull();
  });

  it('"Assumir a análise" troca quem analisa: chama a API do campo e avisa quem analisava', async () => {
    const dele = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { emAnalise: OUTRA_PESSOA }), ...PEDIDO.campos.slice(1)] };
    const meu = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { emAnalise: EU_ANALISA }), ...PEDIDO.campos.slice(1)] };
    const f = api([dele], { 'POST /api/pedidos-da-ficha/campos/c1/assumir': { status: 200, corpo: meu } });
    filaMuda(f, '/assumir', [meu]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Assumir a análise de Telefone de ANDRADE' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/assumir')).toBe(1));
    expect(await item(p, 'Telefone').findByText('Em análise por você desde 06/12/2026.')).toBeInTheDocument();
    expect(await screen.findByText('Você assumiu a análise de Telefone de ANDRADE. CB SOUZA vê que você assumiu.')).toBeInTheDocument();
  });

  it('"Largar a análise" limpa: o campo volta a "Aguardando"', async () => {
    const meu = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', '(81) 90000-0001', '(81) 98888-0000', { emAnalise: EU_ANALISA }), ...PEDIDO.campos.slice(1)] };
    const f = api([meu], { 'POST /api/pedidos-da-ficha/campos/c1/largar': { status: 200, corpo: PEDIDO } });
    filaMuda(f, '/largar', [PEDIDO]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Largar a análise de Telefone de ANDRADE' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/largar')).toBe(1));
    expect(await item(p, 'Telefone').findByText('Aguardando')).toBeInTheDocument();
    expect(item(p, 'Telefone').getByRole('button', { name: 'Analisar Telefone de ANDRADE' })).toBeInTheDocument();
    expect(await screen.findByText('Você largou a análise de Telefone de ANDRADE. Ele volta a aguardar.')).toBeInTheDocument();
  });

  it('"Analisar os que aguardam" assume de uma vez os campos do militar que ainda não têm quem analise (e só esses)', async () => {
    const mistura = { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', 'a', 'b', { emAnalise: OUTRA_PESSOA }), ...PEDIDO.campos.slice(1)] };
    const f = api([mistura], {
      'POST /api/pedidos-da-ficha/campos/c2/assumir': { status: 200, corpo: mistura },
      'POST /api/pedidos-da-ficha/campos/c3/assumir': { status: 200, corpo: mistura },
    });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    await userEvent.click(p.getByRole('button', { name: 'Analisar os que aguardam' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c2/assumir')).toBe(1));
    await waitFor(() => expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c3/assumir')).toBe(1));
    expect(chamadasA(f, 'POST /api/pedidos-da-ficha/campos/c1/assumir')).toBe(0);
    expect(await screen.findByText('Você está analisando 2 campos de ANDRADE.')).toBeInTheDocument();
  });

  it('sem campo que aguarde (todos em análise), não há "Analisar os que aguardam"', async () => {
    const todos = { ...PEDIDO, campos: PEDIDO.campos.map((c) => ({ ...c, emAnalise: OUTRA_PESSOA })) };
    api([todos]);
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    expect(p.queryByRole('button', { name: 'Analisar os que aguardam' })).toBeNull();
  });

  it('a falha ao assumir aparece no campo, e a fila é lida de novo', async () => {
    const f = api([PEDIDO], { 'POST /api/pedidos-da-ficha/campos/c1/assumir': { status: 409, corpo: { erro: 'Este campo já foi decidido.' } } });
    abrir('/peculio/atualizacoes');
    const p = await pedido();
    const antes = chamadasA(f, FILA_ROTA);
    await userEvent.click(p.getByRole('button', { name: 'Analisar Telefone de ANDRADE' }));
    expect(await p.findByRole('alert')).toHaveTextContent('Este campo já foi decidido.');
    await waitFor(() => expect(chamadasA(f, FILA_ROTA)).toBeGreaterThan(antes));
  });
});

describe('os filtros da fila (6.127)', () => {
  const comAnalise = (): PedidoNaFila[] => [
    { ...PEDIDO, campos: [campo('c1', 'telefone', 'contato', 'a', 'b', { emAnalise: EU_ANALISA }), campo('c2', 'cpf', 'dados_pessoais', null, '52998224725'), campo('c3', 'cnh', 'habilitacoes', ['D'], ['B'], { emAnalise: OUTRA_PESSOA })] },
    OUTRO,
  ];
  const filtro = (nome: RegExp) => screen.findByRole('radio', { name: nome });

  it('"Todos", "Aguardando" e "Em análise por mim", cada um com a contagem de campos', async () => {
    api(comAnalise());
    abrir('/peculio/atualizacoes');
    expect(await filtro(/^Todos\s*5$/)).toHaveAttribute('aria-checked', 'true');
    expect(await filtro(/^Aguardando\s*2$/)).toHaveAttribute('aria-checked', 'false');
    expect(await filtro(/^Em análise por mim\s*1$/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Mudados pelo militar/ })).toBeNull();
  });

  it('"Em análise por mim" mostra só os campos que a pessoa analisa (e some o militar sem nenhum); "Aguardando", só os que ninguém assumiu', async () => {
    api(comAnalise());
    abrir('/peculio/atualizacoes');
    await userEvent.click(await filtro(/^Em análise por mim/));
    const p = await pedido();
    expect(p.getAllByRole('listitem')).toHaveLength(1);
    expect(item(p, 'Telefone')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Pedido de CB FALCÃO' })).toBeNull();
    await userEvent.click(await filtro(/^Aguardando/));
    const a = await pedido();
    expect(a.getAllByRole('listitem')).toHaveLength(1);
    expect(item(a, 'CPF')).toBeTruthy();
    const o = await pedido('CB FALCÃO');
    expect(o.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(await filtro(/^Todos/));
    expect((await pedido()).getAllByRole('listitem')).toHaveLength(3);
  });

  it('um filtro sem nenhum campo diz que não há', async () => {
    api([PEDIDO]);
    abrir('/peculio/atualizacoes');
    await userEvent.click(await filtro(/^Em análise por mim/));
    expect(await screen.findByText('Nenhum campo neste filtro.')).toBeInTheDocument();
  });
});

describe('as seções que o militar edita', () => {
  const secao = async () => within(await screen.findByRole('region', { name: 'Seções que o militar edita' }));

  it('lista as cinco seções, marcadas ou não, com de onde vem a regra', async () => {
    api();
    abrir('/peculio/atualizacoes');
    const s = await secao();
    expect(await s.findByRole('checkbox', { name: /Identificação/ })).toBeChecked();
    expect(s.getByRole('checkbox', { name: /Contato/ })).not.toBeChecked();
    expect(s.getByRole('checkbox', { name: /Dados pessoais/ })).toBeChecked();
    expect(s.getByRole('checkbox', { name: /Habilitações/ })).toBeChecked();
    expect(s.getByRole('checkbox', { name: /Voluntariado/ })).toBeChecked();
    expect(s.getByText('definido em DInter/1')).toBeInTheDocument();
    expect(s.getByText('definido nesta unidade')).toBeInTheDocument();
    expect(s.getAllByText('padrão do sistema')).toHaveLength(3);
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

describe('o voluntário PJES na fila (6.272)', () => {
  const doVoluntariado = (valor: boolean, processoAtual: string | null = '2026.0418'): PedidoNaFila => ({
    ...OUTRO,
    campos: [campo('v1', 'voluntarioPjes', 'voluntariado', !valor, valor, { processoAtual })],
  });
  const ROTA = 'POST /api/pedidos-da-ficha/campos/v1/aprovar';

  it('aprovar "sim" pede o número do processo, já preenchido com o atual, e manda o que ficou no campo', async () => {
    const f = api([doVoluntariado(true)], { [ROTA]: { status: 200, corpo: doVoluntariado(true) } });
    abrir('/peculio/atualizacoes');
    const p = await pedido('CB FALCÃO');
    expect(p.getByRole('heading', { level: 5, name: 'Voluntariado' })).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Voluntário PJES de FALCÃO' }));
    // a decisão ainda não foi: abre o campo do processo
    expect(chamadasA(f, ROTA)).toBe(0);
    const campoDoProcesso = p.getByLabelText('Número do processo');
    expect(campoDoProcesso).toHaveValue('2026.0418');
    await userEvent.clear(campoDoProcesso);
    await userEvent.type(campoDoProcesso, '  2026.0999 ');
    await userEvent.click(p.getByRole('button', { name: 'Confirmar aprovação' }));
    await waitFor(() => expect(corpoEnviado(f, ROTA)).toEqual({ valor: true, processo: '2026.0999' }));
  });

  it('sem processo na ficha o campo vem vazio, e a recusa do servidor (400) aparece no campo, sem fechar', async () => {
    const f = api([doVoluntariado(true, null)], { [ROTA]: { status: 400, corpo: { erro: 'Escreva o número do processo.', campos: { processo: 'Escreva o número do processo.' } } } });
    abrir('/peculio/atualizacoes');
    const p = await pedido('CB FALCÃO');
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Voluntário PJES de FALCÃO' }));
    expect(p.getByLabelText('Número do processo')).toHaveValue('');
    await userEvent.click(p.getByRole('button', { name: 'Confirmar aprovação' }));
    expect(await p.findByText('Escreva o número do processo.')).toBeInTheDocument();
    expect(p.getByLabelText('Número do processo')).toBeInTheDocument();
    expect(chamadasA(f, ROTA)).toBe(1);
  });

  it('aprovar "não" não pede processo: decide direto', async () => {
    const f = api([doVoluntariado(false)], { [ROTA]: { status: 200, corpo: doVoluntariado(false) } });
    abrir('/peculio/atualizacoes');
    const p = await pedido('CB FALCÃO');
    await userEvent.click(p.getByRole('button', { name: 'Aprovar Voluntário PJES de FALCÃO' }));
    await waitFor(() => expect(corpoEnviado(f, ROTA)).toEqual({ valor: false }));
    expect(p.queryByLabelText('Número do processo')).toBeNull();
  });
});
