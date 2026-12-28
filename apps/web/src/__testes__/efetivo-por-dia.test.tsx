import type { AlocacaoNoTrecho, DiaDaEscala, EfetivoDoDia, EscalaDoMes, GuarnicaoNoEfetivo, LinhaEscala, LinhaGuarnicao, TrechoNoEfetivo } from 'contratos';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CartaoDaGuarnicao } from '@/componentes/CartaoDaGuarnicao';
import { janelaDoDia } from '@/lib/efetivo';
import { diaDaSemanaPorExtenso, hoje, mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// Dia fictício 12/12/2026. Meta: ACO (1º, não ativada: falta motorista das 20h às 8h) e Resgate (2º, ativada). ABT fora da meta, com gente.
// Antigo (desativado) também fora da meta, sem horário vinculado.
const DIA = '2026-12-12';
const SEGUINTE = '2026-12-13';
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
const JES = { id: 's-jes', nome: 'JES', cor: '#6E56A8' };
const ocupado = (nomeGuerra: string, inicio: number, fim: number, alocacoes: AlocacaoNoTrecho[] = [{ alocacaoId: `a-${nomeGuerra}`, escalaId: 'e1', acumuloId: null, inicio: '08:00', fim: '20:00', acumulaCom: [] }], servico = PRONTO, matricula = '100001-1'): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula, servico, motorista: false, cnh: [], acumulo: false, alocacoes },
});
const vaga = (inicio: number, fim: number, opcoes = [{ escalaId: 'e-ord', escala: 'Ordinário', inicio: '20:00', fim: '08:00' }]): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes });
const guarnicao = (g: Partial<GuarnicaoNoEfetivo> & Pick<GuarnicaoNoEfetivo, 'guarnicaoId' | 'nome'>): GuarnicaoNoEfetivo => ({
  viatura: null, ordem: null, ativada: true, horarios: [{ inicio: '08:00', fim: '20:00' }], faltas: [], funcoes: [], alocados: 0, ...g,
});
const EFETIVO: EfetivoDoDia = {
  data: DIA,
  meta: { origem: 'padrao', total: 2, ativadas: 1 },
  guarnicoes: [
    guarnicao({
      guarnicaoId: 'g2', nome: 'ACO', ordem: 1, ativada: false, horarios: [{ inicio: '08:00', fim: '08:00' }],
      faltas: [{ funcao: 'Motorista', faltam: 1, inicio: '20:00', fim: '08:00' }],
      funcoes: [{
        funcaoId: 'f-Motorista', funcao: 'Motorista', minimo: 2, cnhExigida: 'D',
        linhas: [
          [ocupado('ALFA', 480, 1920, [{ alocacaoId: 'a-1', escalaId: 'e1', acumuloId: null, inicio: '08:00', fim: '20:00', acumulaCom: [] }, { alocacaoId: 'a-2', escalaId: 'e1', acumuloId: null, inicio: '20:00', fim: '08:00', acumulaCom: ['Chefe ABT'] }])],
          [ocupado('BRAVO', 480, 1200), vaga(1200, 1920)],
        ],
      }],
      alocados: 3,
    }),
    guarnicao({
      guarnicaoId: 'g3', nome: 'Resgate', ordem: 2, viatura: 'ABS-12',
    }),
    guarnicao({ guarnicaoId: 'g1', nome: 'ABT' }),
    guarnicao({ guarnicaoId: 'g9', nome: 'Antigo', ativada: false, horarios: [] }),
  ],
  desativadas: [],
  cotas: [{ servicoId: 's-jes', servico: 'JES', cor: '#6E56A8', quantidade: 40, usadas: 2 }],
  semEscala: [],
  semFuncao: [],
};
const VAZIO: EfetivoDoDia = { data: DIA, meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const MODELOS: LinhaGuarnicao[] = [
  { id: 'g1', nome: 'ABT', viatura: null, prioridade: null, ativa: true, minimo: 1, maximo: 1, aPartirDe: null },
  { id: 'g2', nome: 'ACO', viatura: null, prioridade: null, ativa: true, minimo: 1, maximo: 1, aPartirDe: null },
  { id: 'g9', nome: 'Antigo', viatura: null, prioridade: null, ativa: false, minimo: 1, maximo: 1, aPartirDe: null },
];
const META_DO_DIA = { data: DIA, origem: 'dia', guarnicoes: [] };

function api(efetivo: EfetivoDoDia = EFETIVO, eu = EU_EXEMPLO, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: MODELOS },
    ...extra,
  });
}
const cartao = (nome: string) => screen.getByRole('region', { name: nome });
afterEach(() => window.localStorage.clear());

