import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AlcanceDaMissao, MinhasMissoes, MissaoEnviada } from 'contratos';
import { describe, expect, it } from 'vitest';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, chamadasA, corpoEnviado, escolherNaArvore, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.102.4, Tarefa 6: "Nova missão" e a tela "Missões que cadastrei". Nomes fictícios.
fixarHoje('2026-12-01');

const SB = 'u-1sb';
const SUB = 'u-sub';
const GB = 'u-gb';
const UNIDADES = [
  { id: GB, sigla: '2º GB', nome: '2º Grupamento', tipoNome: 'Grupamento', nivel: 0, maeId: null },
  { id: SB, sigla: '1ª SB', nome: '1ª Seção', tipoNome: 'Seção', nivel: 1, maeId: GB },
  { id: SUB, sigla: 'SUB', nome: 'Subseção', tipoNome: 'Seção', nivel: 2, maeId: SB },
];
const ALCANCE: AlcanceDaMissao = {
  unidades: [
    { id: GB, rotulo: '2º GB', comNivel: false, alcancaAsDeBaixo: false },
    { id: SB, rotulo: '1ª SB', comNivel: true, alcancaAsDeBaixo: true },
    { id: SUB, rotulo: 'SUB', comNivel: true, alcancaAsDeBaixo: true },
  ],
  equipes: [{ id: 'eq-a', nome: 'Alfa' }, { id: 'eq-b', nome: 'Bravo' }],
};
const PESSOAS = [{ militarId: 'm-ana', posto: 'SD', nomeGuerra: 'ANA', lotacao: '1ª SB / 2º GB' }, { militarId: 'm-beto', posto: 'CB', nomeGuerra: 'BETO', lotacao: 'SUB' }];
const minhas = (extra: Partial<MinhasMissoes> = {}): MinhasMissoes => ({ abertas: [], cumpridas: [], podeCadastrar: true, cadastrei: false, ...extra });
const M1: string = '11111111-1111-4111-8111-111111111111';
const UUIDS = { 'm-ana': '22222222-2222-4222-8222-222222222222', 'm-beto': '33333333-3333-4333-8333-333333333333' };

type Rotas = Parameters<typeof simularApi>[0];
const ids = {
  gb: '44444444-4444-4444-8444-444444444444',
  sb: '55555555-5555-4555-8555-555555555555',
  sub: '66666666-6666-4666-8666-666666666666',
  alfa: '77777777-7777-4777-8777-777777777777',
};
/** O contrato confere os identificadores: o cenário troca os apelidos por uuids. */
const comIds = <T,>(x: T): T => JSON.parse(JSON.stringify(x).replaceAll('"u-gb"', `"${ids.gb}"`).replaceAll('"u-1sb"', `"${ids.sb}"`).replaceAll('"u-sub"', `"${ids.sub}"`).replaceAll('"eq-a"', `"${ids.alfa}"`).replaceAll('"m-ana"', `"${UUIDS['m-ana']}"`).replaceAll('"m-beto"', `"${UUIDS['m-beto']}"`)) as T;

