import { ASSUNTOS_DA_CONFIGURACAO, type BlocoDoEse, type BlocosDoEse, type FichaGuarnicao, type ItemDoEse, type NoDaArvore, type Servico } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, corpoEnviado, EU_EXEMPLO, ehGravacao, simularApi } from './apoio';

// 6.264.1: o catálogo do ESE (Configurações) e as equivalências nos cadastros (serviço, turno, guarnição e unidade). Dados fictícios.
const item = (id: string, tipo: ItemDoEse['tipo'], nome: string, extra: Partial<ItemDoEse> = {}): ItemDoEse => ({ id, tipo, nome, codigoEse: null, paiId: null, soNoEditar: false, ativo: true, ordem: 1, ...extra });
const ITENS: ItemDoEse[] = [
  item('ome1', 'ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS'),
  item('pb1', 'ponto_base', '1ªSB / CARUARU', { codigoEse: '65' }),
  item('c1', 'categoria', 'PRONTO', { codigoEse: '1', ordem: 1 }),
  item('c2', 'categoria', 'SALDO', { codigoEse: '2', ordem: 2 }),
  item('c3', 'categoria', 'PJES', { codigoEse: '3', ordem: 3 }),
  item('c4', 'categoria', 'ANTIGA', { ordem: 4, ativo: false }),
  item('t1', 'turno', '1º TURNO - 08:00 às 20:00', { codigoEse: '17', ordem: 1 }),
  item('t2', 'turno', '2º TURNO - 20:00 às 08:00', { codigoEse: '18', ordem: 2 }),
  item('g1', 'grupo', 'INCÊNDIO', { ordem: 1 }),
  item('g2', 'grupo', 'SALVAMENTO', { ordem: 2 }),
  item('l1', 'lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', { paiId: 'g1', ordem: 1 }),
  item('l2', 'lancamento', 'UNIDADE TÁTICA DE SALVAMENTO', { paiId: 'g2', ordem: 1 }),
  item('f1', 'funcao', 'MOTORISTA', { paiId: 'l1', ordem: 1 }),
  item('f2', 'funcao', 'CHEFE DE GRUPO', { paiId: 'l1', ordem: 2 }),
  item('f3', 'funcao', 'CHEFE DE 1ª LINHA', { paiId: 'l1', ordem: 3, soNoEditar: true }),
  item('f4', 'funcao', 'SOCORRISTA', { paiId: 'l2', ordem: 1 }),
];
const sb1 = EU_EXEMPLO.unidades[0]!;
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }], unidades: [{ id: 'raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao', maeId: null }, sb1] };

const servico = (s: Partial<Servico> = {}): Servico => ({
  id: 's1', nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, fixo: false, eseCategoriaId: null,
  turnos: [{ id: 'tn1', letra: 'A', inicio: '08:00', fim: '20:00', duracaoMinutos: 720, turnosPadrao: [{ dia: 0, turno: 'A' }], eseTurnoId: null }], ...s,
});
const ficha = (extra: Partial<FichaGuarnicao> = {}): FichaGuarnicao => ({
  id: 'g1', nome: 'Auto Bomba 1', desativadaAPartirDe: null,
  versoes: [{ vigencia: '2026-01', viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 3, cnhExigida: null }] }],
  usadaEm: [], ...extra,
});
const FUNCOES = [{ id: 'f-mot', nome: 'Motorista', unidadeSigla: '1ª SB', herdada: false }, { id: 'f-comb', nome: 'Combatente', unidadeSigla: '1ª SB', herdada: false }];

