import type { CompetenciaDaUnidade, ListaDeCompetencias, NoDaArvore, TipoDeUnidadeComUso } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { hoje } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.93, Tarefa 6: as competências na tela Estrutura. Dados fictícios.
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const SB3 = { id: 'u-3sb', sigla: '3ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', 'DA', '3ª SB'], nivel: 5, tipo: 'secao', maeId: null };
const GESTOR_GB = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, SB3] };

const TIPOS: TipoDeUnidadeComUso[] = [
  { id: 't-gb', codigo: 'grupamento', nome: 'Grupamento', ordem: 3, unidades: 1, apareceNaLotacao: true, mostraUnidadeDeCima: false },
  { id: 't-div', codigo: 'divisao', nome: 'Divisão', ordem: 4, unidades: 1, apareceNaLotacao: false, mostraUnidadeDeCima: false },
  { id: 't-sec', codigo: 'secao', nome: 'Seção de Bombeiros', ordem: 5, unidades: 1, apareceNaLotacao: true, mostraUnidadeDeCima: true },
];
const tipo = (codigo: string) => { const t = TIPOS.find((x) => x.codigo === codigo)!; return { codigo: t.codigo, nome: t.nome, ordem: t.ordem }; };
const no = (id: string, sigla: string, nome: string, codigo: string, extra: Partial<NoDaArvore> = {}): NoDaArvore => ({
  id, sigla, nome, tipo: tipo(codigo), desde: '2026-01-01', ate: null, filhas: [], podeEditar: true, podeReorganizar: true,
  ligados: { unidades: 0, militaresHoje: 0, militaresNaArvore: 0, historico: [] }, ...extra,
});
const ARVORE = no('u-gb', '2º GB', '2º Grupamento de Bombeiros', 'grupamento', { podeReorganizar: false, filhas: [no('u-da', 'DA', 'Divisão Administrativa', 'divisao', { filhas: [no('u-3sb', '3ª SB', '3ª Seção de Bombeiros', 'secao')] })] });

const comp = (id: string, assunto: CompetenciaDaUnidade['assunto'], extra: Partial<CompetenciaDaUnidade> = {}): CompetenciaDaUnidade => ({
  id, assunto, alcanceUnidadeId: 'u-gb', alcanceSigla: '2º GB', incluiAbaixo: true, desde: '2026-01-01', ate: null,
  daUnidadeId: 'u-3sb', daUnidadeSigla: '3ª SB', propria: true, ...extra,
});
const LISTA: ListaDeCompetencias = {
  podeMudar: true,
  competencias: [
    comp('k1', 'instrucao', { incluiAbaixo: false }),
    comp('k2', 'peculio', { daUnidadeId: 'u-1sb', daUnidadeSigla: '1ª SB', propria: false }),
    comp('k3', 'instrucao', { daUnidadeId: 'u-2pb', daUnidadeSigla: '2º PB', propria: false, alcanceUnidadeId: 'u-3sb', alcanceSigla: '3ª SB' }),
  ],
};
const ROTA = 'GET /api/unidades/u-3sb/competencias';
function api(lista: ListaDeCompetencias = LISTA, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: GESTOR_GB }, 'GET /api/estrutura': { status: 200, corpo: ARVORE }, 'GET /api/tipos-de-unidade': { status: 200, corpo: TIPOS }, [ROTA]: { status: 200, corpo: lista }, ...extra });
}
const abrirJanela = async () => {
  abrir('/estrutura');
  // 6.124: a árvore abre recolhida; a 3ª SB está dentro da DA
  await userEvent.click(await screen.findByRole('button', { name: 'Abrir DA' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Ações de 3ª SB' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Competências' }));
  return within(await screen.findByRole('dialog', { name: 'Competências de 3ª SB' }));
};

