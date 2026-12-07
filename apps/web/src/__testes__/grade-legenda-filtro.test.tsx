import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.110 (item 127): clicar num item da legenda mostra só os registros dele e deixa os outros claros, sem tirar linhas. Dezembro de 2026 (dados fictícios).
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const dia = (mes: string, n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const diasDe = (mes: string) => Array.from({ length: 31 }, (_, i) => ({ data: dia(mes, i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const SERVICO = {
  pronto: { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const },
  saldo: { id: 's-saldo', nome: 'Saldo', cor: '#2B7BB9', tipo: 'ordinario' as const },
};
let n = 0;
const bloco = (s: keyof typeof SERVICO, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: `a${++n}`, servico: SERVICO[s], letra: 'A', inicio: '08:00', fim: '20:00', ...extra });
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [],
  motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const gradeDe = (mes: string): GradeDoMes => ({
  mes,
  dias: diasDe(mes),
  grupos: [
    {
      chave: 'eq', nome: 'Alfa', linhas: [
        linha('CABO', { dias: { [dia(mes, 3)]: [bloco('pronto', { permuta: { id: 'p1', numero: '1/2026' } })] }, choques: [dia(mes, 3)], paresDeChoque: [{ de: dia(mes, 3), ate: dia(mes, 3) }] }),
        linha('BRAGA', { dias: { [dia(mes, 3)]: [bloco('saldo'), bloco('pronto', { deOutraUnidade: { unidadeSigla: '2ª SB', emRascunho: false } })] } }),
        linha('FOLGA', { afastamentos: [{ tipo: 'Férias', inicio: dia(mes, 2), fim: dia(mes, 4), inicioReal: dia(mes, 2), fimReal: dia(mes, 4) }] }),
      ],
    },
  ],
});

function entrar() {
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: gradeDe('2026-12') },
    'GET /api/unidades/u-1sb/grade/2027-01': { status: 200, corpo: gradeDe('2027-01') },
  });
  abrir('/grade?mes=2026-12');
}
const legenda = () => screen.findByRole('list', { name: 'Legenda' });
const item = async (nome: string) => within(await legenda()).getByRole('button', { name: nome });
const clicar = async (nome: string) => userEvent.click(await item(nome));
/** Os quadradinhos do dia 3, "militar serviço", separados em claros (fora do filtro) e acesos. */
function quadradinhos() {
  const todos = [...document.querySelectorAll<HTMLElement>('tbody tr[data-militar]')].flatMap((tr) =>
    [...tr.querySelectorAll<HTMLElement>('[data-data="2026-12-03"] [data-bloco]')].map((b) => ({ nome: `${tr.dataset.militar!.slice(2)} ${b.dataset.bloco!.slice(2)}${b.hasAttribute('data-de-outra-unidade') ? ' fora' : ''}`, claro: b.hasAttribute('data-fora-do-filtro') })),
  );
  return { acesos: todos.filter((x) => !x.claro).map((x) => x.nome), claros: todos.filter((x) => x.claro).map((x) => x.nome) };
}
const tracos = () => [...document.querySelectorAll<HTMLElement>('tbody [data-traco-do-afastado]')];
const linhas = () => document.querySelectorAll('tbody tr[data-militar]').length;

afterEach(() => localStorage.clear());

describe('a legenda filtra a Grade (6.110)', () => {
  it('só os serviços, "Afastado" e "Permuta" são botões; os outros itens são texto', async () => {
    entrar();
    const l = await legenda();
    expect(within(l).getAllByRole('button').map((b) => b.textContent)).toEqual(['Pronto', 'Saldo', 'Afastado', 'Permuta']);
    for (const b of within(l).getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false');
    expect(within(l).getByText('Choque de horário, afastamento ou ADM no Pronto').closest('button')).toBeNull();
    expect(within(l).getByText('Escalado em outra unidade').closest('button')).toBeNull();
  });

  it('clicar num serviço deixa claros os outros quadradinhos e o traço, sem tirar linhas; clicar em outro troca; no mesmo, tira', async () => {
    entrar();
    await clicar('Pronto');
    expect(await item('Pronto')).toHaveAttribute('aria-pressed', 'true');
    // o bloco de outra unidade fica claro, ainda que o serviço seja o mesmo: a conta do resumo não o leva
    expect(quadradinhos()).toEqual({ acesos: ['CABO pronto'], claros: ['BRAGA saldo', 'BRAGA pronto fora'] });
    expect(document.querySelector('[data-fora-do-filtro]')).toHaveClass('opacity-20');
    expect(tracos().every((t) => t.classList.contains('opacity-20'))).toBe(true);
    expect(linhas()).toBe(3);

    await clicar('Saldo');
    expect(await item('Pronto')).toHaveAttribute('aria-pressed', 'false');
    expect(await item('Saldo')).toHaveAttribute('aria-pressed', 'true');
    expect(quadradinhos().acesos).toEqual(['BRAGA saldo']);

    await clicar('Saldo');
    expect(await item('Saldo')).toHaveAttribute('aria-pressed', 'false');
    expect(quadradinhos().claros).toEqual([]);
    expect(tracos().some((t) => t.classList.contains('opacity-20'))).toBe(false);
  });

  it('"Permuta" deixa só os quadradinhos com a marca da permuta; "Afastado", só o traço do afastado', async () => {
    entrar();
    await clicar('Permuta');
    expect(quadradinhos().acesos).toEqual(['CABO pronto']);
    await clicar('Afastado');
    expect(quadradinhos().acesos).toEqual([]);
    expect(tracos().length).toBeGreaterThan(0);
    expect(tracos().some((t) => t.classList.contains('opacity-20'))).toBe(false);
  });

  it('com o resumo aberto, o resumo segue o filtro; no "Afastado", ninguém escalado e os afastados (Review Focus 4)', async () => {
    entrar();
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar o dia 3' }));
    const r = () => screen.getByRole('dialog', { name: 'Quinta-feira, 3 de dezembro' });
    const total = (t: string) => within(r()).getByText((_, el) => el?.tagName === 'P' && el.textContent === t);
    await screen.findByRole('dialog');
    total('2 militares escalados');
    await clicar('Afastado');
    total('0 militares escalados');
    expect(within(r()).getByText('1 afastado no dia')).toBeInTheDocument();
    expect(within(r()).getByText('Filtrado por: Afastado')).toBeInTheDocument();
    await clicar('Saldo');
    total('1 militar escalado');
    expect(within(r()).getByText('Filtrado por: Saldo')).toBeInTheDocument();
    expect(within(r()).getByText('0 afastados no dia')).toBeInTheDocument();
    await clicar('Saldo');
    total('2 militares escalados');
    expect(within(r()).queryByText(/Filtrado por/)).toBeNull();
  });

  it('com o filtro de um serviço que a busca tirou da tela, o item continua na legenda para ser desmarcado', async () => {
    entrar();
    await clicar('Saldo');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar militar' }), 'CABO');
    await waitFor(() => expect(linhas()).toBe(1));
    expect(await item('Saldo')).toHaveAttribute('aria-pressed', 'true');
    expect(quadradinhos().acesos).toEqual([]);
    await clicar('Saldo');
    expect(quadradinhos().acesos).toEqual(['CABO pronto']);
    expect(within(await legenda()).queryByRole('button', { name: 'Saldo' })).toBeNull();
  });

  // revisão final: o serviço filtrado pode sumir da grade inteira (o último foi removido) ou só existir nos achados da busca; sem o botão, a Grade ficava toda clara sem saída
  it('o item que filtra continua na legenda, com o nome, mesmo quando o serviço some dos dados', async () => {
    const dados = gradeDe('2026-12');
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: dados } });
    const router = abrir('/grade?mes=2026-12');
    await clicar('Saldo');
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 3' }));
    // o último Saldo do mês sai (pelo lote ou pelo painel do dia) e a Grade recarrega
    dados.grupos[0]!.linhas[1]!.dias = {};
    await router.options.context.queryClient.invalidateQueries();
    await waitFor(() => expect(quadradinhos().claros).toEqual(['CABO pronto']));
    expect(await item('Saldo')).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('dialog')).getByText('Filtrado por: Saldo')).toBeInTheDocument();
    await clicar('Saldo');
    expect(quadradinhos().claros).toEqual([]);
    expect(within(await legenda()).queryByRole('button', { name: 'Saldo' })).toBeNull();
  });

  it('trocar de mês tira o filtro', async () => {
    entrar();
    await clicar('Pronto');
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(screen.getByRole('table', { name: /janeiro de 2027/i })).toBeInTheDocument());
    expect(await item('Pronto')).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[data-fora-do-filtro]')).toBeNull();
  });
});
