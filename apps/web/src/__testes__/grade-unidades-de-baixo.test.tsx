import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDia, UnidadeDaConsulta } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.111: o botão "Unidades de baixo", o agrupamento e a marca "em rascunho" no serviço de outra unidade. Dezembro de 2026; nomes fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DIA = `${MES}-10`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto-3', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const deFora = (emRascunho: boolean): BlocoDaGrade => ({ alocacaoId: 'a-fora', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', deOutraUnidade: { unidadeSigla: '3ª SB', emRascunho } });
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const gradeCom = (emRascunho: boolean, grupos: GradeDoMes['grupos'] = []): GradeDoMes => ({
  mes: MES, dias: DIAS, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('DUPLO', { dias: { [DIA]: [deFora(emRascunho)] } })] }, ...grupos],
});
const unidade = (id: string, sigla: string, maeId: string | null): UnidadeDaConsulta => ({ id, sigla, nivel: 4, maeId });
const SEM_FILHAS = [unidade('u-1sb', '1ª SB', 'u-gb')];
const COM_FILHAS = [...SEM_FILHAS, unidade('u-pb', 'PB', 'u-1sb')];

const ROTA = `GET /api/unidades/u-1sb/grade/${MES}`;
function api({ grade = gradeCom(true), unidades = COM_FILHAS, extra = {} }: { grade?: GradeDoMes; unidades?: UnidadeDaConsulta[]; extra?: Parameters<typeof simularApi>[0] } = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA]: { status: 200, corpo: grade }, 'GET /api/consulta/unidades': { status: 200, corpo: unidades }, ...extra });
}
type Falso = ReturnType<typeof simularApi>;
/** A busca (o que vem depois do ?) das leituras da Grade, na ordem. */
const pedidosDaGrade = (f: Falso) =>
  f.mock.calls.map(([e]) => new URL(String(e instanceof Request ? e.url : e), 'http://x')).filter((u) => u.pathname === `/api/unidades/u-1sb/grade/${MES}`).map((u) => u.search);
const botao = () => screen.findByRole('button', { name: 'Unidades de baixo' });
const agrupar = () => screen.queryByRole('group', { name: 'Agrupar' });

afterEach(() => localStorage.clear());