function rotas(extra: Rotas = {}, quadro: MinhasMissoes = minhas()): Rotas {
  return {
    '/api/eu': { status: 200, corpo: comIds(EU_EXEMPLO) },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/missoes': { status: 200, corpo: quadro },
    'GET /api/missoes/automaticas': { status: 200, corpo: [] },
    'GET /api/missoes/alcance': { status: 200, corpo: comIds(ALCANCE) },
    'GET /api/missoes/alcance/militares': { status: 200, corpo: comIds(PESSOAS) },
    'GET /api/consulta/unidades': { status: 200, corpo: comIds(UNIDADES) },
    'POST /api/missoes': { status: 201, corpo: { id: M1, destinatarios: 12 } },
    ...extra,
  };
}
async function abrirJanela(extra: Rotas = {}) {
  const fetchFalso = simularApi(rotas(extra));
  abrir('/');
  const painel = await screen.findByRole('region', { name: 'Missões' });
  await userEvent.click(within(painel).getByRole('button', { name: 'Nova missão' }));
  const janela = await screen.findByRole('dialog', { name: 'Nova missão' });
  await waitFor(() => expect(within(janela).getByRole('combobox', { name: 'Em nome de' })).toHaveTextContent('1ª SB'));
  return { fetchFalso, painel, janela };
}
const preencher = async (janela: HTMLElement) => userEvent.type(within(janela).getByLabelText('O que fazer'), 'Entregar o relatório');
const paraQuem = (janela: HTMLElement, nome: string) => userEvent.click(within(janela).getByRole('radio', { name: nome }));
const cadastrar = (janela: HTMLElement) => userEvent.click(within(janela).getByRole('button', { name: 'Cadastrar missão' }));
const procurar = async (janela: HTMLElement, rotulo: string, texto: string, pessoa: string) => {
  await userEvent.type(within(janela).getByRole('searchbox', { name: rotulo }), texto);
  await userEvent.click(await within(janela).findByRole('button', { name: new RegExp(`^${pessoa}`) }));
};