const noDaArvore = (id: string, sigla: string, codigo: string, extra: Partial<NoDaArvore> = {}): NoDaArvore => ({
  id, sigla, nome: sigla, tipo: { codigo, nome: codigo, ordem: 3 }, desde: '2026-01-01', ate: null, filhas: [], podeEditar: true, podeReorganizar: false, eseOmeId: null, esePontoBaseId: null,
  ligados: { unidades: 0, militaresHoje: 0, militaresNaArvore: 0, historico: [] }, ...extra,
});
const ARVORE: NoDaArvore = noDaArvore('u-gb', '2º GB', 'grupamento', { filhas: [noDaArvore('u-1sb', '1ª SB', 'secao'), noDaArvore('u-da', 'DA', 'divisao')] });

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/ese/itens': { status: 200, corpo: ITENS },
    ...extra,
  });
}
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('o catálogo do ESE nas Configurações', () => {
  it('o administrador vê a aba "Listas do ESE"; o escalante não', async () => {
    api({}, ADMIN);
    abrir('/configuracoes');
    expect((await screen.findAllByRole('tab')).map((t) => t.textContent)).toContain('Listas do ESE Nova');
    cleanup();
    api();
    abrir('/configuracoes');
    await screen.findAllByRole('tab');
    expect(screen.queryByRole('tab', { name: /Listas do ESE/ })).toBeNull();
  });

  it('mostra um bloco por tipo, os grupos com os lançamentos dentro e as funções ao abrir, com as marcas', async () => {
    api({}, ADMIN);
    abrir('/configuracoes?aba=ese');
    const categoria = await screen.findByRole('region', { name: 'Categoria' });
    expect(within(categoria).getAllByRole('listitem').map((l) => l.textContent?.replace(/(Editar|Desativar|Reativar).*$/, '').trim())).toEqual(['PRONTOcódigo 1', 'SALDOcódigo 2', 'PJEScódigo 3', 'ANTIGAdesativado']);
    expect(screen.getByRole('region', { name: 'OME' })).toHaveTextContent('2º GB - 2º GRUPAMENTO DE BOMBEIROS');
    expect(screen.getByRole('region', { name: 'Ponto-base' })).toHaveTextContent('código 65');
    expect(screen.getByRole('region', { name: 'Turno' })).toHaveTextContent('2º TURNO - 20:00 às 08:00');
    const grupos = screen.getByRole('region', { name: 'Grupos e lançamentos' });
    expect(within(grupos).getByText('INCÊNDIO')).toBeInTheDocument();
    expect(within(grupos).getByText('UNIDADE TÁTICA DE INCÊNDIO')).toBeInTheDocument();
    // as funções ficam escondidas até abrir o lançamento
    expect(within(grupos).queryByText('CHEFE DE 1ª LINHA')).toBeNull();
    await userEvent.click(within(grupos).getByRole('button', { name: 'Mostrar as funções de UNIDADE TÁTICA DE INCÊNDIO' }));
    const linhaDaFuncao = within(grupos).getByText('CHEFE DE 1ª LINHA').parentElement!;
    expect(within(linhaDaFuncao).getByText('só no Editar')).toBeInTheDocument();
    expect(within(within(grupos).getByText('MOTORISTA').parentElement!).queryByText('só no Editar')).toBeNull();
  });

  it('inclui um item (com o item de cima) e desativa outro', async () => {
    const f = api({ 'POST /api/ese/itens': { status: 201, corpo: item('novo', 'funcao', 'MOTORISTA / CHEFE', { paiId: 'l1' }) }, 'PATCH /api/ese/itens/c1': { status: 200, corpo: item('c1', 'categoria', 'PRONTO', { ativo: false }) } }, ADMIN);
    abrir('/configuracoes?aba=ese');
    const grupos = await screen.findByRole('region', { name: 'Grupos e lançamentos' });
    await userEvent.click(within(grupos).getByRole('button', { name: 'Mostrar as funções de UNIDADE TÁTICA DE INCÊNDIO' }));
    const nova = within(grupos).getByLabelText('Nova função de UNIDADE TÁTICA DE INCÊNDIO').closest('form')!;
    await userEvent.type(within(nova).getByLabelText('Nova função de UNIDADE TÁTICA DE INCÊNDIO'), 'MOTORISTA / CHEFE');
    await userEvent.click(within(nova).getByLabelText('Só no Editar'));
    await userEvent.click(within(nova).getByRole('button', { name: 'Incluir' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/ese/itens')).toEqual({ tipo: 'funcao', nome: 'MOTORISTA / CHEFE', paiId: 'l1', soNoEditar: true }));
    await userEvent.click(within(screen.getByRole('region', { name: 'Categoria' })).getByRole('button', { name: 'Desativar PRONTO' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/ese/itens/c1')).toEqual({ ativo: false }));
  });

  it('a recusa da API aparece e o item não muda de lugar', async () => {
    api({ 'POST /api/ese/itens': { status: 409, corpo: { erro: 'Já existe "PRONTO" nesta lista do ESE.' } } }, ADMIN);
    abrir('/configuracoes?aba=ese');
    const categoria = await screen.findByRole('region', { name: 'Categoria' });
    await userEvent.type(within(categoria).getByLabelText('Nova categoria'), 'PRONTO');
    await userEvent.click(within(categoria).getByRole('button', { name: 'Incluir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existe "PRONTO" nesta lista do ESE.');
  });
});

describe('a categoria do serviço (ESE)', () => {
  it('a ficha oferece PRONTO, SALDO e PJES (não a desativada) e escolher manda o PUT certo', async () => {
    const f = api({ 'GET /api/servicos/s1': { status: 200, corpo: servico() }, 'PUT /api/servicos/s1/ese': { status: 200, corpo: servico({ eseCategoriaId: 'c1' }) } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Categoria (ESE)');
    await waitFor(() => expect(within(campo).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', 'PRONTO', 'SALDO', 'PJES']));
    await userEvent.selectOptions(campo, 'PRONTO');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/servicos/s1/ese')).toEqual({ itemId: 'c1' }));
  });

  it('"Não vai ao ESE" tira a marca (itemId nulo), e o item desativado que já está marcado continua à vista', async () => {
    const f = api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ eseCategoriaId: 'c4' }) }, 'PUT /api/servicos/s1/ese': { status: 200, corpo: servico() } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Categoria (ESE)');
    await waitFor(() => expect(campo).toHaveValue('c4'));
    expect(within(campo).getByRole('option', { name: 'ANTIGA (desativado)' })).toBeInTheDocument();
    await userEvent.selectOptions(campo, 'Não vai ao ESE');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/servicos/s1/ese')).toEqual({ itemId: null }));
  });

  it('a recusa da API aparece embaixo e o campo volta à escolha de antes', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ eseCategoriaId: 'c2' }) }, 'PUT /api/servicos/s1/ese': { status: 409, corpo: { erro: 'Travado por 2º GB.' } } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Categoria (ESE)');
    await waitFor(() => expect(campo).toHaveValue('c2'));
    await userEvent.selectOptions(campo, 'PJES');
    expect(await screen.findByText('Travado por 2º GB.')).toBeInTheDocument();
    expect(campo).toHaveValue('c2');
  });

  it('o serviço herdado de cima só se lê: o campo fica desligado', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ herdadoDe: '2º GB', eseCategoriaId: 'c1' }) } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Categoria (ESE)');
    expect(campo).toBeDisabled();
  });
});

describe('o turno (ESE)', () => {
  it('cada turno do serviço tem o seu campo, com os turnos do ESE, e escolher manda o PUT do turno', async () => {
    const f = api({ 'GET /api/servicos/s1': { status: 200, corpo: servico() }, 'PUT /api/turnos/tn1/ese': { status: 200, corpo: servico() } });
    abrir('/servicos/s1');
    const campo = await screen.findByLabelText('Turno (ESE)');
    await waitFor(() => expect(within(campo).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', '1º TURNO - 08:00 às 20:00', '2º TURNO - 20:00 às 08:00']));
    await userEvent.selectOptions(campo, '2º TURNO - 20:00 às 08:00');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/turnos/tn1/ese')).toEqual({ itemId: 't2' }));
  });
});

// 6.268.1: o bloco "No ESE" de cada unidade na guarnição
const bloco = (extra: Partial<BlocoDoEse> = {}): BlocoDoEse => ({ lancamentoId: null, lancamentoDe: null, funcoes: [], ...extra });
const blocos = (normal: Partial<BlocoDoEse> = {}, acumulada: Partial<BlocoDoEse> = {}, cima: { normal?: Partial<BlocoDoEse>; acumulada?: Partial<BlocoDoEse> } = {}): BlocosDoEse => ({
  normal: bloco(normal), acumulada: bloco(acumulada), cima: { normal: bloco(cima.normal), acumulada: bloco(cima.acumulada) },
});
const simples = (funcaoId: string, eseFuncaoId: string, de: string | null = null) => ({ funcaoId, acumuladas: [], eseFuncaoId, de });

describe('a guarnição: o bloco "No ESE" da unidade', () => {
  const abrirFicha = (g: FichaGuarnicao, b: BlocosDoEse, extra: Parameters<typeof simularApi>[0] = {}) => {
    const f = api({ 'GET /api/guarnicoes/g1': { status: 200, corpo: g }, 'GET /api/guarnicoes/g1/ese': { status: 200, corpo: b }, 'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: FUNCOES }, ...extra });
    abrir('/guarnicoes/g1');
    return f;
  };
  const doNormal = () => within(screen.getByRole('group', { name: 'No ESE, normal' }));
  const daAcumulada = () => within(screen.getByRole('group', { name: 'No ESE, acumulada' }));

  it('a seção se chama "No ESE" com a sigla de quem lê, e o lançamento é uma lista só, "GRUPO › LANÇAMENTO"; escolher manda o PUT do modo e da unidade', async () => {
    const f = abrirFicha(ficha(), blocos(), { 'PUT /api/guarnicoes/g1/ese/normal': { status: 200, corpo: blocos({ lancamentoId: 'l2' }) } });
    expect(await screen.findByRole('heading', { name: 'No ESE · 1ª SB' })).toBeInTheDocument();
    const campo = await screen.findByLabelText('Lançamento (normal)');
    await waitFor(() => expect(within(campo).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', 'INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO', 'SALVAMENTO › UNIDADE TÁTICA DE SALVAMENTO']));
    await userEvent.selectOptions(campo, 'SALVAMENTO › UNIDADE TÁTICA DE SALVAMENTO');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal')).toEqual({ lancamentoId: 'l2' }));
    expect(f.mock.calls.some(([u]) => String(u).includes('/api/guarnicoes/g1/ese/normal?unidade=u-1sb'))).toBe(true);
  });

  it('o modo acumulado tem o próprio lançamento e a explicação', async () => {
    const f = abrirFicha(ficha(), blocos({ lancamentoId: 'l1' }), { 'PUT /api/guarnicoes/g1/ese/acumulada': { status: 200, corpo: blocos({ lancamentoId: 'l1' }, { lancamentoId: 'l2' }) } });
    expect(await screen.findByText('Quando esta guarnição acumula outra guarnição inteira.')).toBeInTheDocument();
    const campo = daAcumulada().getByLabelText('Lançamento (acumulada)');
    await waitFor(() => expect(within(campo).getAllByRole('option').length).toBeGreaterThan(1));
    expect(campo).toHaveValue('');
    await userEvent.selectOptions(campo, 'SALVAMENTO › UNIDADE TÁTICA DE SALVAMENTO');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/acumulada')).toEqual({ lancamentoId: 'l2' }));
  });

  it('sem lançamento, as funções ficam desligadas e dizem o que fazer', async () => {
    abrirFicha(ficha(), blocos());
    const campos = await screen.findAllByLabelText(/^Função \(ESE\) de .* \(normal\)$/);
    expect(campos).toHaveLength(2);
    await waitFor(() => expect(within(campos[0]!).getByRole('option').textContent).toBe('Não vai ao ESE'));
    for (const c of campos) expect(c).toBeDisabled();
    expect(doNormal().getAllByText('Escolha antes o lançamento.').length).toBeGreaterThanOrEqual(2);
    expect(doNormal().getByRole('button', { name: '+ Combinação' })).toBeDisabled();
  });

  it('com lançamento, cada função oferece só as funções dele (as "só no Editar" indicadas) e escolher manda só a chave que mudou', async () => {
    const f = abrirFicha(ficha(), blocos({ lancamentoId: 'l1', funcoes: [simples('f-comb', 'f2')] }), { 'PUT /api/guarnicoes/g1/ese/normal/funcoes': { status: 200, corpo: blocos({ lancamentoId: 'l1', funcoes: [simples('f-mot', 'f1'), simples('f-comb', 'f2')] }) } });
    const motorista = await screen.findByLabelText('Função (ESE) de Motorista (normal)');
    await waitFor(() => expect(within(motorista).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', 'MOTORISTA', 'CHEFE DE GRUPO', 'CHEFE DE 1ª LINHA (só no Editar)']));
    expect(within(motorista).queryByRole('option', { name: 'SOCORRISTA' })).toBeNull();
    expect(screen.getByLabelText('Função (ESE) de Combatente (normal)')).toHaveValue('f2');
    await userEvent.selectOptions(motorista, 'MOTORISTA');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal/funcoes')).toEqual({ itens: [{ funcaoId: 'f-mot', acumuladas: [], eseFuncaoId: 'f1' }] }));
  });

  it('a coluna "Função (ESE)" saiu da composição: só o bloco "No ESE" tem as funções do ESE', async () => {
    abrirFicha(ficha(), blocos({ lancamentoId: 'l1' }));
    await screen.findByLabelText('Função (ESE) de Motorista (normal)');
    expect(screen.getAllByLabelText(/^Função \(ESE\) de /)).toHaveLength(4);
    expect(screen.queryByLabelText('Função (ESE) de Motorista')).toBeNull();
  });

  it('a guarnição herdada fica editável no bloco: mostra "(vem do 2º GB)", e escolher grava a marca da unidade', async () => {
    const f = abrirFicha(ficha({ herdadoDe: '2º GB' }), blocos({ lancamentoId: 'l1', lancamentoDe: '2º GB', funcoes: [simples('f-mot', 'f1', '2º GB')] }, {}, { normal: { lancamentoId: 'l1', lancamentoDe: '2º GB', funcoes: [simples('f-mot', 'f1', '2º GB')] } }),
      { 'PUT /api/guarnicoes/g1/ese/normal/funcoes': { status: 200, corpo: blocos({ lancamentoId: 'l1', lancamentoDe: '2º GB', funcoes: [simples('f-mot', 'f2')] }) } });
    // a identificação da guarnição herdada continua só para leitura
    expect(await screen.findByLabelText('Nome')).toBeDisabled();
    const lancamento = await screen.findByLabelText('Lançamento (normal)');
    expect(lancamento).toBeEnabled();
    expect(lancamento).toHaveValue('l1');
    expect(doNormal().getAllByText('(vem do 2º GB)').length).toBeGreaterThanOrEqual(2);
    // o que vem de cima preenche o campo, e não há "Seguir a de cima" onde não há marca da unidade
    const motorista = await screen.findByLabelText('Função (ESE) de Motorista (normal)');
    await waitFor(() => expect(motorista).toHaveValue('f1'));
    expect(screen.queryByRole('button', { name: 'Seguir a de cima' })).toBeNull();
    await userEvent.selectOptions(motorista, 'CHEFE DE GRUPO');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal/funcoes')).toEqual({ itens: [{ funcaoId: 'f-mot', acumuladas: [], eseFuncaoId: 'f2' }] }));
  });

  it('"Seguir a de cima" aparece só ao lado do que é da unidade e há marca de cima, e apaga: lançamento nulo e função nula', async () => {
    const proprio = blocos({ lancamentoId: 'l2', funcoes: [simples('f-mot', 'f4')] }, {}, { normal: { lancamentoId: 'l1', lancamentoDe: '2º GB', funcoes: [simples('f-mot', 'f1', '2º GB')] } });
    const f = abrirFicha(ficha(), proprio, { 'PUT /api/guarnicoes/g1/ese/normal': { status: 200, corpo: blocos() }, 'PUT /api/guarnicoes/g1/ese/normal/funcoes': { status: 200, corpo: proprio } });
    await screen.findByLabelText('Lançamento (normal)');
    const botoes = await screen.findAllByRole('button', { name: 'Seguir a de cima' });
    // só o do lançamento: a marca de cima da função Motorista é de OUTRO lançamento (l1), e não vale para o da unidade (l2), então não há o que seguir ali
    expect(botoes).toHaveLength(1);
    expect(within(doNormal().getByLabelText('Lançamento (normal)').parentElement!.parentElement!).getByRole('button', { name: 'Seguir a de cima' })).toBeInTheDocument();
    // a lista de lançamentos não oferece "Não vai ao ESE" quando há de cima (volta-se pelo botão)
    expect(within(doNormal().getByLabelText('Lançamento (normal)')).queryByRole('option', { name: 'Não vai ao ESE' })).toBeNull();
    // e a lista de funções do lançamento da unidade fica com a escolha vazia, porque a de cima não vale ali
    expect(within(doNormal().getByLabelText('Função (ESE) de Combatente (normal)')).getAllByRole('option')[0]!.textContent).toBe('Não vai ao ESE');
    await userEvent.click(botoes[0]!);
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal')).toEqual({ lancamentoId: null }));
  });

  it('com o mesmo lançamento de cima, a função da unidade tem "Seguir a de cima" e apaga só a linha dela', async () => {
    const proprio = blocos({ lancamentoId: 'l1', funcoes: [simples('f-mot', 'f2')] }, {}, { normal: { lancamentoId: 'l1', lancamentoDe: '2º GB', funcoes: [simples('f-mot', 'f1', '2º GB')] } });
    const f = abrirFicha(ficha(), proprio, { 'PUT /api/guarnicoes/g1/ese/normal/funcoes': { status: 200, corpo: proprio } });
    const motorista = await screen.findByLabelText('Função (ESE) de Motorista (normal)');
    const daFuncao = within(motorista.parentElement!.parentElement!);
    await userEvent.click(await daFuncao.findByRole('button', { name: 'Seguir a de cima' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal/funcoes')).toEqual({ itens: [{ funcaoId: 'f-mot', acumuladas: [], eseFuncaoId: null }] }));
  });

  it('"+ Combinação" grava a principal, as acumuladas e a função do ESE; a combinação gravada aparece com os nomes', async () => {
    const depois = blocos({ lancamentoId: 'l1', funcoes: [{ funcaoId: 'f-comb', acumuladas: ['f-mot'], eseFuncaoId: 'f2', de: null }] });
    const f = abrirFicha(ficha(), blocos({ lancamentoId: 'l1' }), { 'PUT /api/guarnicoes/g1/ese/normal/funcoes': { status: 200, corpo: depois } });
    await screen.findByRole('group', { name: 'No ESE, normal' });
    await userEvent.click(await doNormal().findByRole('button', { name: '+ Combinação' }));
    const gravar = doNormal().getByRole('button', { name: 'Gravar combinação' });
    expect(gravar).toBeDisabled();
    await userEvent.selectOptions(doNormal().getByLabelText('Função principal'), 'Combatente');
    // sem acumulada, a frase diz o que falta; a principal não aparece entre as acumuladas
    expect(doNormal().getByText('Escolha ao menos uma função acumulada diferente da principal.')).toBeInTheDocument();
    expect(doNormal().queryByRole('checkbox', { name: 'Combatente' })).toBeNull();
    await userEvent.click(doNormal().getByRole('checkbox', { name: 'Motorista' }));
    await waitFor(() => expect(within(doNormal().getByLabelText('Função no ESE')).getAllByRole('option').length).toBeGreaterThan(1));
    await userEvent.selectOptions(doNormal().getByLabelText('Função no ESE'), 'CHEFE DE GRUPO');
    expect(gravar).toBeEnabled();
    await userEvent.click(gravar);
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/guarnicoes/g1/ese/normal/funcoes')).toEqual({ itens: [{ funcaoId: 'f-comb', acumuladas: ['f-mot'], eseFuncaoId: 'f2' }] }));
    expect(await screen.findByLabelText('Função (ESE) de Combatente + Motorista (normal)')).toHaveValue('f2');
  });

  it('a trava do assunto "escalas" de cima desliga o bloco; a de "guarnicoes" não (o bloco é da escala da unidade)', async () => {
    const travas = (assunto: string) => ASSUNTOS_DA_CONFIGURACAO.map((a) => ({ assunto: a, travadoPor: a === assunto ? { unidadeId: 'u-gb', rotulo: '2º GB' } : null, travaPropria: false, podeTravar: false }));
    abrirFicha(ficha(), blocos({ lancamentoId: 'l1' }), { 'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas('guarnicoes') } });
    const livre = await screen.findByLabelText('Lançamento (normal)');
    await waitFor(() => expect(within(livre).getAllByRole('option').length).toBeGreaterThan(1));
    expect(livre).toBeEnabled();
    expect(screen.getByLabelText('Nome')).toBeDisabled();
    cleanup();
    abrirFicha(ficha(), blocos({ lancamentoId: 'l1' }), { 'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas('escalas') } });
    await waitFor(async () => expect(await screen.findByLabelText('Lançamento (normal)')).toBeDisabled());
  });

  it('a recusa da API aparece embaixo do campo e o campo volta à escolha de antes', async () => {
    abrirFicha(ficha(), blocos(), { 'PUT /api/guarnicoes/g1/ese/normal': { status: 400, corpo: { erro: 'Este item do ESE está desativado.' } } });
    const campo = await screen.findByLabelText('Lançamento (normal)');
    await waitFor(() => expect(within(campo).getAllByRole('option').length).toBeGreaterThan(1));
    await userEvent.selectOptions(campo, 'INCÊNDIO › UNIDADE TÁTICA DE INCÊNDIO');
    expect(await screen.findByText('Este item do ESE está desativado.')).toHaveAttribute('role', 'alert');
    expect(campo).toHaveValue('');
  });
});

describe('a unidade: OME e Ponto-base (ESE)', () => {
  const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, sb1] };
  const abrirEstrutura = (extra: Parameters<typeof simularApi>[0] = {}, arvore = ARVORE) => {
    const f = api({ 'GET /api/estrutura': { status: 200, corpo: arvore }, 'GET /api/tipos-de-unidade': { status: 200, corpo: [] }, ...extra }, GESTOR);
    abrir('/estrutura');
    return f;
  };
  const abrirMenu = async (sigla: string) => userEvent.click(await screen.findByRole('button', { name: `Ações de ${sigla}` }));

  it('a janela da unidade traz "OME (ESE)" e "Ponto-base (ESE)", e escolher manda o PUT da unidade', async () => {
    const f = abrirEstrutura({ 'PUT /api/unidades/u-gb/ese': { status: 200, corpo: { omeId: 'ome1', pontoBaseId: null } } });
    await abrirMenu('2º GB');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Equivalência no ESE' }));
    const ome = await screen.findByLabelText('OME (ESE)');
    const ponto = screen.getByLabelText('Ponto-base (ESE)');
    await waitFor(() => expect(within(ome).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', '2º GB - 2º GRUPAMENTO DE BOMBEIROS']));
    expect(within(ponto).getAllByRole('option').map((o) => o.textContent)).toEqual(['Não vai ao ESE', '1ªSB / CARUARU']);
    await userEvent.selectOptions(ome, '2º GB - 2º GRUPAMENTO DE BOMBEIROS');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-gb/ese')).toEqual({ omeId: 'ome1' }));
  });

  it('o tipo da unidade não importa: a Seção e a Divisão também oferecem os dois campos', async () => {
    const f = abrirEstrutura({ 'PUT /api/unidades/u-1sb/ese': { status: 200, corpo: { omeId: null, pontoBaseId: 'pb1' } } });
    await abrirMenu('1ª SB');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Equivalência no ESE' }));
    const ponto = await screen.findByLabelText('Ponto-base (ESE)');
    expect(screen.getByLabelText('OME (ESE)')).toBeInTheDocument();
    await waitFor(() => expect(within(ponto).getAllByRole('option').length).toBe(2));
    await userEvent.selectOptions(ponto, '1ªSB / CARUARU');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/ese')).toEqual({ pontoBaseId: 'pb1' }));
    cleanup();
    abrirEstrutura();
    await abrirMenu('DA');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Equivalência no ESE' }));
    expect(await screen.findByLabelText('OME (ESE)')).toBeInTheDocument();
    expect(screen.getByLabelText('Ponto-base (ESE)')).toBeInTheDocument();
  });

  it('quem só consulta a unidade não vê a opção no menu (como no Endereço)', async () => {
    abrirEstrutura({}, noDaArvore('u-gb', '2º GB', 'grupamento', { podeEditar: false, eseOmeId: 'ome1' }));
    await abrirMenu('2º GB');
    await screen.findByRole('menuitem', { name: 'Competências' });
    expect(screen.queryByRole('menuitem', { name: 'Equivalência no ESE' })).toBeNull();
  });
});