describe('as competências na Estrutura (6.93)', () => {
  it('a seção Competências mostra as próprias e as das unidades de baixo, com o alcance ("{sigla} e as de baixo" ou "só {sigla}"), as datas e a origem; todas somam, sem "não vale aqui"', async () => {
    api();
    const janela = await abrirJanela();
    const itens = within(await janela.findByRole('list', { name: 'Competências' })).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(within(itens[0]!).getByText('Instrução')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('só 2º GB')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('desta unidade')).toBeInTheDocument();
    expect(within(itens[0]!).getByText(/Desde 01\/01\/2026/)).toBeInTheDocument();
    expect(within(itens[1]!).getByText('Pecúlio')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('2º GB e as de baixo')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('vem da 1ª SB')).toBeInTheDocument();
    expect(within(itens[2]!).getByText('vem do 2º PB')).toBeInTheDocument();
    // o poder sobe e não desce (6.104): o texto da janela diz a quem vale
    expect(janela.getByText(/nível de acesso nesta unidade ou numa acima dela/)).toBeInTheDocument();
    expect(janela.queryByText(/não vale aqui/)).toBeNull();
  });

  it('o alcance é uma unidade, com "Inclui as unidades de baixo" marcada, e vem com a unidade assessorada (a primeira acima que aparece na lotação, pulando a divisão)', async () => {
    const f = api(LISTA, { 'POST /api/unidades/u-3sb/competencias': { status: 201, corpo: comp('k9', 'escalas') } });
    const janela = await abrirJanela();
    await userEvent.click(await janela.findByRole('button', { name: 'Nova competência' }));
    expect(janela.getByRole('combobox', { name: 'Alcance' })).toHaveTextContent('2º GB');
    expect(janela.getByRole('checkbox', { name: 'Inclui as unidades de baixo' })).toBeChecked();
    expect(janela.getByLabelText('Desde')).toHaveValue(hoje());
    await userEvent.selectOptions(janela.getByLabelText('Assunto'), 'escalas');
    await userEvent.click(janela.getByRole('button', { name: 'Criar competência' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-3sb/competencias')).toEqual({ assunto: 'escalas', alcanceUnidadeId: 'u-gb', incluiAbaixo: true, desde: hoje() }));
  });

  it('desmarcada a caixa, o corpo manda incluiAbaixo falso', async () => {
    const f = api(LISTA, { 'POST /api/unidades/u-3sb/competencias': { status: 201, corpo: comp('k9', 'peculio', { incluiAbaixo: false }) } });
    const janela = await abrirJanela();
    await userEvent.click(await janela.findByRole('button', { name: 'Nova competência' }));
    await userEvent.click(janela.getByRole('checkbox', { name: 'Inclui as unidades de baixo' }));
    await userEvent.click(janela.getByRole('button', { name: 'Criar competência' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-3sb/competencias')).toEqual({ assunto: 'peculio', alcanceUnidadeId: 'u-gb', incluiAbaixo: false, desde: hoje() }));
  });

  it('não há mais a opção "A própria árvore": o alcance é só a unidade, na árvore', async () => {
    api();
    const janela = await abrirJanela();
    await userEvent.click(await janela.findByRole('button', { name: 'Nova competência' }));
    expect(janela.queryByText('A própria árvore')).toBeNull();
    expect(janela.queryByRole('option', { name: 'Uma unidade fixa' })).toBeNull();
    expect(janela.queryByLabelText('Unidade do alcance')).toBeNull();
  });

  it('a recusa do servidor (períodos que se sobrepõem) aparece na janela', async () => {
    api(LISTA, { 'POST /api/unidades/u-3sb/competencias': { status: 409, corpo: { erro: 'Esta unidade já tem uma competência de Instrução nesse período.' } } });
    const janela = await abrirJanela();
    await userEvent.click(await janela.findByRole('button', { name: 'Nova competência' }));
    await userEvent.click(janela.getByRole('button', { name: 'Criar competência' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Esta unidade já tem uma competência de Instrução nesse período.');
  });

  it('encerrar a competência própria grava o fim; editar muda o alcance e as datas', async () => {
    const f = api(LISTA, { 'PATCH /api/competencias/k1': { status: 200, corpo: comp('k1', 'instrucao', { ate: hoje() }) } });
    const janela = await abrirJanela();
    const itens = within(await janela.findByRole('list', { name: 'Competências' })).getAllByRole('listitem');
    // só a própria tem os botões; as de baixo, não
    expect(within(itens[1]!).queryByRole('button')).toBeNull();
    await userEvent.click(within(itens[0]!).getByRole('button', { name: 'Encerrar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/competencias/k1')).toEqual({ ate: hoje() }));
    await userEvent.click(within(itens[0]!).getByRole('button', { name: 'Editar' }));
    await userEvent.click(within(itens[0]!).getByRole('checkbox', { name: 'Inclui as unidades de baixo' }));
    await userEvent.click(within(itens[0]!).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/competencias/k1')).toMatchObject({ alcanceUnidadeId: 'u-gb', incluiAbaixo: true }));
  });

  it('a competência que ainda não começou não se encerra: só se exclui', async () => {
    const futura = comp('k7', 'escalas', { desde: '2999-01-01' });
    const f = api({ ...LISTA, competencias: [futura] }, { 'DELETE /api/competencias/k7': { status: 204 } });
    const janela = await abrirJanela();
    const item = within((await janela.findAllByRole('listitem'))[0]!);
    expect(item.queryByRole('button', { name: 'Encerrar' })).toBeNull();
    await userEvent.click(item.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(f.mock.calls.some(([e, init]) => String(e).endsWith('/api/competencias/k7') && init?.method === 'DELETE')).toBe(true));
  });

  it('ao editar, o foco vai para o formulário', async () => {
    api();
    const janela = await abrirJanela();
    const itens = within(await janela.findByRole('list', { name: 'Competências' })).getAllByRole('listitem');
    await userEvent.click(within(itens[0]!).getByRole('button', { name: 'Editar' }));
    expect(within(itens[0]!).getByRole('combobox', { name: 'Alcance' })).toHaveFocus();
  });

  it('quem não edita a estrutura vê a lista sem os botões', async () => {
    api({ ...LISTA, podeMudar: false });
    const janela = await abrirJanela();
    await janela.findByRole('list', { name: 'Competências' });
    expect(janela.queryByRole('button', { name: 'Nova competência' })).toBeNull();
    expect(janela.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(janela.queryByRole('button', { name: 'Encerrar' })).toBeNull();
  });

  it('a unidade sem nenhuma competência diz isso, e a lista vazia não quebra', async () => {
    api({ podeMudar: true, competencias: [] });
    const janela = await abrirJanela();
    expect(await janela.findByText('Esta unidade não tem competência própria nem das unidades de baixo.')).toBeInTheDocument();
  });
});