describe('a janela "Nova missão" (6.102.4)', () => {
  const base = { unidadeId: ids.sb, texto: 'Entregar o relatório', prazo: null, modo: 'cada_um' };
  const casos: [string, (janela: HTMLElement) => Promise<void>, object][] = [
    ['uma pessoa', async (j) => { await paraQuem(j, 'Uma pessoa'); await procurar(j, 'Pessoa', 'ana', 'SD ANA'); }, { destino: { tipo: 'pessoa', militarId: UUIDS['m-ana'] } }],
    ['uma unidade', async (j) => { await paraQuem(j, 'Uma unidade'); }, { destino: { tipo: 'unidade', unidadeId: ids.sb, soAUnidade: false } }],
    ['uma equipe do Pronto', async (j) => {
      await paraQuem(j, 'Uma equipe do Pronto');
      await userEvent.selectOptions(within(j).getByRole('combobox', { name: 'Equipe' }), 'Alfa');
      await userEvent.click(within(j).getByRole('checkbox', { name: 'Só esta unidade' }));
    }, { destino: { tipo: 'equipe', unidadeId: ids.sb, equipeId: ids.alfa, soAUnidade: true } }],
    ['um nível de acesso', async (j) => {
      await paraQuem(j, 'Um nível de acesso');
      await userEvent.click(within(j).getByRole('radio', { name: 'Auxiliar administrativo' }));
    }, { destino: { tipo: 'nivel', unidadeId: ids.sb, papel: 'escalante', soAUnidade: false } }],
    ['pessoas escolhidas, uma vez basta e com prazo', async (j) => {
      await userEvent.click(within(j).getByRole('radio', { name: 'Uma vez basta' }));
      await userEvent.type(within(j).getByLabelText(/Prazo/), '2026-12-10');
      await paraQuem(j, 'Escolher pessoas');
      await procurar(j, 'Pessoas', 'ana', 'SD ANA');
      await procurar(j, 'Pessoas', 'bet', 'CB BETO');
    }, { modo: 'uma_vez', prazo: '2026-12-10', destino: { tipo: 'lista', militarIds: [UUIDS['m-ana'], UUIDS['m-beto']] } }],
  ];

  it.each(casos)('a janela manda o destino certo: %s', async (_, escolher, esperado) => {
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela);
    await escolher(janela);
    await cadastrar(janela);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, 'POST /api/missoes')).toEqual({ ...base, ...esperado });
    expect(await screen.findByText('Missão cadastrada para 12 militares.')).toBeInTheDocument();
  });

  it('"Escolher pessoas": a lotação de cada pessoa é o rótulo que a API manda (6.114)', async () => {
    const { janela } = await abrirJanela();
    await paraQuem(janela, 'Escolher pessoas');
    await userEvent.type(within(janela).getByRole('searchbox', { name: 'Pessoas' }), 'ana');
    expect(await within(janela).findByRole('button', { name: /^SD ANA/ })).toHaveTextContent('1ª SB / 2º GB');
  });

  it('um militar só no aviso; o padrão é cada um cumpre a sua', async () => {
    const { janela } = await abrirJanela({ 'POST /api/missoes': { status: 201, corpo: { id: M1, destinatarios: 1 } } });
    expect(within(janela).getByRole('radio', { name: 'Cada um cumpre a sua' })).toBeChecked();
    await preencher(janela);
    await paraQuem(janela, 'Uma unidade');
    await cadastrar(janela);
    expect(await screen.findByText('Missão cadastrada para 1 militar.')).toBeInTheDocument();
  });

  it('o que falta é dito antes de enviar', async () => {
    const { fetchFalso, janela } = await abrirJanela();
    await cadastrar(janela);
    expect(within(janela).getByText('Escreva o que fazer.')).toBeInTheDocument();
    expect(within(janela).getByText('Escolha a pessoa.')).toBeInTheDocument();
    await preencher(janela);
    await userEvent.type(within(janela).getByLabelText(/Prazo/), '2026-11-30');
    await paraQuem(janela, 'Escolher pessoas');
    await cadastrar(janela);
    expect(within(janela).getByText('A data já passou.')).toBeInTheDocument();
    expect(within(janela).getByText('Escolha ao menos uma pessoa.')).toBeInTheDocument();
    await paraQuem(janela, 'Uma equipe do Pronto');
    await cadastrar(janela);
    expect(within(janela).getByText('Escolha a equipe.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, 'POST /api/missoes')).toBe(0);
  });

  it('numa unidade sem as de baixo no alcance, "Só esta unidade" fica marcada e parada', async () => {
    const { fetchFalso, janela } = await abrirJanela();
    await preencher(janela);
    await paraQuem(janela, 'Uma unidade');
    await escolherNaArvore(within(janela).getByRole('combobox', { name: 'Unidade' }), /^2º GB/);
    const so = within(janela).getByRole('checkbox', { name: 'Só esta unidade' });
    expect(so).toBeChecked();
    expect(so).toBeDisabled();
    await cadastrar(janela);
    await waitFor(() => expect(chamadasA(fetchFalso, 'POST /api/missoes')).toBe(1));
    expect(corpoEnviado(fetchFalso, 'POST /api/missoes')).toMatchObject({ destino: { tipo: 'unidade', unidadeId: ids.gb, soAUnidade: true } });
  });

  it('a recusa fica na janela', async () => {
    const { janela } = await abrirJanela({ 'POST /api/missoes': { status: 403, corpo: { erro: 'Você não pode mandar missão para parte dessas pessoas.' } } });
    await preencher(janela);
    await paraQuem(janela, 'Uma unidade');
    await cadastrar(janela);
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Você não pode mandar missão para parte dessas pessoas.');
    expect(screen.getByRole('dialog', { name: 'Nova missão' })).toBeInTheDocument();
    expect(within(janela).getByLabelText('O que fazer')).toHaveValue('Entregar o relatório');
  });

  it('quem não pode cadastrar não vê Nova missão', async () => {
    simularApi(rotas({}, minhas({ podeCadastrar: false })));
    abrir('/');
    const painel = await screen.findByRole('region', { name: 'Missões' });
    expect(within(painel).queryByRole('button', { name: 'Nova missão' })).toBeNull();
    expect(within(painel).queryByRole('link', { name: 'Acompanhar as que cadastrei' })).toBeNull();
  });

  it('quem cadastrou acompanha pelo painel', async () => {
    simularApi(rotas({}, minhas({ cadastrei: true })));
    abrir('/');
    const painel = await screen.findByRole('region', { name: 'Missões' });
    expect(within(painel).getByRole('link', { name: 'Acompanhar as que cadastrei' })).toHaveAttribute('href', '/missoes?aba=cadastrei');
  });
});

