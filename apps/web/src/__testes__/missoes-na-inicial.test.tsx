import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GradeDoMes, MinhasMissoes, MissaoAutomatica, MissaoCadastrada, Permuta } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { linkDaAutomatica, prazoPorExtenso } from '@/lib/missoes';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.102.4, Tarefa 5: o painel das missões na tela inicial, o carimbo, o losango nas cartas e a permuta pelo endereço. Nomes fictícios.
fixarHoje('2026-12-01');

const GET = 'GET /api/missoes';
const AUTO = 'GET /api/missoes/automaticas';
const aberta = (extra: Partial<MissaoCadastrada> = {}): MissaoCadastrada => ({ id: 'm1', texto: 'Entregar o relatório', prazo: '2026-12-04', atrasada: false, modo: 'cada_um', autor: { posto: '1º SGT', nomeGuerra: 'FALCÃO' }, cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false, ...extra });
const minhas = (extra: Partial<MinhasMissoes> = {}): MinhasMissoes => ({ abertas: [], cumpridas: [], podeCadastrar: false, cadastrei: false, ...extra });
const AUTOMATICAS: MissaoAutomatica[] = [
  { tipo: 'permuta', permutaId: 'p-13', numero: 13, mes: '2026-12' },
  { tipo: 'vagas', mes: '2026-12', escalaId: 'e1', preenchidas: 41, obrigatorias: 44 },
  { tipo: 'instrucao', instrucaoId: 'i1', titulo: 'Salvamento aquático' },
  { tipo: 'telefone' },
];

type Rotas = Parameters<typeof simularApi>[0];
function montar(cadastradas: MinhasMissoes | Rotas[string], automaticas: MissaoAutomatica[] | Rotas[string] = [], extra: Rotas = {}) {
  const resposta = (x: unknown): Rotas[string] => (x === 'rede' || (typeof x === 'object' && x !== null && 'status' in x) ? (x as Rotas[string]) : { status: 200, corpo: x });
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    [GET]: resposta(cadastradas),
    [AUTO]: resposta(automaticas),
    ...extra,
  };
  const fetchFalso = simularApi(rotas);
  const router = abrir('/');
  return { rotas, fetchFalso, router };
}
const painel = () => screen.findByRole('region', { name: 'Missões' });
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('o prazo e o destino de cada automática (6.102.4)', () => {
  it('prazoPorExtenso', () => {
    expect(prazoPorExtenso('2026-12-04', '2026-12-01')).toBe('sexta, 4');
    expect(prazoPorExtenso('2027-01-04', '2026-12-28')).toBe('4/1');
    expect(prazoPorExtenso('2026-12-06', '2026-12-01')).toBe('domingo, 6');
  });

  it('cada automática leva à tela que a resolve', () => {
    expect(AUTOMATICAS.map(linkDaAutomatica)).toEqual([
      { to: '/grade', search: { mes: '2026-12', permuta: 'p-13' } },
      { to: '/escala-do-mes', search: { escala: 'e1', mes: '2026-12' } },
      { to: '/instrucoes' },
      { to: '/minha-ficha' },
    ]);
  });
});