// 6.258 (item 204): a guarnição de uma escala de cota que está fora da cota no dia some do painel do escalante
describe('efetivo por dia: as guarnições fora da cota', () => {
  const COM_FORA = (fora: string[]): EfetivoDoDia => ({
    ...EFETIVO,
    guarnicoes: EFETIVO.guarnicoes.map((g) => (fora.includes(g.guarnicaoId) ? { ...g, foraDaCota: true as const } : g)),
  });

  it('a guarnição fora da cota não aparece; as outras ficam', async () => {
    api(COM_FORA(['g3']));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('heading', { name: 'ACO' });
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['ACO', 'ABT', 'Antigo']);
  });

  it('com todas as guarnições fora da cota, aparece a frase no lugar do vazio', async () => {
    api(COM_FORA(['g2', 'g3', 'g1', 'g9']));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByText('Neste dia não há reserva de cota para as escalas de cota.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nenhuma guarnição neste dia' })).toBeInTheDocument();
    expect(screen.queryAllByRole('region')).toHaveLength(0);
  });

  it('esconder a guarnição não tira ela da meta: adicionar outra grava a lista inteira da meta, com a escondida', async () => {
    const PUT_DA_META = `PUT /api/unidades/u-1sb/meta-do-dia/${DIA}`;
    const f = api(COM_FORA(['g3']), EU_EXEMPLO, { [PUT_DA_META]: { status: 200, corpo: META_DO_DIA } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar guarnição' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Adicionar guarnição' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'ABT' }));
    await waitFor(() => expect(corpoEnviado(f, PUT_DA_META)).toEqual({ guarnicoes: ['g2', 'g3', 'g1'] }));
  });

  it('a navegação de dia não pula: do dia sem guarnição visível o "Dia seguinte" vai para o seguinte', async () => {
    const f = api(COM_FORA(['g2', 'g3', 'g1', 'g9']), EU_EXEMPLO, { [`GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`]: { status: 200, corpo: { ...VAZIO, data: SEGUINTE } } });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByText('Neste dia não há reserva de cota para as escalas de cota.');
    await userEvent.click(screen.getByRole('button', { name: 'Dia seguinte (→)' }));
    await waitFor(() => expect((router.state.location.search as { data?: string }).data).toBe(SEGUINTE));
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`)).toBe(1));
  });

  it('subir e descer pulam a guarnição escondida: o ACO desce trocando com a ABT que se vê, e a Resgate escondida segue na lista; quem não tem vizinha visível não ganha seta', async () => {
    const PUT_DA_META = `PUT /api/unidades/u-1sb/meta-do-dia/${DIA}`;
    const efetivo: EfetivoDoDia = { ...EFETIVO, guarnicoes: EFETIVO.guarnicoes.map((g) => (g.guarnicaoId === 'g1' ? { ...g, ordem: 3 } : g.guarnicaoId === 'g3' ? { ...g, foraDaCota: true as const } : g)) };
    const f = api(efetivo, EU_EXEMPLO, { [PUT_DA_META]: { status: 200, corpo: META_DO_DIA } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('heading', { name: 'ACO' });
    expect(within(cartao('ABT')).queryByRole('button', { name: 'Mover ABT para depois' })).toBeNull();
    await userEvent.click(within(cartao('ACO')).getByRole('button', { name: 'Mover ACO para depois' }));
    await waitFor(() => expect(corpoEnviado(f, PUT_DA_META)).toEqual({ guarnicoes: ['g1', 'g3', 'g2'] }));
  });

  it('sem marca, todas aparecem como sempre', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('heading', { name: 'ACO' });
    expect(screen.getAllByRole('region')).toHaveLength(4);
    expect(screen.queryByText('Neste dia não há reserva de cota para as escalas de cota.')).toBeNull();
  });
});

describe('efetivo por dia: o dia da semana', () => {
  it('diaDaSemanaPorExtenso: segunda a sexta com "-feira", sábado e domingo sem', () => {
    expect(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'].map(diaDaSemanaPorExtenso)).toEqual([
      'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo',
    ]);
  });

  it('o seletor mostra a data com o dia da semana por extenso (6.287): "20/11/2026 (sexta-feira)"; sábado e domingo sem "-feira"', async () => {
    for (const [data, texto] of [['2026-11-20', '20/11/2026 (sexta-feira)'], ['2026-11-22', '22/11/2026 (domingo)']] as const) {
      simularApi({
        '/api/eu': { status: 200, corpo: EU_EXEMPLO },
        [`GET /api/unidades/u-1sb/efetivo-do-dia/${data}`]: { status: 200, corpo: { ...VAZIO, data } },
        'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: MODELOS },
      });
      abrir(`/efetivo-por-dia?data=${data}`);
      expect(await screen.findByRole('button', { name: texto })).toBeInTheDocument();
      // o dia da semana não é mais uma linha à parte
      expect(screen.queryByText(/^(sexta-feira|domingo)$/)).toBeNull();
      cleanup();
    }
  });
});

describe('efetivo por dia: os cards', () => {
  it('aparecem na ordem da API, com o número só na meta e o estado; a frase "Falta…" não aparece em card nenhum', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('heading', { name: 'ACO' });
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['ACO', 'Resgate', 'ABT', 'Antigo']);
    const aco = cartao('ACO');
    expect(within(aco).queryByText(/Falta/)).toBeNull();
    expect(screen.queryByText(/^Falta/)).toBeNull();
    expect(within(cartao('Resgate')).getByText('ativada')).toBeInTheDocument();
  });

  it('o card fora da meta não tem número, e a falta de ativação não muda a posição dele', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'ABT' });
    expect(screen.getByRole('heading', { name: 'ABT' })).toBeInTheDocument();
    expect(screen.queryByText(/fora da meta/i)).toBeNull();
  });

  it('o card sem horário vinculado diz isso, em vez de faltas', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const antigo = await screen.findByRole('region', { name: 'Antigo' });
    expect(within(antigo).getByText('Sem horário vinculado neste dia')).toBeInTheDocument();
    expect(within(antigo).queryByText(/Falta/)).toBeNull();
  });
});

// 6.90: o cartão sem "não ativada" e com a ordem num selo no canto de cima, à esquerda
describe('efetivo por dia: o cartão da guarnição (6.90)', () => {
  it('o cartão não tem a etiqueta "não ativada"', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    // a ACO não está ativada (falta motorista): continua no cartão, sem etiqueta nenhuma de "não ativada"
    const aco = await screen.findByRole('region', { name: 'ACO' });
    expect(within(aco).queryByText('não ativada')).toBeNull();
    expect(screen.queryByText('não ativada')).toBeNull();
  });

  it('a guarnição ativada mostra "ativada"', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(within(await screen.findByRole('region', { name: 'Resgate' })).getByText('ativada')).toBeInTheDocument();
  });

  it('o nome do cartão não leva o número da ordem', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByRole('heading', { name: 'ACO' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'ACO' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^1º/ })).toBeNull();
    expect(screen.queryByRole('region', { name: /^1º/ })).toBeNull();
  });

  it('o número da ordem aparece no selo, com a dica "Posição 1 na meta do dia."', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const aco = await screen.findByRole('region', { name: 'ACO' });
    const selo = within(aco).getByRole('img', { name: 'Posição 1 na meta do dia' });
    expect(selo).toHaveAttribute('data-ordem');
    expect(selo).toHaveAttribute('title', 'Posição 1 na meta do dia.');
    expect(selo).toHaveTextContent('1');
    // o selo vem antes do nome, no canto de cima à esquerda do cabeçalho
    const cabeca = aco.querySelector('header')!;
    expect(cabeca.firstElementChild).toBe(selo);
    expect(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('img', { name: 'Posição 2 na meta do dia' })).toHaveTextContent('2');
  });

  it('a guarnição fora da meta não tem selo, e o canto fica vazio', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const abt = await screen.findByRole('region', { name: 'ABT' });
    expect(abt.querySelector('[data-ordem]')).toBeNull();
    expect(within(abt).queryByRole('img', { name: /^Posição/ })).toBeNull();
    expect(abt.querySelector('header')!.firstElementChild).toBe(within(abt).getByRole('heading', { name: 'ABT' }).parentElement);
  });

  it('as setas de mover e o "Desativar guarnição" continuam onde estavam', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const aco = await screen.findByRole('region', { name: 'ACO' });
    expect(within(aco).getByRole('button', { name: 'Mover ACO para depois' })).toBeInTheDocument();
    expect(within(aco).getByRole('button', { name: 'Desativar guarnição' })).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Mover Resgate para antes' })).toBeInTheDocument();
  });

  it('o cartão da Escala do mês (sem selo) fica como era: o selo é opcional', () => {
    const { container } = render(<CartaoDaGuarnicao nome="ABT" rotulo="ABT" faltam={0}><p>corpo</p></CartaoDaGuarnicao>);
    expect(container.querySelector('[data-ordem]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'ABT' }).parentElement).toBe(container.querySelector('header')!.firstElementChild);
    cleanup();
    render(<CartaoDaGuarnicao nome="ABT" rotulo="ABT" selo={<span data-ordem>1</span>}><p>corpo</p></CartaoDaGuarnicao>);
    expect(document.querySelector('header')!.firstElementChild).toHaveAttribute('data-ordem');
  });
});

describe('efetivo por dia: a linha do tempo', () => {
  it('o militar que emenda turnos é uma barra só, e a vaga aparece na linha', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const aco = await screen.findByRole('region', { name: 'ACO' });
    expect(within(aco).getByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' })).toBeInTheDocument();
    // quem tem um turno só se pega (6.76): a placa dele é um grupo, e não mais o botão que abria as alocações
    expect(within(aco).getByRole('group', { name: 'SD BRAVO, Motorista da ACO, matrícula 100001-1' })).toBeInTheDocument();
    expect(within(aco).getByRole('button', { name: 'Motorista: vaga 20h às 8h' })).toBeInTheDocument();
    // o nome da função só na primeira linha dela
    expect(within(aco).getAllByText('Motorista', { selector: '[data-funcao]' })).toHaveLength(1);
  });

  it('a tela não tem a régua, e os cards ficam numa coluna e, a partir de lg, em duas (4.2, 6.97)', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'ACO' });
    expect(screen.queryByTestId('regua-do-dia')).toBeNull();
    expect(screen.queryByText('D+1')).toBeNull();
    const grade = document.querySelector('[data-cards-do-efetivo]') as HTMLElement;
    expect(grade).not.toBeNull();
    expect(grade).toHaveClass('grid-cols-1', 'lg:grid-cols-2');
    expect(grade.className).not.toMatch(/minmax/);
    expect(grade.querySelectorAll(':scope > section')).toHaveLength(4);
    // os cartões se alinham pelo topo (um card alto não estica o vizinho)
    expect(grade).toHaveClass('items-start');
  });

  // 6.125 (escolha 2B): o nome do serviço está no selo de toda placa, o Pronto também (o selo só se vê quando a placa é larga: ver o teste de baixo)
  it('o trecho ocupado é a placa do militar, com a faixa na cor do serviço; o nome do serviço, o Pronto também, vai no selo', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const alfa = await screen.findByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' });
    expect(alfa).toHaveAttribute('data-placa');
    expect((alfa.querySelector('[data-faixa-servico]') as HTMLElement).style.backgroundColor).toBe('rgb(42, 129, 82)'); // 6.240: a cor ajustada do verde do Pronto (#2F8F5B → #2A8152)
    expect(within(alfa).getByText('Pronto').closest('[data-selo-servico]')).not.toBeNull();
  });

  it('o trecho de um serviço que não é o Pronto traz o nome dele, em largura nenhuma escondido (6.281)', async () => {
    api({ ...EFETIVO, guarnicoes: [guarnicao({ guarnicaoId: 'g7', nome: 'Bioma', ordem: null, funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[ocupado('CHARLIE', 480, 1200, undefined, JES)]] }] })] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const charlie = (await screen.findByRole('group', { name: 'SD CHARLIE, Auxiliar da Bioma, matrícula 100001-1' })).querySelector('[data-placa]') as HTMLElement;
    expect(within(charlie).getByText('JES').closest('[data-linha]')).not.toHaveClass('hidden');
    expect(within(charlie).getByText('CHARLIE')).not.toHaveClass('hidden');
  });

  // [foco 4] o horário não fica no texto visível: no title (mouse), ao focar (teclado) e ao tocar (celular)
  it('o horário de um trecho ocupado não está no texto visível: aparece no title, ao focar e ao tocar', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    // o BRAVO tem um turno só: a placa dele se pega (6.76), e o horário continua no title, ao focar e ao tocar
    const bravo = (await screen.findByRole('group', { name: 'SD BRAVO, Motorista da ACO, matrícula 100001-1' })).querySelector('[data-placa]') as HTMLElement;
    expect(within(bravo).queryByText('Pronto · 8h às 20h')).toBeNull();
    expect(bravo).toHaveAttribute('title', 'Pronto · 8h às 20h');
    fireEvent.focus(bravo);
    expect(within(bravo).getByText('Pronto · 8h às 20h')).toBeInTheDocument();
    fireEvent.blur(bravo);
    expect(within(bravo).queryByText('Pronto · 8h às 20h')).toBeNull();
    // o toque no celular: não há "passar o mouse", então o toque mostra o serviço e o horário
    fireEvent.touchStart(bravo);
    expect(within(bravo).getByText('Pronto · 8h às 20h')).toBeInTheDocument();
  });

  it('o nome do militar nunca perde lugar: o nome quebra no meio da palavra, sem reticências (6.90)', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const alfa = await screen.findByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' });
    // 6.112: o nome quebra entre as palavras, na linha dele; 6.281: o serviço do trecho não some, a placa ganha largura
    expect(within(alfa).getByText('ALFA')).not.toHaveClass('truncate');
    expect(within(alfa).getByText('ALFA')).toHaveClass('break-words', 'basis-full');
    expect(within(alfa).getByText('ALFA')).not.toHaveClass('hidden');
  });

  it('a vaga vazia é um botão de borda tracejada com o fundo de pendência (obrigatória), sem listras amarelas e sem a cor do serviço', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const vagaDoAco = await screen.findByRole('button', { name: 'Motorista: vaga 20h às 8h' });
    expect(vagaDoAco.tagName).toBe('BUTTON');
    expect(vagaDoAco).toHaveClass('border-dashed', 'bg-pendencia-fundo', 'border-pendencia');
    // continua presa na régua (a coluna da faixa dela, 6.97): quem a posiciona é o alvo que a envolve (6.76)
    expect((vagaDoAco.closest('[data-alvo]') as HTMLElement).style.gridColumn).not.toBe('');
    expect(vagaDoAco).toHaveClass('focus-visible:z-20');
    expect(vagaDoAco).not.toHaveClass('relative');
    expect(vagaDoAco.className).not.toMatch(/repeating-linear-gradient|F2C200|FFF3B8/);
    // a faixa da API só traz vagas até o mínimo da função: toda vaga aqui é obrigatória (falta para a guarnição sair)
    expect(vagaDoAco).toHaveAttribute('data-obrigatoria');
    expect(vagaDoAco.querySelector('[data-barra]')).toBeNull();
    // só a posição no estilo: a cor do serviço é de quem já está escalado
    expect(vagaDoAco.style.backgroundColor).toBe('');
    expect(vagaDoAco.style.color).toBe('');
    const ocupado = screen.getByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' });
    expect(ocupado.querySelector('[data-faixa-servico]')).not.toBeNull();
  });

  it('o texto sobre a cor do serviço não usa transparência: o contraste de 4,5:1 vale para o posto e o horário também', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const alfa = await screen.findByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' });
    fireEvent.focus(alfa);
    expect(await within(alfa).findByText('Pronto · 8h às 8h')).toBeInTheDocument();
    expect(alfa.querySelectorAll('[class*="opacity-"]')).toHaveLength(0);
  });

  it('ao passar o mouse o tracejado da vaga da linha do tempo vira linha cheia', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const vagaDoAco = await screen.findByRole('button', { name: 'Motorista: vaga 20h às 8h' });
    expect(vagaDoAco).toHaveClass('hover:border-solid');
  });

  it('na vaga, a palavra "vaga" e o horário aparecem sempre, e quebram a linha em vez de sumir (6.281)', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const vagaDoAco = await screen.findByRole('button', { name: 'Motorista: vaga 20h às 8h' });
    expect(within(vagaDoAco).getByText('vaga')).not.toHaveClass('hidden');
    expect(within(vagaDoAco).getByText('vaga')).not.toHaveClass('truncate');
    expect(within(vagaDoAco).getByText('20h às 8h')).not.toHaveClass('hidden');
    expect(vagaDoAco).toHaveClass('flex-wrap');
  });

  it('a vaga do dia todo se chama "0h às 24h"', async () => {
    api({
      ...EFETIVO,
      guarnicoes: [guarnicao({ guarnicaoId: 'g7', nome: 'Bioma', ordem: null, funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[vaga(0, 1440, [])]] }] })],
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByRole('button', { name: 'Auxiliar: vaga 0h às 24h' })).toBeInTheDocument();
  });

  it('sem guarnição no dia, não há grade de cards', async () => {
    api(VAZIO);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByText('Nenhuma guarnição neste dia');
    expect(document.querySelector('[data-cards-do-efetivo]')).toBeNull();
  });
});

// 6.90: a placa do trecho com a matrícula embaixo do nome, o nome inteiro e a dica "serviço · horário"
describe('efetivo por dia: a placa do trecho (6.90)', () => {
  const comTrechos = (linhas: TrechoNoEfetivo[][], nome = 'Bioma') =>
    api({ ...EFETIVO, guarnicoes: [guarnicao({ guarnicaoId: 'g7', nome, ordem: null, funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas }] })] });
  const placaDe = async (nome: string) => (await screen.findByRole('group', { name: new RegExp(`^SD ${nome},`) })).querySelector('[data-placa]') as HTMLElement;
  const noite = (nome: string, extra: Partial<NonNullable<TrechoNoEfetivo['ocupante']>> = {}): TrechoNoEfetivo => {
    const t = ocupado(nome, 1200, 1920, [{ alocacaoId: `a-${nome}`, escalaId: 'e1', acumuloId: null, inicio: '20:00', fim: '08:00', acumulaCom: [] }], JES);
    return { ...t, ocupante: { ...t.ocupante!, ...extra } };
  };

  it('a matrícula aparece embaixo do nome na placa do trecho', async () => {
    comTrechos([[noite('CLAYTON')]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const placa = await placaDe('CLAYTON');
    const matricula = placa.querySelector('[data-matricula]') as HTMLElement;
    expect(matricula).toHaveTextContent('100001-1');
    // 6.112: o nome e a matrícula têm cada um a sua linha, o nome antes (na tela e na leitura)
    const [linhaDoNome, linhaDaMatricula] = [within(placa).getByText('CLAYTON'), matricula.closest('[data-linha]') as HTMLElement];
    expect(linhaDaMatricula).not.toContainElement(linhaDoNome);
    expect(linhaDoNome).toHaveClass('order-4', 'basis-full');
    expect(linhaDaMatricula).toHaveClass('order-5', 'basis-full');
    // 6.281: o serviço (JES) aparece em largura nenhuma
    expect(within(placa).getByText('JES').closest('[data-linha]')).not.toHaveClass('hidden');
  });

  // 6.97: nenhum dado fica escondido; a matrícula aparece em qualquer largura do trecho (antes sumia abaixo de 9rem e ficava só na dica)
  // 6.97: nenhum dado fica escondido; o trecho ocupa a coluna do horário dele (em proporção ao tempo) e a linha cresce com o que a placa precisa
  it('a linha da régua é uma grade de colunas proporcionais ao tempo: o trecho ocupa a coluna dele e o espaço antes e depois também é coluna', async () => {
    comTrechos([[{ ...noite('CLAYTON'), inicio: 600, fim: 840 }]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const linha = (await placaDe('CLAYTON')).closest('div[class*="bg-tinta/5"]') as HTMLElement;
    expect(linha).toHaveClass('grid');
    // antes (minutos até o trecho), o trecho (240 min) e depois: três colunas em fr, todas com minmax(0, …) para o texto quebrar em vez de alargar
    const colunas = linha.style.gridTemplateColumns;
    expect(colunas).toMatch(/^minmax\(0px?, \d+fr\) minmax\(0px?, 240fr\) minmax\(0px?, \d+fr\)$/);
    const trecho = (await placaDe('CLAYTON')).closest('[data-alvo], [data-parada]') as HTMLElement;
    expect(trecho.style.gridColumn).toBe('2');
  });

  it('a matrícula aparece em qualquer largura do trecho', async () => {
    comTrechos([[{ ...noite('CLAYTON'), inicio: 1200, fim: 1320 }]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const matricula = (await placaDe('CLAYTON')).querySelector('[data-matricula]') as HTMLElement;
    expect(matricula).toHaveTextContent('100001-1');
    expect(matricula.className).not.toMatch(/hidden|@min-/);
  });

  it('o nome de guerra não tem truncate no trecho, e quebra no meio da palavra quando não cabe', async () => {
    comTrechos([[noite('CLAYTON')]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const nome = within(await placaDe('CLAYTON')).getByText('CLAYTON');
    expect(nome).not.toHaveClass('truncate');
    expect(nome).toHaveClass('break-words');
    expect(nome).not.toHaveClass('hidden');
  });

  it('a dica da placa é "JES · 20h às 8h"', async () => {
    comTrechos([[noite('CLAYTON')]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await placaDe('CLAYTON')).toHaveAttribute('title', 'JES · 20h às 8h');
  });

  it('no toque (e ao focar), aparece "JES · 20h às 8h"', async () => {
    comTrechos([[noite('CLAYTON')]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const placa = await placaDe('CLAYTON');
    expect(within(placa).queryByText('JES · 20h às 8h')).toBeNull();
    fireEvent.touchStart(placa);
    const horario = within(placa).getByText('JES · 20h às 8h');
    expect(horario).toHaveAttribute('data-horario');
    // a matrícula continua à vista (6.97): o horário vem ao lado dela, na mesma linha
    expect(placa.querySelector('[data-matricula]')).toHaveTextContent('100001-1');
    expect(horario.parentElement).toContainElement(placa.querySelector('[data-matricula]') as HTMLElement);
    fireEvent.blur(placa);
    expect(within(placa).queryByText('JES · 20h às 8h')).toBeNull();
    expect(placa.querySelector('[data-matricula]')).toHaveTextContent('100001-1');
  });

  it('o nome acessível leva a matrícula, no trecho que se clica e no que se pega', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const aco = await screen.findByRole('region', { name: 'ACO' });
    expect(within(aco).getByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' })).toBeInTheDocument();
    expect(within(aco).getByRole('group', { name: 'SD BRAVO, Motorista da ACO, matrícula 100001-1' })).toBeInTheDocument();
  });

  it('dois turnos na mesma função mostram os dois nomes inteiros, sem truncate', async () => {
    comTrechos([[ocupado('CLAYTON', 480, 840, undefined, PRONTO, '100010-0'), ocupado('NUNES', 840, 1200, undefined, PRONTO, '100020-0')]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const bioma = await screen.findByRole('region', { name: 'Bioma' });
    for (const nome of ['CLAYTON', 'NUNES']) {
      const el = within(bioma).getByText(nome);
      expect(el).not.toHaveClass('truncate');
      expect(el).not.toHaveClass('hidden');
    }
    // cada placa tem a matrícula do próprio militar
    expect(bioma.querySelectorAll('[data-matricula]')).toHaveLength(2);
    expect((await placaDe('CLAYTON')).querySelector('[data-matricula]')).toHaveTextContent('100010-0');
    expect((await placaDe('NUNES')).querySelector('[data-matricula]')).toHaveTextContent('100020-0');
  });

  it('o trecho de acúmulo e o de permuta continuam com o extra, sem perder o nome nem a matrícula', async () => {
    comTrechos([[noite('CLAYTON', { acumulo: true })], [{ ...noite('MOURA', { permutaDe: { posto: 'CB', nomeGuerra: 'SOUZA' } }), inicio: 480, fim: 1920 }]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const acumula = (await screen.findByText('CLAYTON')).closest('[data-placa]') as HTMLElement;
    expect(within(acumula).getByText('acumula')).toBeInTheDocument();
    expect(within(acumula).getByText('CLAYTON')).toBeInTheDocument();
    expect(acumula.querySelector('[data-matricula]')).toHaveTextContent('100001-1');
    const permuta = (await screen.findByText('MOURA')).closest('[data-placa]') as HTMLElement;
    expect(permuta.querySelector('[data-permuta-de]')).not.toBeNull();
    expect(within(permuta).getByText('MOURA')).toBeInTheDocument();
    expect(permuta.querySelector('[data-matricula]')).toHaveTextContent('100001-1');
  });

  // 6.97 e 6.112: a permuta aparece em qualquer largura, numa linha própria: o ⇄ e quem saiu, riscado; quem entrou é a linha do nome
  it('no Efetivo, a permuta aparece também no trecho estreito', async () => {
    comTrechos([[{ ...noite('MOURA', { permutaDe: { posto: 'CB', nomeGuerra: 'SOUZA' } }), inicio: 1200, fim: 1320 }]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const permuta = (await placaDe('MOURA')).querySelector('[data-permuta-de]') as HTMLElement;
    expect(permuta).not.toBeNull();
    expect(permuta.className).not.toMatch(/hidden|@min-/);
    expect(permuta.querySelector('svg')).not.toBeNull();
    expect(within(permuta).getByText('CB SOUZA').tagName).toBe('S');
    expect(permuta).not.toHaveTextContent('MOURA');
  });

  it('a linha da régua tem no mínimo h-16 (nome, matrícula e a permuta) e cresce com o conteúdo, com ou sem ocupante', async () => {
    comTrechos([[noite('CLAYTON')], [vaga(480, 1200)]]);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const placa = await placaDe('CLAYTON');
    const linhaDaPlaca = placa.closest('div[class*="bg-tinta/5"]')!;
    expect(linhaDaPlaca).toHaveClass('min-h-16');
    expect(linhaDaPlaca).not.toHaveClass('h-16');
    expect(linhaDaPlaca).not.toHaveClass('h-(--altura-controle)');
    const linhaDaVaga = (await screen.findByRole('button', { name: /^Auxiliar: vaga/ })).closest('div[class*="bg-tinta/5"]')!;
    expect(linhaDaVaga).toHaveClass('min-h-16');
  });
});

describe('efetivo por dia: janela do dia (unidade)', () => {
  const g = (horarios: { inicio: string; fim: string }[], linhas: TrechoNoEfetivo[][] = []): GuarnicaoNoEfetivo =>
    guarnicao({ guarnicaoId: 'x', nome: 'X', horarios, funcoes: linhas.length ? [{ funcaoId: 'f', funcao: 'F', minimo: 1, cnhExigida: null, linhas }] : [] });

  it('a janela vai do menor início ao maior fim dos horários e dos trechos', () => {
    expect(janelaDoDia([g([{ inicio: '08:00', fim: '20:00' }]), g([{ inicio: '20:00', fim: '08:00' }], [[vaga(1200, 1920)]])])).toEqual({ inicio: 480, fim: 1920 });
    expect(janelaDoDia([g([])])).toBeNull();
  });
});

describe('efetivo por dia: o topo', () => {
  it('mostra a meta do dia e as cotas restantes', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    // 6.287: a meta é um botão no alto; a frase só aparece no painel dele
    const meta = await screen.findByRole('button', { name: 'Meta do dia' });
    expect(screen.queryByText('2 guarnições, 1 ativada')).toBeNull();
    await userEvent.click(meta);
    expect(await screen.findByText('2 guarnições, 1 ativada')).toBeInTheDocument();
    expect(screen.getByText('JES: restam 38 de 40')).toBeInTheDocument();
    expect(screen.queryByText('Meta alterada neste dia')).toBeNull();
  });

  it('o dia seguinte troca a data na busca e pede o efetivo do novo dia', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, { [`GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`]: { status: 200, corpo: { ...VAZIO, data: SEGUINTE } } });
    const router = abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Dia seguinte (→)' }));
    await waitFor(() => expect((router.state.location.search as { data?: string }).data).toBe(SEGUINTE));
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`)).toBe(1));
    expect(await screen.findByText('Nenhuma guarnição neste dia')).toBeInTheDocument();
  });

  it('sem data na busca e sem dia guardado, vale hoje', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/efetivo-do-dia/${hoje()}`]: { status: 200, corpo: { ...VAZIO, data: hoje() } },
    });
    abrir('/efetivo-por-dia');
    await screen.findByText('Nenhuma guarnição neste dia');
    expect(chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${hoje()}`)).toBe(1);
  });

  it('sem data na busca, abre no último dia visto nesta tela', async () => {
    window.localStorage.setItem('efetivo-por-dia:ultimo-dia', DIA);
    const f = api();
    abrir('/efetivo-por-dia');
    await screen.findByRole('heading', { name: 'ACO' });
    expect(chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`)).toBe(1);
  });

  it('ir para o dia seguinte guarda o dia', async () => {
    api(EFETIVO, EU_EXEMPLO, { [`GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`]: { status: 200, corpo: { ...VAZIO, data: SEGUINTE } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Dia seguinte (→)' }));
    await waitFor(() => expect(window.localStorage.getItem('efetivo-por-dia:ultimo-dia')).toBe(SEGUINTE));
  });
});

describe('efetivo por dia: a meta do dia pela própria tela', () => {
  const PUT = `PUT /api/unidades/u-1sb/meta-do-dia/${DIA}`;
  const DESATIVAR = `POST /api/unidades/u-1sb/meta-do-dia/${DIA}/desativar`;
  const DESFAZER = `POST /api/unidades/u-1sb/meta-do-dia/${DIA}/desfazer-desativacao`;
  const VOLTAR = `DELETE /api/unidades/u-1sb/meta-do-dia/${DIA}`;
  const MODELOS_DO_MES = [...MODELOS, { id: 'g3', nome: 'Resgate', viatura: null, prioridade: null, ativa: true, minimo: 1, maximo: 1, aPartirDe: null }];
  const O_QUE_TIROU = { guarnicaoId: 'g3', metaAntes: { origem: 'padrao' as const, guarnicoes: ['g2', 'g3'] }, alocacoes: [], acumulos: [] };
  const rotas = {
    [PUT]: { status: 200, corpo: META_DO_DIA },
    [DESATIVAR]: { status: 200, corpo: { efetivo: EFETIVO, desfazer: O_QUE_TIROU } },
    [DESFAZER]: { status: 200, corpo: EFETIVO },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: MODELOS_DO_MES },
  };

  it('"Mover depois" no 1º e "Mover antes" no 2º trocam a ordem de ativação do dia; não existem "Subir" nem "Descer" (4.2)', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(screen.queryByRole('button', { name: /^Subir/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Descer/ })).toBeNull();
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Mover Resgate para antes' }));
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ guarnicoes: ['g3', 'g2'] }));
    await userEvent.click(within(screen.getByRole('region', { name: 'ACO' })).getByRole('button', { name: 'Mover ACO para depois' }));
    await waitFor(() => expect(chamadasA(f, PUT)).toBe(2));
    // o 1º não tem "antes" e o 2º não tem "depois"
    expect(within(screen.getByRole('region', { name: 'ACO' })).queryByRole('button', { name: 'Mover ACO para antes' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Resgate' })).queryByRole('button', { name: 'Mover Resgate para depois' })).toBeNull();
  });

  it('o botão do card é "Desativar guarnição"; não existe "Tirar da meta"', async () => {
    api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const resgate = await screen.findByRole('region', { name: 'Resgate' });
    expect(within(resgate).getByRole('button', { name: 'Desativar guarnição' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tirar da meta' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Só tirar da meta' })).toBeNull();
  });

  it('sem ninguém escalado, desativa direto, sem perguntar, e mostra "Desfazer"', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }));
    await waitFor(() => expect(corpoEnviado(f, DESATIVAR)).toEqual({ guarnicaoId: 'g3' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const aviso = await screen.findByRole('status');
    expect(within(aviso).getByText('Resgate desativada.')).toBeInTheDocument();
    expect(within(aviso).getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('achado da revisão (7.4): cancelar o motivo da desativação num dia que já começou não mostra erro nenhum', async () => {
    const pedido = { status: 400, corpo: { erro: 'Diga o motivo da alteração (pelo menos 10 letras).', campos: { justificativa: 'Diga o motivo da alteração (pelo menos 10 letras).' } } };
    const f = api(EFETIVO, EU_EXEMPLO, { ...rotas, [DESATIVAR]: pedido });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Alterar o passado' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Algo deu errado. Tente de novo.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(chamadasA(f, DESATIVAR)).toBe(1);
  });

  it('com gente escalada, pergunta "Desativar a ACO?"; "Desativar" envia e "Cancelar" não', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'ACO' })).getByRole('button', { name: 'Desativar guarnição' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Desativar a ACO?' });
    expect(within(dialogo).getByText('Quem está escalado só nela neste dia será desescalado. Quem também está em outra guarnição continua nessa.')).toBeInTheDocument();
    expect(within(dialogo).queryByText(/militares escalados/)).toBeNull();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, DESATIVAR)).toBe(0);
    await userEvent.click(within(screen.getByRole('region', { name: 'ACO' })).getByRole('button', { name: 'Desativar guarnição' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(corpoEnviado(f, DESATIVAR)).toEqual({ guarnicaoId: 'g2' }));
  });

  it('"Desfazer" manda de volta o que a desativação devolveu; com 409, a frase aparece no aviso', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, { ...rotas, [DESFAZER]: { status: 409, corpo: { erro: 'Não deu para desfazer: alguém já ocupa um desses lugares.' } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }));
    const aviso = await screen.findByRole('status');
    await userEvent.click(within(aviso).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(corpoEnviado(f, DESFAZER)).toEqual(O_QUE_TIROU));
    expect(await within(screen.getByRole('status')).findByText('Não deu para desfazer: alguém já ocupa um desses lugares.')).toBeInTheDocument();
  });

  it('o "Desfazer" bem-sucedido some com o aviso', async () => {
    api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }));
    await userEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('o aviso some ao trocar de dia e depois de outra ação de meta', async () => {
    api(EFETIVO, EU_EXEMPLO, { ...rotas, [`GET /api/unidades/u-1sb/efetivo-do-dia/${SEGUINTE}`]: { status: 200, corpo: { ...VAZIO, data: SEGUINTE } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }));
    await screen.findByRole('status');
    await userEvent.click(screen.getByRole('button', { name: 'Dia seguinte (→)' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('o aviso some sozinho depois de 10 segundos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api(EFETIVO, EU_EXEMPLO, rotas);
      abrir(`/efetivo-por-dia?data=${DIA}`);
      await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }), { delay: null });
      await screen.findByRole('status');
      await act(async () => {
        vi.advanceTimersByTime(10_000);
      });
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('enquanto o "Desfazer" está em andamento o aviso não some sozinho, e o erro do 409 aparece (achado da revisão final)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let soltar!: () => void;
      const espera = new Promise<void>((r) => (soltar = r));
      api(EFETIVO, EU_EXEMPLO, { ...rotas, [DESFAZER]: { status: 409, corpo: { erro: 'Não deu para desfazer: alguém já ocupa um desses lugares.' }, espera } });
      abrir(`/efetivo-por-dia?data=${DIA}`);
      await userEvent.click(within(await screen.findByRole('region', { name: 'Resgate' })).getByRole('button', { name: 'Desativar guarnição' }), { delay: null });
      await userEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Desfazer' }), { delay: null });
      // a resposta demora mais que os 10 segundos do aviso
      await act(async () => {
        vi.advanceTimersByTime(15_000);
      });
      expect(screen.getByRole('status')).toBeInTheDocument();
      await act(async () => {
        soltar();
      });
      expect(await within(screen.getByRole('status')).findByText('Não deu para desfazer: alguém já ocupa um desses lugares.')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a recusa ao desativar aparece dentro do diálogo', async () => {
    api(EFETIVO, EU_EXEMPLO, { ...rotas, [DESATIVAR]: { status: 409, corpo: { erro: 'Esta guarnição não está na meta deste dia.' } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await screen.findByRole('region', { name: 'ACO' })).getByRole('button', { name: 'Desativar guarnição' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Desativar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Esta guarnição não está na meta deste dia.');
  });

  it('"Desativadas hoje": cada uma tem "Reativar", que grava a meta do dia com ela no fim (Review Focus 3)', async () => {
    const f = api({ ...EFETIVO, meta: { origem: 'dia', total: 2, ativadas: 1 }, desativadas: [{ guarnicaoId: 'g1', nome: 'ABT', viatura: 'ABT-01' }] }, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const grupo = await screen.findByRole('region', { name: 'Desativadas hoje' });
    expect(within(grupo).getByText('ABT')).toBeInTheDocument();
    expect(within(grupo).getByText('ABT-01')).toBeInTheDocument();
    await userEvent.click(within(grupo).getByRole('button', { name: 'Reativar ABT' }));
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ guarnicoes: ['g2', 'g3', 'g1'] }));
  });

  it('sem desativadas, o grupo não aparece', async () => {
    api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'ACO' });
    expect(screen.queryByRole('region', { name: 'Desativadas hoje' })).toBeNull();
  });

  it('"Adicionar guarnição" lista todos os modelos ativos; o que já está na meta aparece "já está no dia" e desabilitado; o escolhido vai para o fim', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar guarnição' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Adicionar guarnição' });
    expect(await within(dialogo).findByRole('button', { name: 'ABT' })).toBeEnabled();
    const aco = within(dialogo).getByRole('button', { name: /^ACO/ });
    expect(aco).toBeDisabled();
    expect(within(aco).getByText('já está no dia')).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: /^Resgate/ })).toBeDisabled();
    expect(within(dialogo).queryByRole('button', { name: /Antigo/ })).toBeNull();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'ABT' }));
    await waitFor(() => expect(corpoEnviado(f, PUT)).toEqual({ guarnicoes: ['g2', 'g3', 'g1'] }));
  });

  it('a recusa ao adicionar aparece dentro do diálogo', async () => {
    api(EFETIVO, EU_EXEMPLO, { ...rotas, [PUT]: { status: 400, corpo: { erro: 'Confira os campos destacados.' } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar guarnição' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Adicionar guarnição' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: 'ABT' }));
    expect(await within(dialogo).findByRole('alert')).toBeInTheDocument();
  });

  it('"Voltar ao padrão" está sempre lá; com o dia no padrão fica desabilitado (Review Focus 5)', async () => {
    api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Meta do dia' }));
    expect(await screen.findByRole('button', { name: 'Voltar ao padrão' })).toBeDisabled();
  });

  it('com meta própria, "Voltar ao padrão" pergunta, e "Voltar" envia o DELETE sem desescalar ninguém; "Cancelar" não envia', async () => {
    const f = api({ ...EFETIVO, meta: { origem: 'dia', total: 2, ativadas: 1 } }, EU_EXEMPLO, { ...rotas, [VOLTAR]: { status: 200, corpo: { ...META_DO_DIA, origem: 'padrao' } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Meta do dia, alterada neste dia' }));
    expect(await screen.findByText('Meta alterada neste dia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Voltar este dia à meta padrão?' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, VOLTAR)).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Meta do dia, alterada neste dia' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Voltar ao padrão' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Voltar' }));
    await waitFor(() => expect(chamadasA(f, VOLTAR)).toBe(1));
    expect(chamadasA(f, DESATIVAR)).toBe(0);
  });

  it('"Alterar a meta deste dia" e "Tirar da meta" não existem mais', async () => {
    api(EFETIVO, EU_EXEMPLO, rotas);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'ACO' });
    expect(screen.queryByRole('button', { name: 'Alterar a meta deste dia' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tirar da meta' })).toBeNull();
  });
});

describe('efetivo por dia: a navegação', () => {
  it('o menu e o título dizem "Efetivo do dia"', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/efetivo-do-dia/${hoje()}`]: { status: 200, corpo: { ...VAZIO, data: hoje() } } });
    const router = abrir('/grade');
    await userEvent.click(await screen.findByRole('link', { name: 'Efetivo do dia' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
    expect(await screen.findByRole('heading', { name: 'Efetivo do dia' })).toBeInTheDocument();
  });

  it('o endereço antigo vai para o novo, levando a data', async () => {
    api();
    const router = abrir(`/efetivo-do-dia?data=${DIA}`);
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
    expect((router.state.location.search as { data?: string }).data).toBe(DIA);
    expect(await screen.findByRole('heading', { name: 'ACO' })).toBeInTheDocument();
  });

  describe('a Escala do mês com o dia na busca', () => {
    const original = Element.prototype.scrollIntoView;
    afterEach(() => {
      Element.prototype.scrollIntoView = original;
    });
    const MES = mesAtual();
    const dia = (n: number): DiaDaEscala => ({ data: `${MES}-0${n}`, diaDaSemana: n % 7, feriado: null, faixas: [], obrigatoriasVazias: 0, metasAbaixo: [] });
    const ESCALA: EscalaDoMes = { escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [dia(1), dia(2), dia(3)], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
    const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];

    it('rola até o dia pedido, e sem "dia" na busca não rola', async () => {
      const rolar = vi.fn();
      Element.prototype.scrollIntoView = rolar;
      simularApi({
        '/api/eu': { status: 200, corpo: EU_EXEMPLO },
        'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
        [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      });
      abrir(`/escala-do-mes?escala=e1&mes=${MES}&dia=${MES}-02`);
      await screen.findByRole('region', { name: 'Dia 2' });
      await waitFor(() => expect(rolar).toHaveBeenCalled());
      expect((rolar.mock.contexts.at(-1) as HTMLElement).id).toBe(`dia-${MES}-02`);
    });

    it('sem "dia" na busca, a página não rola', async () => {
      const rolar = vi.fn();
      Element.prototype.scrollIntoView = rolar;
      simularApi({
        '/api/eu': { status: 200, corpo: EU_EXEMPLO },
        'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
        [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      });
      abrir(`/escala-do-mes?escala=e1&mes=${MES}`);
      await screen.findByRole('region', { name: 'Dia 2' });
      expect(rolar).not.toHaveBeenCalled();
    });
  });
});

describe('efetivo por dia: escalar e remover', () => {
  const ROTA = `GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`;
  const CANDIDATOS = {
    aptos: [{ militarId: 'm-zulu', posto: 'SD', nomeGuerra: 'ZULU', matricula: '100099-9', equipe: null, jornada: 'pronto', servicos: [{ servicoId: 's-pronto', turnoId: 't-b', nome: 'Pronto' }] }],
    emChoque: [], fora: [], acumular: [],
  };
  const ESCALA_VAZIA = (escalaId: string) => ({ escalaId, nome: 'Ordinário', mes: '2026-12', dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 } });
  const comVaga = (opcoes: TrechoNoEfetivo['opcoes']): EfetivoDoDia => ({
    ...EFETIVO,
    guarnicoes: [guarnicao({ guarnicaoId: 'g7', nome: 'Resgate', ordem: null, funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[vaga(480, 960, opcoes)]] }] })],
  });
  const chamadaDosCandidatos = (f: ReturnType<typeof simularApi>) => {
    const u = f.mock.calls.map(([e]) => new URL(String(e), 'http://x')).find((x) => x.pathname.endsWith('/candidatos'))!;
    return [u.pathname, Object.fromEntries(u.searchParams)];
  };

  it('a vaga com uma escala só abre direto a lista de candidatos daquela escala e daquela faixa', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, {
      'GET /api/escalas/e-ord/mes/2026-12/candidatos': { status: 200, corpo: CANDIDATOS },
      'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA_VAZIA('e-ord') },
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Motorista: vaga 20h às 8h' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: /ZULU/ }));
    expect(chamadaDosCandidatos(f)).toEqual([
      '/api/escalas/e-ord/mes/2026-12/candidatos',
      { unidade: 'u-1sb', data: DIA, inicio: '20:00', fim: '08:00', guarnicaoId: 'g2', funcaoId: 'f-Motorista' },
    ]);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-ord/alocacoes')).toEqual({ militarId: 'm-zulu', data: DIA, turnoId: 't-b', guarnicaoId: 'g2', funcaoId: 'f-Motorista' }));
    await waitFor(() => expect(chamadasA(f, ROTA)).toBe(2));
  });

  it('a vaga com dois horários possíveis pergunta "Qual horário?", e o escolhido define a escala e a lista (4.2)', async () => {
    const f = api(comVaga([
      { escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '20:00' },
      { escalaId: 'e-pe', escala: 'PE Seguro', inicio: '08:00', fim: '16:00' },
    ]), EU_EXEMPLO, { 'GET /api/escalas/e-pe/mes/2026-12/candidatos': { status: 200, corpo: CANDIDATOS } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Auxiliar: vaga 8h às 16h' }));
    const pergunta = await screen.findByRole('dialog', { name: 'Qual horário?' });
    expect(within(pergunta).getByRole('button', { name: '8h às 20h · Ordinário' })).toBeInTheDocument();
    await userEvent.click(within(pergunta).getByRole('button', { name: '8h às 16h · PE Seguro' }));
    await screen.findByRole('dialog', { name: 'Escolher militar' });
    await waitFor(() => expect(chamadaDosCandidatos(f)).toEqual([
      '/api/escalas/e-pe/mes/2026-12/candidatos',
      { unidade: 'u-1sb', data: DIA, inicio: '08:00', fim: '16:00', guarnicaoId: 'g7', funcaoId: 'f-aux' },
    ]));
  });

  it('escalar na vaga de uma guarnição fora da meta não mexe na meta do dia (decisão 2-b)', async () => {
    const f = api(comVaga([{ escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '20:00' }]), EU_EXEMPLO, {
      'GET /api/escalas/e-ord/mes/2026-12/candidatos': { status: 200, corpo: CANDIDATOS },
      'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA_VAZIA('e-ord') },
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Auxiliar: vaga 8h às 16h' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: /ZULU/ }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/escalas/e-ord/alocacoes')).toBe(1));
    expect(chamadasA(f, `PUT /api/unidades/u-1sb/meta-do-dia/${DIA}`)).toBe(0);
  });

  it('o trecho ocupado mostra as alocações dele, e "Remover" tira a escolhida', async () => {
    const f = api(EFETIVO, EU_EXEMPLO, { 'DELETE /api/alocacoes/a-2': { status: 200, corpo: ESCALA_VAZIA('e-ord') } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1' }));
    const dialogo = await screen.findByRole('dialog', { name: 'SD ALFA' });
    expect(within(dialogo).getByText('8h às 20h')).toBeInTheDocument();
    // os mesmos avisos da Escala do mês (achado da revisão final)
    expect(within(dialogo).getAllByText('Ele não volta para este turno quando a pré-escala for gerada de novo.')).toHaveLength(2);
    expect(within(dialogo).getByText('Sai também de: Chefe ABT.')).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Remover 20h às 8h' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('no trecho de acúmulo, "Tirar acúmulo" tira só o acúmulo', async () => {
    const acumulo: TrechoNoEfetivo = { ...ocupado('ECHO', 480, 1200, [{ alocacaoId: 'a-9', escalaId: 'e1', acumuloId: 'ac-1', inicio: '08:00', fim: '20:00', acumulaCom: ['Motorista ABT'] }]) };
    acumulo.ocupante!.acumulo = true;
    const f = api({ ...EFETIVO, guarnicoes: [guarnicao({ guarnicaoId: 'g7', nome: 'Resgate', funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[acumulo]] }] })] }, EU_EXEMPLO, {
      'DELETE /api/acumulos/ac-1': { status: 200, corpo: ESCALA_VAZIA('e-ord') },
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Auxiliar: SD ECHO, 8h às 20h, Pronto, matrícula 100001-1' }));
    const dialogo = await screen.findByRole('dialog', { name: 'SD ECHO' });
    expect(within(dialogo).queryByRole('button', { name: /^Remover/ })).toBeNull();
    expect(within(dialogo).getByText('Ele continua em Motorista ABT.')).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Tirar acúmulo 8h às 20h' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/acumulos/ac-1')).toBe(1));
  });
});