describe('o botão "Unidades de baixo" (6.111)', () => {
  it('só aparece em unidade com unidades abaixo', async () => {
    api({ unidades: SEM_FILHAS });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('table', { name: /dezembro de 2026/i });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'Unidades de baixo' })).toBeNull();
  });

  it('desligado por padrão; ligado, pede as de baixo agrupadas por unidade; "Por equipe" troca; desligado, volta ao de antes', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    const b = await botao();
    expect(b).toHaveAttribute('aria-pressed', 'false');
    expect(agrupar()).toBeNull();
    expect(pedidosDaGrade(f)).toEqual(['']);
    await userEvent.click(b);
    await waitFor(() => expect(pedidosDaGrade(f).at(-1)).toBe('?abaixo=1&agrupar=unidade'));
    expect(b).toHaveAttribute('aria-pressed', 'true');
    const g = within(agrupar()!);
    expect(g.getByRole('button', { name: 'Por unidade' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(g.getByRole('button', { name: 'Por equipe' }));
    await waitFor(() => expect(pedidosDaGrade(f).at(-1)).toBe('?abaixo=1&agrupar=equipe'));
    expect(within(agrupar()!).getByRole('button', { name: 'Por equipe' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(await botao());
    expect(await botao()).toHaveAttribute('aria-pressed', 'false');
    expect(agrupar()).toBeNull();
  });

  it('o navegador lembra a escolha da unidade', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await botao());
    await userEvent.click(within(agrupar()!).getByRole('button', { name: 'Por equipe' }));
    cleanup();
    const f = api();
    abrir(`/grade?mes=${MES}`);
    expect(await botao()).toHaveAttribute('aria-pressed', 'true');
    expect(pedidosDaGrade(f)[0]).toBe('?abaixo=1&agrupar=equipe');
  });

  it('agrupando por unidade, o filtro se chama "Unidade"', async () => {
    api({ grade: gradeCom(true, [{ chave: 'unidade:u-pb', nome: 'PB', linhas: [linha('PERTO', { unidadeId: 'u-pb', unidadeSigla: 'PB' })] }]) });
    abrir(`/grade?mes=${MES}`);
    expect(await screen.findByRole('group', { name: 'Unidade' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Equipe' })).toBeNull();
  });
});

// com as unidades de baixo, duas seções podem ter cada uma o seu "Pronto": na legenda, no filtro e no resumo é um serviço só, pelo nome
describe('o mesmo serviço em duas unidades (6.111)', () => {
  const aqui = (alocacaoId: string, id: string): BlocoDaGrade => ({ alocacaoId, servico: { ...PRONTO, id }, letra: 'A', inicio: '08:00', fim: '20:00' });
  const GRADE: GradeDoMes = {
    mes: MES, dias: DIAS, grupos: [
      { chave: 'unidade:u-1sb', nome: '1ª SB', linhas: [linha('UM', { dias: { [DIA]: [aqui('a1', 's-pronto-1')] } })] },
      { chave: 'unidade:u-pb', nome: 'PB', linhas: [linha('DOIS', { unidadeId: 'u-pb', unidadeSigla: 'PB', dias: { [DIA]: [aqui('a2', 's-pronto-pb')] } })] },
    ],
  };

  it('aparece uma vez na legenda, filtra os dois e soma no resumo', async () => {
    api({ grade: GRADE });
    abrir(`/grade?mes=${MES}`);
    const legenda = await screen.findByRole('list', { name: 'Legenda' });
    const itens = within(legenda).getAllByRole('button', { name: 'Pronto' });
    expect(itens).toHaveLength(1);
    await userEvent.click(itens[0]!);
    expect(document.querySelectorAll('[data-bloco]')).toHaveLength(2);
    expect(document.querySelector('[data-fora-do-filtro]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 10' }));
    const r = await screen.findByRole('dialog');
    expect(within(within(r).getByRole('group', { name: 'Ordinário: 2' })).getAllByRole('listitem').map((i) => i.textContent)).toEqual(['Pronto 2']);
  });
});

describe('a marca "em rascunho" (6.111)', () => {
  it('a célula e a dica dizem "em rascunho", e a legenda explica a marca', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const c = await screen.findByRole('button', { name: 'SD DUPLO, dia 10: Escalado em outra unidade: Pronto A (3ª SB), em rascunho' });
    const marca = c.querySelector('[data-de-outra-unidade]')!;
    expect(marca).toHaveAttribute('title', 'Escalado em outra unidade: Pronto A (3ª SB), em rascunho');
    expect(marca).toHaveAttribute('data-em-rascunho');
    // o contorno do quadradinho de outra unidade já é tracejado: o rascunho é um ponto no canto, também na legenda
    expect(marca).toHaveClass('de-outra-unidade', 'em-rascunho');
    const item = within(screen.getByRole('list', { name: 'Legenda' })).getByText('Em rascunho na outra unidade');
    expect(item.querySelector('.em-rascunho')).not.toBeNull();
  });

  it('com a escala de lá publicada, sem a marca', async () => {
    api({ grade: gradeCom(false) });
    abrir(`/grade?mes=${MES}`);
    const c = await screen.findByRole('button', { name: 'SD DUPLO, dia 10: Escalado em outra unidade: Pronto A (3ª SB)' });
    expect(c.querySelector('[data-em-rascunho]')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Legenda' })).queryByText('Em rascunho na outra unidade')).toBeNull();
  });

  it('o painel do dia também diz', async () => {
    const painel: PainelDoDia = {
      semLancar: null,
      militar: { militarId: 'm-DUPLO', posto: 'SD', nomeGuerra: 'DUPLO', matricula: '100001-1', equipe: null, jornada: 'pronto', cnh: [], voluntarioPjes: false },
      data: DIA, afastamento: null, disponibilidade: [], choques: [], opcoes: [],
      servicos: [{ alocacaoId: 'a-fora', escalaId: null, escala: '', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: null, funcao: null, acumulaCom: [], deOutraUnidade: { unidadeSigla: '3ª SB', emRascunho: true } }],
    };
    api({ extra: { [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-DUPLO/dias/${DIA}`]: { status: 200, corpo: painel } } });
    abrir(`/grade?mes=${MES}&militar=m-DUPLO&dia=${DIA}`);
    const p = await screen.findByRole('complementary', { name: 'Dia de SD DUPLO' });
    expect(await within(p).findByText('Escalado em outra unidade (3ª SB), em rascunho')).toBeInTheDocument();
  });
});
