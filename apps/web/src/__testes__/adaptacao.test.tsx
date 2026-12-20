import type { Escala, FichaGuarnicao, LinhaEscala, LinhaGuarnicao, Servico } from 'contratos';
import { mesPorExtenso, somarMeses } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.98.6, Tarefa 5: adaptar, desfazer e travar o item nas fichas, e as marcas nas listas. Dados fictícios.
const MES = mesAtual();
const PROX = somarMeses(MES, 1);
const servico = (s: Partial<Servico> = {}): Servico => ({ id: 's9', nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, fixo: false, turnos: [], ...s });
const HERDADO = servico({ herdadoDe: '2º GB', podeAdaptar: true });
const COPIA = servico({ id: 'c1', herdadoDe: null, adaptacao: { origemId: 's9', origemNome: 'Pronto', de: '2º GB', desde: PROX, ate: null } });
const PROPRIO = servico({ id: 's1', nome: 'Bioma', tipo: 'diaria', herdadoDe: null, trava: { unidadeId: 'u-1sb', travadoPor: null, travaPropria: false, temaTravado: false, podeTravar: true } });

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: [] },
    ...extra,
  });
}
const ficha = () => document.querySelector<HTMLElement>('[data-ficha]')!;
const adaptarBotao = () => screen.findByRole('button', { name: 'Adaptar para 1ª SB' });