describe('o painel das missões (6.102.4)', () => {
  it('o losango soma as automáticas e as cadastradas abertas', async () => {
    const { fetchFalso } = montar(minhas({ abertas: [aberta(), aberta({ id: 'm2', texto: 'Conferir o material', prazo: null, atrasada: true, autor: { posto: 'CAP', nomeGuerra: 'LIMA' } })] }), AUTOMATICAS);
    const p = await painel();
    // a instrução aparece para quem vê o módulo (no real, 6.205): quatro automáticas e duas cadastradas
    await waitFor(() => expect(within(p).getByRole('img', { name: '6 missões pendentes' })).toHaveTextContent('6'));
    expect(within(p).getByRole('link', { name: /Aprovar a permuta nº 13/ })).toHaveAttribute('href', '/grade?mes=2026-12&permuta=p-13');
    const vagas = within(p).getByRole('link', { name: /Preencher as vagas vazias de dezembro/ });
    expect(vagas).toHaveAttribute('href', '/escala-do-mes?escala=e1&mes=2026-12');
    expect(within(vagas).getByText('41/44')).toBeInTheDocument();
    expect(within(p).getByRole('link', { name: /Atualizar o telefone na ficha/ })).toHaveAttribute('href', '/minha-ficha');
    expect(within(p).getByRole('link', { name: /Ler a instrução "Salvamento aquático"/ })).toHaveAttribute('href', '/instrucoes');
    expect(within(p).getByText('Cadastrada por 1º SGT FALCÃO, até sexta, 4')).toBeInTheDocument();
    expect(within(p).getByText('Cadastrada por CAP LIMA, sem prazo')).toBeInTheDocument();
    expect(chamadasA(fetchFalso, AUTO)).toBe(1);
    const url = fetchFalso.mock.calls.map(([e]) => String(e)).find((u) => u.includes('/api/missoes/automaticas'))!;
    expect(url).toContain('unidade=u-1sb');
    expect(within(p).queryByText('Tudo em dia')).toBeNull();
  });

  it('atrasada mostra a marca', async () => {
    montar(minhas({ abertas: [aberta({ prazo: '2026-11-30', atrasada: true }), aberta({ id: 'm2', texto: 'Em dia' })] }));
    const p = await painel();
    const linhas = within(p).getAllByRole('listitem');
    expect(within(linhas[0]!).getByText('Atrasada')).toBeInTheDocument();
    expect(within(linhas[1]!).queryByText('Atrasada')).toBeNull();
    expect(within(linhas[0]!).getByText('Cadastrada por 1º SGT FALCÃO, até 30/11')).toBeInTheDocument();
  });

  it('o título Missões com o losango', async () => {
    montar(minhas({ abertas: [aberta(), aberta({ id: 'm2', texto: 'Conferir o material', prazo: null })] }), [{ tipo: 'telefone' }]);
    const p = await painel();
    const titulo = within(p).getByRole('heading', { level: 2, name: 'Missões' });
    expect(titulo).toHaveTextContent(/^Missões$/);
    // o losango fica ao lado do título, no mesmo cabeçalho, com as três pendentes (uma automática e duas cadastradas)
    await waitFor(() => expect(within(titulo.parentElement!).getByRole('img', { name: '3 missões pendentes' })).toHaveTextContent('3'));
    expect(within(p).queryByText(/Missões pendentes/)).toBeNull();
  });

  it('Cumpridas nas últimas 24 horas, cada uma com o carimbo Cumprida', async () => {
    montar(minhas({ cumpridas: [aberta({ id: 'm5', texto: 'Ler o aviso', cumpridaEm: '2026-12-01T11:00:00.000Z' }), aberta({ id: 'm6', texto: 'Lavar a viatura', cumpridaEm: '2026-12-01T10:00:00.000Z' })] }), []);
    const p = await painel();
    const lista = within(p).getByRole('list', { name: 'Cumpridas nas últimas 24 horas' });
    expect(within(p).getByRole('heading', { level: 3, name: 'Cumpridas nas últimas 24 horas' })).toBeInTheDocument();
    for (const item of within(lista).getAllByRole('listitem')) expect(within(item).getByText('Cumprida', { selector: '[data-carimbo="pequeno"]' })).toBeInTheDocument();
    expect(within(p).queryByText(/nesta semana/)).toBeNull();
  });

  it('Ver todas as missões leva à tela', async () => {
    montar(minhas(), []);
    const p = await painel();
    expect(within(p).getByRole('link', { name: 'Ver todas as missões' })).toHaveAttribute('href', '/missoes');
  });

  it('cumprir carimba, tira do contador e leva às cumpridas', async () => {
    const outra = aberta({ id: 'm2', texto: 'Conferir o material', prazo: null });
    const { rotas, fetchFalso } = montar(minhas({ abertas: [aberta(), outra] }), [], { 'POST /api/missoes/m1/cumprir': { status: 204 } });
    const p = await painel();
    rotas[GET] = { status: 200, corpo: minhas({ abertas: [outra], cumpridas: [aberta({ cumpridaEm: '2026-12-01T15:00:00.000Z', possoDesmarcar: true })] }) };
    await userEvent.click(within(p).getAllByRole('button', { name: 'Marcar como cumprida' })[0]!);
    await waitFor(() => expect(p.querySelector('[data-carimbo="grande"]')).not.toBeNull());
    expect(corpoEnviado(fetchFalso, 'POST /api/missoes/m1/cumprir')).toEqual({});
    await waitFor(() => expect(within(p).getByRole('img', { name: '1 missão pendente' })).toBeInTheDocument(), { timeout: 3000 });
    const cumpridas = within(p).getByRole('list', { name: 'Cumpridas nas últimas 24 horas' });
    expect(within(cumpridas).getByText('Entregar o relatório')).toBeInTheDocument();
    expect(cumpridas.querySelector('[data-carimbo="pequeno"]')).not.toBeNull();
    expect(within(cumpridas).getByRole('button', { name: 'Desmarcar' })).toBeInTheDocument();
    expect(p.querySelector('[data-carimbo="grande"]')).toBeNull();
    expect(within(p).getByRole('status')).toHaveTextContent('Missão cumprida: Entregar o relatório');
    // o foco passa para a próxima missão
    await waitFor(() => expect(within(p).getByRole('button', { name: 'Marcar como cumprida' })).toHaveFocus());
  });

  it('ao zerar, tudo em dia com a faixa passando uma vez; com menos movimento, sem passar', async () => {
    for (const calmo of [false, true]) {
      if (calmo) menosMovimento();
      const { rotas } = montar(minhas({ abertas: [aberta()] }), [], { 'POST /api/missoes/m1/cumprir': { status: 204 } });
      const p = await painel();
      expect(p.querySelector('[data-faixa-passa]')).toBeNull();
      rotas[GET] = { status: 200, corpo: minhas({ cumpridas: [aberta({ cumpridaEm: '2026-12-01T15:00:00.000Z' })] }) };
      await userEvent.click(within(p).getByRole('button', { name: 'Marcar como cumprida' }));
      expect(await within(p).findByText('Tudo em dia', undefined, { timeout: 3000 })).toBeInTheDocument();
      expect(within(p).getByText('Nenhuma missão pendente')).toBeInTheDocument();
      expect(p.querySelector('[data-faixa-refletiva]')).not.toBeNull();
      expect(p.querySelector('[data-faixa-passa]') !== null).toBe(!calmo);
      expect(within(p).queryByRole('img', { name: /missões pendentes|missão pendente/ })).toBeNull();
      document.body.innerHTML = '';
    }
  });

  it('tudo em dia só com as duas respostas; o militar comum vê o painel vazio', async () => {
    montar(minhas(), []);
    const p = await painel();
    expect(await within(p).findByText('Tudo em dia')).toBeInTheDocument();
    // sem ter acabado de zerar, a faixa fica parada
    expect(p.querySelector('[data-faixa-passa]')).toBeNull();
  });

  it('sem as automáticas o painel não diz tudo em dia', async () => {
    const { fetchFalso } = montar(minhas(), { status: 500, corpo: { erro: 'Falhou.' } });
    const p = await painel();
    await waitFor(() => expect(chamadasA(fetchFalso, AUTO)).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(within(p).queryByText('Tudo em dia')).toBeNull();
    expect(screen.queryByText('Falhou.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('com a falha das cadastradas o painel não aparece', async () => {
    const { fetchFalso } = montar({ status: 500, corpo: { erro: 'Falhou.' } }, AUTOMATICAS);
    await screen.findByRole('heading', { name: 'Módulos' });
    await waitFor(() => expect(chamadasA(fetchFalso, GET)).toBe(1));
    await waitFor(() => expect(document.querySelector('[data-lugar-das-missoes]')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Missões' })).toBeNull();
    expect(screen.queryByText('Falhou.')).toBeNull();
  });

  it('o painel se atualiza depois da recusa', async () => {
    const { rotas, fetchFalso } = montar(minhas({ abertas: [aberta()] }), [], { 'POST /api/missoes/m1/cumprir': { status: 404, corpo: { erro: 'Missão não encontrada.' } } });
    const p = await painel();
    rotas[GET] = { status: 200, corpo: minhas() };
    await userEvent.click(within(p).getByRole('button', { name: 'Marcar como cumprida' }));
    expect(await screen.findByText('Missão não encontrada.')).toBeInTheDocument();
    await waitFor(() => expect(within(p).queryByText('Entregar o relatório')).toBeNull());
    expect(chamadasA(fetchFalso, GET)).toBeGreaterThan(1);
    expect(p.querySelector('[data-carimbo="grande"]')).toBeNull();
  });

  it('as cumpridas: quem cumpriu na "uma vez basta", e desmarcar só quando pode', async () => {
    const dele = aberta({ id: 'm3', texto: 'Lavar a viatura', modo: 'uma_vez', cumpridaEm: '2026-12-01T10:00:00.000Z', cumpridaPor: { militarId: 'm-x', posto: 'CB', nomeGuerra: 'ALMEIDA' } });
    const minha = aberta({ id: 'm4', texto: 'Ler o aviso', cumpridaEm: '2026-12-01T11:00:00.000Z', possoDesmarcar: true });
    const { rotas, fetchFalso } = montar(minhas({ cumpridas: [minha, dele] }), [], { 'POST /api/missoes/m4/desmarcar': { status: 204 } });
    const p = await painel();
    const lista = within(p).getByRole('list', { name: 'Cumpridas nas últimas 24 horas' });
    const [primeira, segunda] = within(lista).getAllByRole('listitem');
    expect(within(segunda!).getByText('Cumprida por CB ALMEIDA')).toBeInTheDocument();
    expect(within(segunda!).queryByRole('button')).toBeNull();
    rotas[GET] = { status: 200, corpo: minhas({ abertas: [aberta({ id: 'm4', texto: 'Ler o aviso' })], cumpridas: [dele] }) };
    await userEvent.click(within(primeira!).getByRole('button', { name: 'Desmarcar' }));
    await waitFor(() => expect(within(p).getByRole('button', { name: 'Marcar como cumprida' })).toBeInTheDocument());
    expect(chamadasA(fetchFalso, 'POST /api/missoes/m4/desmarcar')).toBe(1);
  });

  it('a carta da Confecção mostra o losango com as missões dela', async () => {
    montar(minhas(), AUTOMATICAS);
    const escalas = await screen.findByRole('link', { name: /Confecção de escalas/ });
    await waitFor(() => expect(within(escalas).getByRole('img', { name: '2 missões pendentes' })).toHaveTextContent('2'));
    expect(within(screen.getByRole('link', { name: /Minha ficha/ })).getByRole('img', { name: '1 missão pendente' })).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Visualização de escalas/ })).queryByRole('img', { name: /pendente/ })).toBeNull();
  });
});

describe('a permuta pelo endereço (6.102.4)', () => {
  const MES = '2026-12';
  const GRADE: GradeDoMes = {
    mes: MES,
    dias: Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null })),
    grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [{ militarId: 'm-t', posto: 'CB', nomeGuerra: 'TAVARES', matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 }] }],
  };
  const item = (alocacaoId: string, dia: number, deixa: string, assume: string): Permuta['itens'][0] => ({ alocacaoId, data: `${MES}-${String(dia).padStart(2, '0')}`, letra: 'A', inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', deixa: { militarId: `m-${deixa}`, nome: `CB ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `CB ${assume}` }, vaga: 'Auxiliar da ABT' });
  const PERMUTA: Permuta = {
    id: 'p-13', numero: '13/2026', situacao: 'aguardando_aprovacao', motivo: 'Consulta médica no dia 9.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-28T12:05:00Z', decididaPor: null, decididaEm: null, motivoDaRecusa: null, numeroSei: null, avisos: [],
    itens: [item('a-t9', 9, 'TAVARES', 'LIMA'), item('a-l11', 11, 'LIMA', 'TAVARES')],
  };
  const grade = (caminho: string) => {
    // com hoje dentro do mês, a Grade rola até a coluna do dia (o jsdom não rola)
    Element.prototype.scrollIntoView = vi.fn();
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE }, 'GET /api/unidades/u-1sb/permutas': { status: 200, corpo: [PERMUTA] } });
    return abrir(caminho);
  };

  it('a permuta do endereço abre o painel na Grade', async () => {
    const router = grade(`/grade?mes=${MES}&permuta=p-13`);
    expect(await screen.findByText('Consulta médica no dia 9.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Permutas/ })).toHaveAttribute('aria-pressed', 'true');
    // aplicado, o parâmetro sai do endereço: recarregar não reabre
    await waitFor(() => expect((router.state.location.search as { permuta?: string }).permuta).toBeUndefined());
  });

  it('uma permuta que não é do mês é ignorada', async () => {
    const router = grade(`/grade?mes=${MES}&permuta=outra`);
    const botao = await screen.findByRole('button', { name: /^Permutas, 1 aguardando/ });
    await waitFor(() => expect((router.state.location.search as { permuta?: string }).permuta).toBeUndefined());
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Consulta médica no dia 9.')).toBeNull();
  });

  it('o endereço da tela inicial com permuta não cai na Grade', async () => {
    montar(minhas(), []);
    await painel();
    const router = abrir('/?permuta=p-13');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});