describe('a tela "Missões que cadastrei" (6.102.4)', () => {
  const pessoa = (id: string, nome: string, cumpridaEm: string | null = null, possoDesmarcar = false) => ({ militarId: id, posto: 'SD', nomeGuerra: nome, cumpridaEm, possoDesmarcar });
  const enviada = (extra: Partial<MissaoEnviada> = {}): MissaoEnviada => ({
    id: M1, texto: 'Conferir os extintores', prazo: '2026-12-04', atrasada: false, modo: 'cada_um', paraQuem: '3 pessoas', criadaEm: '2026-12-01T12:00:00.000Z', cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false,
    destinatarios: [pessoa('m-ana', 'ANA'), pessoa('m-beto', 'BETO'), pessoa('m-caio', 'CAIO', '2026-12-01T13:00:00.000Z', true)],
    ...extra,
  });
  const montar = (lista: MissaoEnviada[], extra: Rotas = {}) => {
    const r = rotas({ 'GET /api/missoes/enviadas': { status: 200, corpo: lista }, ...extra });
    const fetchFalso = simularApi(r);
    abrir('/missoes?aba=cadastrei');
    return { fetchFalso, rotas: r };
  };
  const cartao = async (texto = 'Conferir os extintores') => (await screen.findByRole('heading', { level: 2, name: texto })).closest('article')!;

  it('o título da aba é o da tela', () => {
    expect(tituloDaAba('/missoes')).toBe('Missões · Sistema de Gestão - 2º GB');
  });

  it('a tela mostra 1 de 3 cumpriram e deixa tirar da lista', async () => {
    const { fetchFalso, rotas: r } = montar([enviada()], { [`POST /api/missoes/${M1}/destinatarios/m-ana/tirar`]: { status: 204 }, [`POST /api/missoes/${M1}/cumprir`]: { status: 204 }, [`POST /api/missoes/${M1}/desmarcar`]: { status: 204 } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Missões' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Que cadastrei' })).toHaveAttribute('aria-pressed', 'true');
    const c = await cartao();
    expect(within(c).getByText('1 de 3 cumpriram')).toBeInTheDocument();
    expect(within(c).getByText('Para 3 pessoas, até sexta, 4')).toBeInTheDocument();
    expect(within(c).queryByText('SD ANA')).toBeNull();
    const ver = within(c).getByRole('button', { name: 'Ver as pessoas' });
    expect(ver).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(ver);
    const linhas = within(c).getAllByRole('listitem');
    expect(linhas).toHaveLength(3);
    expect(within(linhas[0]!).getByRole('button', { name: 'Marcar como cumprida' })).toBeInTheDocument();
    expect(within(linhas[2]!).getByRole('button', { name: 'Desmarcar' })).toBeInTheDocument();
    await userEvent.click(within(linhas[1]!).getByRole('button', { name: 'Marcar como cumprida' }));
    await waitFor(() => expect(chamadasA(fetchFalso, `POST /api/missoes/${M1}/cumprir`)).toBe(1));
    expect(corpoEnviado(fetchFalso, `POST /api/missoes/${M1}/cumprir`)).toEqual({ militarId: 'm-beto' });
    await userEvent.click(within(linhas[2]!).getByRole('button', { name: 'Desmarcar' }));
    await waitFor(() => expect(chamadasA(fetchFalso, `POST /api/missoes/${M1}/desmarcar`)).toBe(1));
    r['GET /api/missoes/enviadas'] = { status: 200, corpo: [enviada({ paraQuem: '2 pessoas', destinatarios: [pessoa('m-beto', 'BETO'), pessoa('m-caio', 'CAIO')] })] };
    await userEvent.click(within(linhas[0]!).getByRole('button', { name: 'Tirar da lista' }));
    await responderConfirmacao('Tirar da lista');
    await waitFor(() => expect(within(c).queryByText('SD ANA')).toBeNull());
    expect(chamadasA(fetchFalso, `POST /api/missoes/${M1}/destinatarios/m-ana/tirar`)).toBe(1);
  });

  it('na "uma vez basta": aguardando, ou quem cumpriu', async () => {
    const cumprida = enviada({ id: 'm2', texto: 'Lavar a viatura', modo: 'uma_vez', cumpridaEm: '2026-12-01T13:00:00.000Z', cumpridaPor: { militarId: 'm-ana', posto: 'SD', nomeGuerra: 'ANA' }, possoDesmarcar: true, destinatarios: [pessoa('m-beto', 'BETO'), pessoa('m-ana', 'ANA', '2026-12-01T13:00:00.000Z', true)] });
    montar([enviada({ modo: 'uma_vez', prazo: null, destinatarios: [pessoa('m-ana', 'ANA')] }), cumprida]);
    const a = await cartao();
    expect(within(a).getByText('Aguardando')).toBeInTheDocument();
    expect(within(a).getByText('Para 3 pessoas, sem prazo')).toBeInTheDocument();
    await userEvent.click(within(a).getByRole('button', { name: 'Ver as pessoas' }));
    // uma pessoa só: não há como tirar (para tirar todos, cancela-se)
    expect(within(a).queryByRole('button', { name: 'Tirar da lista' })).toBeNull();
    const b = await cartao('Lavar a viatura');
    expect(within(b).getByText('Cumprida por SD ANA')).toBeInTheDocument();
    await userEvent.click(within(b).getByRole('button', { name: 'Ver as pessoas' }));
    const linhas = within(b).getAllByRole('listitem');
    expect(within(linhas[0]!).queryByRole('button', { name: 'Marcar como cumprida' })).toBeNull();
    expect(within(linhas[1]!).getByRole('button', { name: 'Desmarcar' })).toBeInTheDocument();
  });

  it('cancelar pede confirmação', async () => {
    const { fetchFalso, rotas: r } = montar([enviada()], { [`POST /api/missoes/${M1}/cancelar`]: { status: 204 } });
    const c = await cartao();
    await userEvent.click(within(c).getByRole('button', { name: 'Cancelar missão' }));
    await responderConfirmacao('Cancelar');
    expect(chamadasA(fetchFalso, `POST /api/missoes/${M1}/cancelar`)).toBe(0);
    r['GET /api/missoes/enviadas'] = { status: 200, corpo: [] };
    await userEvent.click(within(c).getByRole('button', { name: 'Cancelar missão' }));
    await responderConfirmacao('Cancelar missão');
    expect(await screen.findByText('Você não cadastrou nenhuma missão.')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, `POST /api/missoes/${M1}/cancelar`)).toBe(1);
  });

  it('editar muda só o texto e o prazo', async () => {
    const { fetchFalso } = montar([enviada({ atrasada: true, prazo: '2026-11-30' })], { [`PATCH /api/missoes/${M1}`]: { status: 204 } });
    const c = await cartao();
    expect(within(c).getByText('Atrasada')).toBeInTheDocument();
    await userEvent.click(within(c).getByRole('button', { name: 'Editar' }));
    const janela = await screen.findByRole('dialog', { name: 'Editar missão' });
    expect(within(janela).queryByRole('radio')).toBeNull();
    expect(within(janela).queryByRole('combobox', { name: 'Em nome de' })).toBeNull();
    const texto = within(janela).getByLabelText('O que fazer');
    await userEvent.clear(texto);
    await userEvent.type(texto, 'Conferir os hidrantes');
    // o prazo vencido que não muda não é recusado
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(corpoEnviado(fetchFalso, `PATCH /api/missoes/${M1}`)).toEqual({ texto: 'Conferir os hidrantes', prazo: '2026-11-30' });
  });
});
