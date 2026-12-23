import type { FichaMilitar, ServicoQueSai } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.107: a janela do afastamento mostra os serviços que saem. Ficha fictícia (D7), hoje 07/12/2026.
fixarHoje('2026-12-07');

const FICHA: FichaMilitar = {
  id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ANDRADE', equipe: 'Alfa', jornada: 'pronto', motorista: null,
  voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [],
  podeEditar: { peculio: true, escala: true },
  postoGradId: 'p-sd', veDadosRestritos: false, cpf: null, endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, situacaoDoMilitar: { id: 'sit-ativa', nome: 'Ativa', escalavel: true }, nomeCompleto: 'Fulano de Teste', sexo: 'M', nascimento: { dia: 1, mes: 1 }, telefone: null, email: null, comportamento: null, comportamentoBoletim: null, antiguidade: null, antiguidadeRepetidaCom: [], funcao: null, funcaoMilitarId: null, abonoPermanencia: false, noQuadroDeMotoristas: false, cnh: [], cnhPorHierarquia: [],
  voluntariado: { pjes: false, processo: null, conferido: false, conferidoPor: null, conferidoEm: null },
  rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde: '2026-11-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }],
  afastamentos: [{ id: 'a1', tipo: 'Férias', tipoAfastamentoId: 't-ferias', inicio: '2026-12-05', fim: '2026-12-10', motivo: null, boletim: null }],
};

const sai = (data: string, servico: string, turno: string): ServicoQueSai => ({ alocacaoId: `${data}-${servico}-${turno}`, data, servico, turno, unidade: '1ª SB', escalaId: 'e1', estado: 'publicada', administrativo: false });
const LISTA = 'GET /api/militares/m1/afastamentos/servicos';

/** Os serviços que a API diz que saem, escolhidos pelo período pedido (a query conta aqui, ao contrário do `simularApi`). */
function api(porPeriodo: Record<string, ServicoQueSai[]> = {}, extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/militares/m1': { status: 200, corpo: FICHA },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [{ id: 't-ferias', nome: 'Férias', ativo: true }] },
    [LISTA]: { status: 200, corpo: [] },
    'POST /api/militares/m1/afastamentos': { status: 201, corpo: { id: 'a2', removidos: [] } },
    'PATCH /api/afastamentos/a1': { status: 200, corpo: { id: 'a1', removidos: [] } },
    ...extra,
  });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
    if (url.pathname === '/api/militares/m1/afastamentos/servicos') {
      const corpo = porPeriodo[`${url.searchParams.get('inicio')}..${url.searchParams.get('fim')}`] ?? [];
      return new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return padrao(entrada, init);
  });
  return f;
}
const pedidos = (f: ReturnType<typeof api>) => f.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === '/api/militares/m1/afastamentos/servicos').map((u) => `${u.searchParams.get('inicio')}..${u.searchParams.get('fim')}`);
const datas = (inicio: string, fim: string) => {
  fireEvent.change(screen.getByLabelText('Início'), { target: { value: inicio } });
  fireEvent.change(screen.getByLabelText('Fim'), { target: { value: fim } });
};
const novo = async () => {
  abrir('/militares/m1');
  await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
  await screen.findByRole('option', { name: 'Férias' });
};
const alterar = async () => {
  abrir('/militares/m1');
  await userEvent.click(await screen.findByRole('button', { name: 'Alterar o afastamento Férias de 05/12/2026 a 10/12/2026' }));
  await screen.findByRole('option', { name: 'Férias' });
};
/** Os botões do rodapé da janela, na ordem da tela: os irmãos do primeiro (o de manter). */
const botoesDeGravar = (primeiro: string) => [...screen.getByRole('button', { name: primeiro }).parentElement!.querySelectorAll('button')].map((b) => b.textContent);
const PASSOU = 'Os dias e turnos que já começaram ficam como estão; o escalante decide.';