// 6.106: o bloco "Sem escala" e o trecho que vem do dia anterior (o desenho apagado de quem vem de ontem, da 6.133, está em efetivo-madrugada.test.tsx)
describe('efetivo por dia: sem escala e o que vem de ontem (6.106)', () => {
  const ONTEM = '2026-12-11';
  const vemDeOntem = ocupado('NOITE', 0, 420, [{ alocacaoId: 'a-noite', escalaId: 'e1', acumuloId: null, inicio: '00:00', fim: '07:00', acumulaCom: [], vemDoDia: ONTEM }]);
  const COM: EfetivoDoDia = {
    ...EFETIVO,
    guarnicoes: [guarnicao({ guarnicaoId: 'g3', nome: 'Resgate', ordem: 1, funcoes: [{ funcaoId: 'f-Motorista', funcao: 'Motorista', minimo: 1, cnhExigida: null, linhas: [[vemDeOntem]] }] })],
    semEscala: [
      { servico: { id: 's-exp', nome: 'Expediente', cor: '#8A94A1' }, inicio: '08:00', fim: '16:00', militares: [{ alocacaoId: 'x-1', militarId: 'm-1', posto: 'SD', nomeGuerra: 'ARAUJO', lotacao: 'DA / 2º GB', motorista: false, cnh: [] }] },
    ],
  };

  it('o bloco "Sem escala" vem depois das guarnições, um grupo por serviço e turno, com a seção na linha', async () => {
    api(COM);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const bloco = await screen.findByRole('region', { name: 'Sem escala' });
    expect(bloco).toHaveTextContent('Expediente');
    expect(bloco).toHaveTextContent('8h às 16h');
    const linha = within(bloco).getByRole('listitem');
    expect(linha).toHaveTextContent('ARAUJO');
    expect(linha).toHaveTextContent('DA / 2º GB');
    // 6.112: a seção numa linha própria da placa, inteira
    const secao = within(linha).getByText('DA / 2º GB');
    expect(secao.closest('[data-linha]')).toHaveClass('basis-full', 'order-6');
    expect(linha.querySelector('.truncate')).toBeNull();
    expect(within(bloco).queryByRole('button')).toBeNull();
    const cards = document.querySelector('[data-cards-do-efetivo]')!;
    expect(cards.compareDocumentPosition(bloco) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sem nada sem escala, o bloco não aparece', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'ACO' });
    expect(screen.queryByRole('region', { name: 'Sem escala' })).toBeNull();
  });
});