describe('adaptar um cadastro herdado (6.98.6)', () => {
  it('o diálogo pergunta o mês e o nome, chama a rota e abre a ficha da cópia', async () => {
    const f = api({ 'GET /api/servicos/s9': { status: 200, corpo: HERDADO }, 'POST /api/servicos/s9/adaptar': { status: 201, corpo: { id: 'c1' } }, 'GET /api/servicos/c1': { status: 200, corpo: COPIA } });
    const router = abrir('/servicos/s9');
    await userEvent.click(await adaptarBotao());
    const janela = await screen.findByRole('dialog', { name: 'Adaptar para 1ª SB' });
    const meses = within(janela).getByLabelText('A partir de') as HTMLSelectElement;
    expect(meses.options).toHaveLength(12);
    expect(meses.value).toBe(PROX);
    expect(meses.options[0]!.textContent).toBe(mesPorExtenso(MES));
    expect(within(janela).getByLabelText('Nome')).toHaveValue('Pronto');
    await userEvent.click(within(janela).getByRole('button', { name: 'Adaptar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/servicos/s9/adaptar')).toEqual({ unidadeId: 'u-1sb', desde: PROX, nome: 'Pronto' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servicos/c1'));
  });

  it('a recusa aparece no diálogo, que continua aberto', async () => {
    api({ 'GET /api/servicos/s9': { status: 200, corpo: HERDADO }, 'POST /api/servicos/s9/adaptar': { status: 409, corpo: { erro: 'Já existe um cadastro com esse nome.' } } });
    abrir('/servicos/s9');
    await userEvent.click(await adaptarBotao());
    const janela = await screen.findByRole('dialog', { name: 'Adaptar para 1ª SB' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Adaptar' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Já existe um cadastro com esse nome.');
    expect(screen.getByRole('dialog', { name: 'Adaptar para 1ª SB' })).toBeInTheDocument();
  });

  it('já adaptado: em vez do botão, o caminho para a adaptação', async () => {
    api({ 'GET /api/servicos/s9': { status: 200, corpo: servico({ herdadoDe: '2º GB', adaptacaoDaUnidade: { id: 'c1' } }) } });
    abrir('/servicos/s9');
    expect(await screen.findByRole('link', { name: 'Ver a adaptação da 1ª SB' })).toHaveAttribute('href', '/servicos/c1');
    expect(screen.queryByRole('button', { name: /^Adaptar para/ })).toBeNull();
  });

  it('travado de cima: diz por quem, sem o botão', async () => {
    api({ 'GET /api/servicos/s9': { status: 200, corpo: servico({ herdadoDe: '2º GB', trava: { unidadeId: 'u-gb', travadoPor: { unidadeId: 'u-gb', rotulo: '2º GB' }, travaPropria: false, temaTravado: false, podeTravar: false } }) } });
    abrir('/servicos/s9');
    expect(await screen.findByText('Travado por 2º GB.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Adaptar para/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Travar este item|Tirar a trava/ })).toBeNull();
  });
});

describe('o serviço fixo (6.98.6)', () => {
  it('o diálogo não deixa mudar o nome', async () => {
    api({ 'GET /api/servicos/s9': { status: 200, corpo: { ...HERDADO, fixo: true } } });
    abrir('/servicos/s9');
    await userEvent.click(await adaptarBotao());
    const janela = await screen.findByRole('dialog', { name: 'Adaptar para 1ª SB' });
    expect(within(janela).getByLabelText('Nome')).toBeDisabled();
    expect(within(janela).getByText('Serviço fixo do sistema: a cópia leva o mesmo nome.')).toBeInTheDocument();
  });
});

describe('a escala do mês com a adaptação (6.98.6)', () => {
  const doMes = (id: string, mes: string) => ({ escalaId: id, unidadeId: 'u-1sb', nome: id, mes, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false });
  const linhas: LinhaEscala[] = [
    { id: 'e-sb', nome: 'Ordinário da SB', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', adaptacao: { origemId: 'e-gb', origemNome: 'Ordinário', de: '2º GB', desde: PROX, ate: null } },
    { id: 'e-gb', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', herdadoDe: '2º GB' },
  ];
  const rotas = (mes: string) => api({
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: linhas },
    [`GET /api/escalas/e-gb/mes/${mes}`]: { status: 200, corpo: doMes('e-gb', mes) },
    [`GET /api/escalas/e-sb/mes/${mes}`]: { status: 200, corpo: doMes('e-sb', mes) },
  });
  const urls = (f: ReturnType<typeof simularApi>) => f.mock.calls.map((c) => String(c[0]));

  it('antes do início abre a de cima e não oferece a cópia; a lista é pedida pelo mês', async () => {
    const f = rotas(MES);
    abrir(`/escala-do-mes?mes=${MES}`);
    await waitFor(() => expect(urls(f).some((u) => u.includes(`/api/escalas/e-gb/mes/${MES}`))).toBe(true));
    expect(urls(f).some((u) => u.includes('/api/escalas/e-sb/mes/'))).toBe(false);
    expect(urls(f).some((u) => u.includes(`/api/unidades/u-1sb/escalas?mes=${MES}`))).toBe(true);
    expect(within(await screen.findByLabelText('Escala')).queryByRole('option', { name: 'Ordinário da SB' })).toBeNull();
  });

  it('no mês em que a cópia vale, ela é a que abre', async () => {
    const f = rotas(PROX);
    abrir(`/escala-do-mes?mes=${PROX}`);
    await waitFor(() => expect(urls(f).some((u) => u.includes(`/api/escalas/e-sb/mes/${PROX}`))).toBe(true));
  });
});

describe('a ficha da adaptação (6.98.6)', () => {
  it('diz de quem é e desde quando, e oferece desfazer', async () => {
    api({ 'GET /api/servicos/c1': { status: 200, corpo: COPIA } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`Adaptado de Pronto (2º GB). Vale de ${mesPorExtenso(PROX)} em diante.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer a adaptação' })).toBeInTheDocument();
    expect(screen.queryByText(/^Guardada a partir de/)).toBeNull();
  });

  it('desfeita: diz o intervalo, sem o botão; guardada: avisa desde quando', async () => {
    api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, adaptacao: { ...COPIA.adaptacao!, desde: MES, ate: PROX }, guardada: { por: '2º GB', aPartirDe: PROX } } } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`Adaptado de Pronto (2º GB). Vale de ${mesPorExtenso(MES)} a ${mesPorExtenso(PROX)}.`)).toBeInTheDocument();
    expect(screen.getByText(`Guardada a partir de ${mesPorExtenso(PROX)}: 2º GB travou o cadastro de origem. Enquanto a trava estiver, vale o de 2º GB.`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer a adaptação' })).toBeNull();
  });

  it('desfazer pergunta o mês e, apagada, volta para a ficha da origem', async () => {
    const f = api({ 'GET /api/servicos/c1': { status: 200, corpo: COPIA }, 'POST /api/servicos/c1/desfazer-adaptacao': { status: 200, corpo: { id: 'c1', apagada: true } }, 'GET /api/servicos/s9': { status: 200, corpo: HERDADO } });
    const router = abrir('/servicos/c1');
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer a adaptação' }));
    const janela = await screen.findByRole('dialog', { name: 'Desfazer a adaptação' });
    const meses = within(janela).getByLabelText('Deixa de valer a partir de') as HTMLSelectElement;
    expect(meses.value).toBe(PROX);
    expect(within(janela).getByText('Ela ainda não terá começado a valer: é apagada.')).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Desfazer a adaptação' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/servicos/c1/desfazer-adaptacao')).toEqual({ desde: PROX }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/servicos/s9'));
  });
});

describe('a trava do item na ficha da dona (6.98.6)', () => {
  it('trava e tira a trava deste item', async () => {
    let travado = false;
    const f = api({
      'GET /api/servicos/s1': { status: 200, corpo: PROPRIO },
      'POST /api/unidades/u-1sb/travas': { status: 201, corpo: {} },
      'DELETE /api/unidades/u-1sb/travas/servicos': { status: 200, corpo: {} },
    });
    abrir('/servicos/s1');
    f.mockImplementation((async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada instanceof Request ? entrada.url : entrada);
      const metodo = (init?.method ?? 'GET').toUpperCase();
      const caminho = new URL(url, 'http://localhost').pathname;
      const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
      if (caminho === '/api/eu') return json(EU_EXEMPLO);
      if (caminho === '/api/servicos/s1') return json({ ...PROPRIO, trava: { ...PROPRIO.trava!, travaPropria: travado } });
      if (caminho === '/api/unidades/u-1sb/travas' && metodo === 'POST') { travado = true; return json({}, 201); }
      if (caminho === '/api/unidades/u-1sb/travas/servicos' && metodo === 'DELETE') { travado = false; return json({}); }
      return json([]);
    }) as typeof fetch);
    await userEvent.click(await screen.findByRole('button', { name: 'Travar este item' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/travas')).toEqual({ assunto: 'servicos', itemId: 's1' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tirar a trava deste item' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/travas/servicos')).toBe(1));
    expect(f.mock.calls.some((c) => String(c[0]).includes('/travas/servicos?item=s1'))).toBe(true);
  });

  it('com o tema travado, só a nota', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: { ...PROPRIO, trava: { ...PROPRIO.trava!, travaPropria: true, temaTravado: true } } } });
    abrir('/servicos/s1');
    expect(await screen.findByText('O tema inteiro está travado nesta unidade.')).toBeInTheDocument();
    expect(within(ficha()).queryByRole('button', { name: /Travar este item|Tirar a trava/ })).toBeNull();
  });
});

describe('as fichas da guarnição e da escala também (6.98.6)', () => {
  it('o modelo herdado oferece adaptar', async () => {
    const g: FichaGuarnicao = { id: 'g9', nome: 'ABT', desativadaAPartirDe: null, herdadoDe: '2º GB', podeAdaptar: true, usadaEm: [], versoes: [{ vigencia: '2026-01', viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] }] };
    api({ 'GET /api/guarnicoes/g9': { status: 200, corpo: g } });
    abrir('/configuracoes/modelos-de-guarnicao/g9');
    expect(await adaptarBotao()).toBeInTheDocument();
  });

  it('a escala adaptada diz de quem é', async () => {
    const e: Escala = { id: 'e1', nome: 'Ordinário', titulo: 'ESCALA', militaresDoc: 'todos', diasDoc: 'todos', resumoPorMilitar: true, servicoNoPdf: true, assinante: null, assinanteFuncao: null, ativa: true, montaBlocosVoluntariado: true, distribuicao: 'pre_escala', servicos: [], faixas: [], comLetra: false, vinculos: [], adaptacao: { origemId: 'e9', origemNome: 'Ordinário do GB', de: '2º GB', desde: MES, ate: null } };
    api({ 'GET /api/escalas/e1': { status: 200, corpo: e } });
    abrir('/escalas/e1');
    expect(await screen.findByText(`Adaptado de Ordinário do GB (2º GB). Vale de ${mesPorExtenso(MES)} em diante.`)).toBeInTheDocument();
  });
});

describe('as marcas nas listas (6.98.6)', () => {
  const marcas = { adaptacao: { origemId: 'x', origemNome: 'X', de: '2º GB', desde: MES, ate: null }, guardadoPor: '2º GB' };
  const confere = async (nome: string) => {
    const item = (await screen.findByText(nome)).closest('li')!;
    expect(within(item).getByText('adaptado de 2º GB')).toBeInTheDocument();
    expect(within(item).getByText('guardado')).toBeInTheDocument();
  };

  it('serviços', async () => {
    api({ 'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [servico({ ...marcas })] } });
    abrir('/servicos');
    await confere('Pronto');
  });
  it('escalas', async () => {
    const linha: LinhaEscala = { id: 'e1', nome: 'Rotina', ativa: true, servicos: [], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', ...marcas };
    api({ 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [linha] } });
    abrir('/escalas');
    await confere('Rotina');
  });
  it('modelos de guarnição', async () => {
    const linha: LinhaGuarnicao = { id: 'g1', nome: 'Viatura', viatura: null, prioridade: 1, ativa: true, minimo: 0, maximo: 0, aPartirDe: null, ...marcas };
    api({ 'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [linha] } });
    abrir('/configuracoes?aba=modelos');
    await confere('Viatura');
  });
});