describe('a janela do afastamento mostra os serviços que saem (6.107)', () => {
  it('com serviços no período, lista por dia (6.175: "Serviços no período:") e oferece manter, remover e cancelar', async () => {
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A'), sai('2026-12-15', 'Pronto', 'B'), sai('2026-12-19', 'Saldo', 'C')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    const aviso = await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(within(aviso).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['15/12 Pronto A e B', '19/12 Saldo C']);
    expect(screen.queryByText(PASSOU)).toBeNull();
    // 6.175: o botão único de gravar dá lugar aos dois (e ao Cancelar)
    expect(botoesDeGravar('Lançar e manter serviços')).toEqual(['Lançar e manter serviços', 'Lançar e remover serviços', 'Cancelar']);
    expect(screen.queryByRole('button', { name: 'Lançar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Lançar e remover serviços' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toEqual({ tipoAfastamentoId: 't-ferias', inicio: '2026-12-15', fim: '2026-12-20', servicos: 'remover' }));
  });

  it('sem serviço no período, não há lista e o botão é "Lançar"', async () => {
    const f = api();
    await novo();
    datas('2026-12-15', '2026-12-20');
    await waitFor(() => expect(pedidos(f)).toContain('2026-12-15..2026-12-20'));
    const botao = await screen.findByRole('button', { name: 'Lançar' });
    await waitFor(() => expect(botao).toBeEnabled());
    expect(screen.queryByRole('group', { name: 'Serviços no período:' })).toBeNull();
  });

  it('com dias que já passaram, diz que eles ficam, e a lista pede o período inteiro (a API só devolve de hoje em diante)', async () => {
    api({ '2026-12-05..2026-12-12': [sai('2026-12-09', 'Pronto', 'A')] });
    await novo();
    datas('2026-12-05', '2026-12-12');
    expect(await screen.findByText(PASSOU)).toBeInTheDocument();
    const aviso = await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(within(aviso).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['09/12 Pronto A']);
  });

  it('o período que começa hoje também avisa: o turno de hoje que já começou fica', async () => {
    const f = api();
    await novo();
    datas('2026-12-07', '2026-12-12');
    await waitFor(() => expect(pedidos(f)).toContain('2026-12-07..2026-12-12'));
    expect(screen.getByText(PASSOU)).toBeInTheDocument();
  });

  it('o período incompleto ou ao contrário não pede a lista', async () => {
    const f = api();
    await novo();
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '2026-12-15' } });
    datas('2026-12-20', '2026-12-18');
    await new Promise((r) => setTimeout(r, 600));
    expect(pedidos(f)).toEqual([]);
  });

  it('ao estender, a lista traz só os dias novos (os dois lados) e o botão grava a alteração', async () => {
    const f = api({ '2026-12-11..2026-12-15': [sai('2026-12-12', 'Pronto', 'A')] });
    await alterar();
    expect(screen.getByLabelText('Início')).toHaveValue('2026-12-05');
    datas('2026-12-05', '2026-12-15');
    const aviso = await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(within(aviso).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['12/12 Pronto A']);
    expect(pedidos(f)).toEqual(['2026-12-11..2026-12-15']);
    expect(screen.getByRole('button', { name: 'Salvar e manter serviços' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e remover serviços' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/afastamentos/a1')).toEqual({ fim: '2026-12-15', servicos: 'remover' }));
  });

  it('ao encurtar, nada é pedido nem listado, e o botão é "Salvar"', async () => {
    const f = api();
    await alterar();
    datas('2026-12-06', '2026-12-09');
    await new Promise((r) => setTimeout(r, 600));
    expect(pedidos(f)).toEqual([]);
    expect(screen.queryByRole('group', { name: 'Serviços no período:' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/afastamentos/a1')).toEqual({ inicio: '2026-12-06', fim: '2026-12-09' }));
  });

  it('se a conferência falha, a janela diz e não grava; "Tentar de novo" confere outra vez', async () => {
    const f = api();
    const padrao = f.getMockImplementation()!;
    let falha = true;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      if (falha && url.pathname === '/api/militares/m1/afastamentos/servicos') return new Response(JSON.stringify({ erro: 'Fora do ar.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    await novo();
    datas('2026-12-15', '2026-12-20');
    expect(await screen.findByText('Não deu para conferir os serviços do período.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lançar' })).toBeDisabled();
    // 6.175, Review Focus 4: sem saber se há serviços, nenhum botão de gravar (manter nem remover) fica ligado
    expect(screen.queryByRole('button', { name: /manter serviços|remover serviços/ })).toBeNull();
    falha = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lançar' })).toBeEnabled());
    expect(chamadasA(f, 'POST /api/militares/m1/afastamentos')).toBe(0);
  });

  it('depois de gravar, diz quantos serviços saíram', async () => {
    api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A')] }, { 'POST /api/militares/m1/afastamentos': { status: 201, corpo: { id: 'a2', removidos: [sai('2026-12-15', 'Pronto', 'A')] } } });
    await novo();
    datas('2026-12-15', '2026-12-20');
    await userEvent.click(await screen.findByRole('button', { name: 'Lançar e remover serviços' }));
    expect(await screen.findByText('Afastamento lançado. 1 serviço removido.')).toBeInTheDocument();
  });
});

describe('lançar e manter os serviços do período (6.175)', () => {
  it('"Lançar e manter serviços" manda servicos: "manter" e diz quantos serviços ficaram', async () => {
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A'), sai('2026-12-19', 'Saldo', 'C')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    await screen.findByRole('group', { name: 'Serviços no período:' });
    await userEvent.click(screen.getByRole('button', { name: 'Lançar e manter serviços' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toEqual({ tipoAfastamentoId: 't-ferias', inicio: '2026-12-15', fim: '2026-12-20', servicos: 'manter' }));
    expect(await screen.findByText('Afastamento lançado. 2 serviços mantidos.')).toBeInTheDocument();
    // a janela fecha, como depois de qualquer gravação
    await waitFor(() => expect(screen.queryByLabelText('Início')).toBeNull());
  });

  it('um serviço só se lê "1 serviço mantido"', async () => {
    api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    await userEvent.click(await screen.findByRole('button', { name: 'Lançar e manter serviços' }));
    expect(await screen.findByText('Afastamento lançado. 1 serviço mantido.')).toBeInTheDocument();
  });

  it('ao alterar, os botões são "Salvar e …" e o aviso diz "Afastamento alterado."', async () => {
    const f = api({ '2026-12-11..2026-12-15': [sai('2026-12-12', 'Pronto', 'A'), sai('2026-12-13', 'Pronto', 'B')] });
    await alterar();
    datas('2026-12-05', '2026-12-15');
    await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(botoesDeGravar('Salvar e manter serviços')).toEqual(['Salvar e manter serviços', 'Salvar e remover serviços', 'Cancelar']);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e manter serviços' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/afastamentos/a1')).toEqual({ fim: '2026-12-15', servicos: 'manter' }));
    expect(await screen.findByText('Afastamento alterado. 2 serviços mantidos.')).toBeInTheDocument();
  });

  it('sem serviço no período, o botão único e o corpo são os de hoje (a tela não manda "servicos")', async () => {
    const f = api();
    await novo();
    datas('2026-12-15', '2026-12-20');
    const lancar = await screen.findByRole('button', { name: 'Lançar' });
    await waitFor(() => expect(lancar).toBeEnabled());
    expect(screen.queryByRole('button', { name: /manter serviços|remover serviços/ })).toBeNull();
    await userEvent.click(lancar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toEqual({ tipoAfastamentoId: 't-ferias', inicio: '2026-12-15', fim: '2026-12-20' }));
    expect(await screen.findByText('Afastamento lançado.')).toBeInTheDocument();
  });

  it('Review Focus 4: enquanto confere os serviços, não há "manter" nem "remover" e o botão de gravar fica desligado', async () => {
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    // a espera de 400 ms do período digitado: ainda não se sabe se há serviços
    expect(screen.getByRole('button', { name: 'Lançar' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /manter serviços|remover serviços/ })).toBeNull();
    await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(screen.getByRole('button', { name: 'Lançar e manter serviços' })).toBeEnabled();
    expect(chamadasA(f, 'POST /api/militares/m1/afastamentos')).toBe(0);
  });

  it('gravando, os dois botões ficam desligados e o pedido é um só', async () => {
    const { espera, soltar } = trava();
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A')] }, { 'POST /api/militares/m1/afastamentos': { status: 201, corpo: { id: 'a2', removidos: [] }, espera } });
    await novo();
    datas('2026-12-15', '2026-12-20');
    const manter = await screen.findByRole('button', { name: 'Lançar e manter serviços' });
    const remover = screen.getByRole('button', { name: 'Lançar e remover serviços' });
    fireEvent.click(manter);
    fireEvent.click(remover);
    fireEvent.click(manter);
    await waitFor(() => expect(manter).toBeDisabled());
    expect(remover).toBeDisabled();
    soltar();
    await waitFor(() => expect(chamadasA(f, 'POST /api/militares/m1/afastamentos')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toMatchObject({ servicos: 'manter' });
  });

  // revisão final (RN-19): o expediente nunca cai em dia de afastamento; não é um serviço que quem lança escolhe manter, e a API o tira de qualquer jeito
  const semEscala = (data: string, servico: string, turno: string): ServicoQueSai => ({ ...sai(data, servico, turno), escalaId: null, estado: null, administrativo: servico === 'Expediente' });

  it('o Expediente sem escala não entra na lista nem na escolha: com um Pronto, a lista traz só ele e manter diz "1 serviço mantido"', async () => {
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A'), semEscala('2026-12-16', 'Expediente', 'A'), semEscala('2026-12-17', 'Expediente', 'A')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    const aviso = await screen.findByRole('group', { name: 'Serviços no período:' });
    expect(within(aviso).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['15/12 Pronto A']);
    await userEvent.click(screen.getByRole('button', { name: 'Lançar e manter serviços' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toMatchObject({ servicos: 'manter' }));
    expect(await screen.findByText('Afastamento lançado. 1 serviço mantido.')).toBeInTheDocument();
  });

  it('só o Expediente sem escala no período: não há o que escolher, o botão é o único ("Lançar") e a tela não manda "servicos"', async () => {
    const f = api({ '2026-12-15..2026-12-20': [semEscala('2026-12-16', 'Expediente', 'A')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    await waitFor(() => expect(pedidos(f)).toContain('2026-12-15..2026-12-20'));
    const lancar = await screen.findByRole('button', { name: 'Lançar' });
    await waitFor(() => expect(lancar).toBeEnabled());
    expect(screen.queryByRole('group', { name: 'Serviços no período:' })).toBeNull();
    expect(screen.queryByRole('button', { name: /manter serviços|remover serviços/ })).toBeNull();
    await userEvent.click(lancar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/afastamentos')).toEqual({ tipoAfastamentoId: 't-ferias', inicio: '2026-12-15', fim: '2026-12-20' }));
  });

  it('Enter no campo não grava quando há serviços: o escalante tem de escolher manter ou remover', async () => {
    const f = api({ '2026-12-15..2026-12-20': [sai('2026-12-15', 'Pronto', 'A')] });
    await novo();
    datas('2026-12-15', '2026-12-20');
    await screen.findByRole('group', { name: 'Serviços no período:' });
    await userEvent.type(screen.getByLabelText('Motivo'), 'Curso{Enter}');
    await new Promise((r) => setTimeout(r, 100));
    expect(chamadasA(f, 'POST /api/militares/m1/afastamentos')).toBe(0);
    expect(screen.getByLabelText('Início')).toBeInTheDocument();
  });
});
