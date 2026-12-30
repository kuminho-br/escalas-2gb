import { somarMeses, type Escala, type LinhaEscala } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.322, Tarefa 3: a tela Escalas desliga e religa, só na unidade, a escala herdada. Dados fictícios.
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
const RAIZ = { id: 'u-cbmpe', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao' as const, maeId: null };
const ADMIN: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador', unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE' }], unidades: [RAIZ, ...EU_EXEMPLO.unidades] };
/** Gestor da 3ª SB (outro ramo) que aqui, na 1ª SB, só tem nível de cadastro: o gestor dele não vale nesta unidade. */
const GESTOR_DE_OUTRA: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-3sb', unidadeSigla: '3ª SB' }, { papel: 'escalante', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }],
  unidades: [...EU_EXEMPLO.unidades, { id: 'u-3sb', sigla: '3ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '3ª SB'], nivel: 4, tipo: 'secao', maeId: null }],
};
const MES = mesAtual();
const PROXIMO = somarMeses(MES, 1);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** '2026-12' -> 'dez/2026' (a marca escrita como o plano pede) */
const barra = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`;

const linha = (e: Partial<LinhaEscala> = {}): LinhaEscala => ({ id: 'h1', nome: 'Ordinário CBMPE', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', herdadoDe: 'CBMPE', ...e });
const PROPRIA = linha({ id: 'p1', nome: 'Ordinário 1ª SB', herdadoDe: null });
const ficha = (e: Partial<Escala> = {}): Escala => ({
  id: 'h1', nome: 'Ordinário CBMPE', titulo: 'ESCALA ORDINÁRIO', militaresDoc: 'todos', diasDoc: 'todos', resumoPorMilitar: true, servicoNoPdf: true, assinante: null, assinanteFuncao: null, ativa: true, montaBlocosVoluntariado: true,
  distribuicao: 'pre_escala', servicos: [{ id: 's1', nome: 'Pronto', cor: '#2F8F5B', ativo: true }], faixas: [], comLetra: true, vinculos: [], herdadoDe: 'CBMPE', ...e,
});

/** A API com a lista que o teste puder trocar: o `corpo` é lido a cada pedido, e a tela relê a lista depois de desligar ou religar. */
function api(eu: EuDaApi, estado: { linhas: LinhaEscala[]; ficha?: Escala }, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/escalas': { status: 200, get corpo() { return estado.linhas; } },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] },
    'GET /api/escalas/h1': { status: 200, get corpo() { return estado.ficha ?? ficha(); } },
    'GET /api/escalas/p1': { status: 200, corpo: ficha({ id: 'p1', nome: 'Ordinário 1ª SB', herdadoDe: null }) },
    ...extra,
  });
}
/** A lista de escalas (a coluna da esquerda), quando já está na tela. */
const lista = async () => within(await waitFor(() => {
  const ul = document.querySelector<HTMLElement>('[data-lista-rolavel]');
  if (!ul) throw new Error('a lista ainda não está na tela');
  return ul;
}));

describe('6.322: desligar e religar a escala herdada na tela Escalas', () => {
  it('a herdada tem "Desligar nesta unidade"; confirmar com o mês manda o POST e a escala sai da lista', async () => {
    const estado = { linhas: [linha(), PROPRIA] };
    const f = api(GESTOR, estado, {
      'POST /api/unidades/u-1sb/escalas/h1/desligar': { status: 200, get corpo() { estado.linhas = [linha({ desligada: { desde: MES, por: null } }), PROPRIA]; return estado.linhas[0]; } },
    });
    abrir('/escalas/h1');
    expect(await (await lista()).findByRole('link', { name: /Ordinário CBMPE/ })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Desligar nesta unidade' }));
    // o campo do mês começa no mês corrente
    expect(screen.getByLabelText('Desligar a partir de')).toHaveValue(MES);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar o desligamento de Ordinário CBMPE' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/escalas/h1/desligar')).toEqual({ aPartirDe: MES }));
    // a lista não a traz mais (ela só volta em "Mostrar desativadas"), e a própria continua
    await waitFor(async () => expect((await lista()).queryByRole('link', { name: /Ordinário CBMPE/ })).toBeNull());
    expect((await lista()).getByRole('link', { name: /Ordinário 1ª SB/ })).toBeInTheDocument();
    // a lista da tela pede as desligadas, para o "Mostrar desativadas"
    expect(f.mock.calls.some(([url]) => String(url).includes('/api/unidades/u-1sb/escalas?comDesligadas=1'))).toBe(true);
    // a ficha segue aberta e agora oferece o religar
    expect(await screen.findByText(`Desligada aqui desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Religar' })).toBeInTheDocument();
  });

  it('a desligada aparece com "Mostrar desativadas" e a marca, e "Religar" manda o POST', async () => {
    const estado = { linhas: [linha({ desligada: { desde: MES, por: null } }), PROPRIA] };
    const f = api(GESTOR, estado, {
      'POST /api/unidades/u-1sb/escalas/h1/religar': { status: 200, get corpo() { estado.linhas = [linha(), PROPRIA]; return estado.linhas[0]; } },
    });
    abrir('/escalas');
    expect(await (await lista()).findByRole('link', { name: /Ordinário 1ª SB/ })).toBeInTheDocument();
    expect((await lista()).queryByRole('link', { name: /Ordinário CBMPE/ })).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar desativadas' }));
    const item = await (await lista()).findByRole('link', { name: /Ordinário CBMPE/ });
    expect(within(item).getByText(`Desligada aqui desde ${barra(MES)}`)).toBeInTheDocument();
    await userEvent.click(item);
    await userEvent.click(await screen.findByRole('button', { name: 'Religar' }));
    expect(screen.getByLabelText('Religar a partir de')).toHaveValue(MES);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar o religamento de Ordinário CBMPE' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/escalas/h1/religar')).toEqual({ aPartirDe: MES }));
    // religada, ela volta à lista ativa, sem a marca
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desligar nesta unidade' })).toBeInTheDocument());
    expect(screen.queryByText(/Desligada aqui/)).toBeNull();
  });

  it('a desligada por uma de cima mostra a marca da sigla, sem botão', async () => {
    api(GESTOR, { linhas: [linha({ desligada: { desde: MES, por: '2º GB' } }), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByText(`Desligada pelo 2º GB desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Religar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desligar nesta unidade' })).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar desativadas' }));
    expect(await within(await (await lista()).findByRole('link', { name: /Ordinário CBMPE/ })).findByText(`Desligada pelo 2º GB desde ${barra(MES)}`)).toBeInTheDocument();
  });

  it('a escala própria não tem o botão', async () => {
    api(GESTOR, { linhas: [linha(), PROPRIA] });
    abrir('/escalas/p1');
    expect(await screen.findByRole('button', { name: 'Desativar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desligar nesta unidade' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Religar' })).toBeNull();
  });

  it('quem só tem nível de cadastro não vê os botões, mas vê a marca', async () => {
    api(EU_EXEMPLO, { linhas: [linha({ desligada: { desde: MES, por: null } }), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByText(`Desligada aqui desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Religar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desligar nesta unidade' })).toBeNull();
  });

  it('sem desligamento, o escalante não vê o botão e o administrador vê', async () => {
    api(EU_EXEMPLO, { linhas: [linha(), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByRole('heading', { name: 'Ordinário CBMPE' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desligar nesta unidade' })).toBeNull();
  });

  it('o administrador também desliga', async () => {
    api(ADMIN, { linhas: [linha(), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByRole('button', { name: 'Desligar nesta unidade' })).toBeInTheDocument();
  });

  it('o gestor de outra unidade, que aqui só tem nível de cadastro, não vê o botão (a API daria 403)', async () => {
    api(GESTOR_DE_OUTRA, { linhas: [linha(), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByRole('heading', { name: 'Ordinário CBMPE' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desligar nesta unidade' })).toBeNull();
  });

  it('o gestor de outra unidade, com o desligamento feito, também não vê o Religar, só a marca', async () => {
    api(GESTOR_DE_OUTRA, { linhas: [linha({ desligada: { desde: MES, por: null } }), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByText(`Desligada aqui desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Religar' })).toBeNull();
  });

  it('o religar marcado para um mês futuro: a ficha e a lista dizem "Volta a valer em <mês>/<ano>"', async () => {
    const volta = somarMeses(MES, 2);
    api(GESTOR, { linhas: [linha({ desligada: { desde: MES, por: null, ate: volta } }), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByText(`Desligada aqui desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(`Volta a valer em ${barra(volta)}`, { selector: 'p' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar desativadas' }));
    const item = await (await lista()).findByRole('link', { name: /Ordinário CBMPE/ });
    expect(within(item).getByText(`Volta a valer em ${barra(volta)}`)).toBeInTheDocument();
  });

  it('sem religar marcado (o desligamento aberto), nada diz "Volta a valer"', async () => {
    api(GESTOR, { linhas: [linha({ desligada: { desde: MES, por: null, ate: null } }), PROPRIA] });
    abrir('/escalas/h1');
    expect(await screen.findByText(`Desligada aqui desde ${barra(MES)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText(/Volta a valer/)).toBeNull();
  });

  it('a que desliga num mês futuro fica na lista ativa com a marca e pode ser religada', async () => {
    const f = api(GESTOR, { linhas: [linha({ desligada: { desde: PROXIMO, por: null } }), PROPRIA] });
    abrir('/escalas');
    const item = await (await lista()).findByRole('link', { name: /Ordinário CBMPE/ });
    expect(within(item).getByText(`Desliga aqui a partir de ${barra(PROXIMO)}`)).toBeInTheDocument();
    await userEvent.click(item);
    expect(await screen.findByText(`Desliga aqui a partir de ${barra(PROXIMO)}`, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Religar' })).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/escalas/h1/religar')).toBe(0);
  });

  it('a recusa da API aparece junto do campo, e Cancelar fecha o campo sem mandar nada', async () => {
    const f = api(GESTOR, { linhas: [linha(), PROPRIA] }, { 'POST /api/unidades/u-1sb/escalas/h1/desligar': { status: 409, corpo: { erro: 'Esta escala já está desligada nesta unidade.' } } });
    abrir('/escalas/h1');
    await userEvent.click(await screen.findByRole('button', { name: 'Desligar nesta unidade' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar o desligamento de Ordinário CBMPE' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta escala já está desligada nesta unidade.');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Desligar a partir de')).toBeNull();
    expect(screen.getByRole('button', { name: 'Desligar nesta unidade' })).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/escalas/h1/desligar')).toBe(1);
  });
});
