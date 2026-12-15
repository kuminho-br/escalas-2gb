import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.89, Task 5: clicar no dia (no cabeçalho) marca a coluna inteira e o cabeçalho, com o mesmo tom da coluna da célula escolhida; um dia por vez (o resumo que abre junto é da 6.110). Dezembro e janeiro de 2026/27 (dados fictícios).
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const dia = (mes: string, n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const diasDe = (mes: string) => Array.from({ length: 31 }, (_, i) => ({ data: dia(mes, i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (mes: string): BlocoDaGrade => ({ alocacaoId: `a-${mes}`, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' });
const linha = (mes: string, nomeGuerra: string, dias: LinhaDaGrade['dias'] = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const gradeDe = (mes: string): GradeDoMes => ({ mes, dias: diasDe(mes), grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha(mes, 'CABO', { [dia(mes, 2)]: [bloco(mes)] }), linha(mes, 'SD1')] }] });

function api() {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: gradeDe('2026-12') },
    'GET /api/unidades/u-1sb/grade/2027-01': { status: 200, corpo: gradeDe('2027-01') },
  });
}
const botaoDoDia = (n: number) => screen.findByRole('button', { name: `Marcar o dia ${n}` });
const marcadas = () => [...document.querySelectorAll('[data-coluna-marcada]')];

afterEach(() => localStorage.clear());

describe('clicar no dia marca a coluna (6.89)', () => {
  it('clicar no dia marca a coluna e o cabeçalho', async () => {
    api();
    abrir('/grade?mes=2026-12');
    const botao = await botaoDoDia(5);
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    expect(marcadas()).toHaveLength(0);
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    // o cabeçalho e uma célula por linha (2 linhas), todos do dia 5; a coluna leva o mesmo tom vermelho claro da célula escolhida
    const cabecalho = marcadas().find((c) => c.tagName === 'TH');
    expect(cabecalho).toHaveAttribute('data-coluna', '2026-12-05');
    expect(cabecalho).toHaveClass('bg-grade-marca');
    const celulas = marcadas().filter((c) => c.tagName === 'TD');
    expect(celulas).toHaveLength(2);
    expect(celulas.every((c) => c.getAttribute('data-coluna') === '2026-12-05' && c.classList.contains('bg-vinho-texto/[0.06]'))).toBe(true);
  });

  it('clicar de novo desmarca; em outro dia, troca', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await userEvent.click(await botaoDoDia(5));
    await userEvent.click(await botaoDoDia(9));
    expect(screen.getByRole('button', { name: 'Marcar o dia 5' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Marcar o dia 9' })).toHaveAttribute('aria-pressed', 'true');
    expect(marcadas().every((c) => c.getAttribute('data-coluna') === '2026-12-09')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 9' }));
    expect(marcadas()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Marcar o dia 9' })).toHaveAttribute('aria-pressed', 'false');
  });

  // 6.110: o resumo do dia abre junto da marca; clicar numa célula é clicar fora dele, e a marca sai
  it('não abre o painel do dia; escolher uma célula fecha o resumo e tira a marca', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await userEvent.click(await botaoDoDia(5));
    expect(screen.queryByRole('complementary')).toBeNull();
    await userEvent.click(within(screen.getByRole('rowheader', { name: /CABO/ }).closest('tr')!).getByRole('button', { name: /dia 2:/ }));
    await waitFor(() => expect(document.querySelector('[data-linha-marcada]')).not.toBeNull());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(new Set(marcadas().map((c) => c.getAttribute('data-coluna')))).toEqual(new Set(['2026-12-02']));
    expect(screen.getByRole('button', { name: 'Marcar o dia 5' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('com a célula escolhida, marcar um dia mantém as duas colunas marcadas', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await botaoDoDia(5);
    await userEvent.click(within(screen.getByRole('rowheader', { name: /CABO/ }).closest('tr')!).getByRole('button', { name: /dia 2:/ }));
    await userEvent.click(await botaoDoDia(5));
    expect(new Set(marcadas().map((c) => c.getAttribute('data-coluna')))).toEqual(new Set(['2026-12-05', '2026-12-02']));
  });

  it('trocar de mês tira a marca', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await userEvent.click(await botaoDoDia(5));
    expect(marcadas().length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(screen.getByRole('table', { name: /janeiro de 2027/i })).toBeInTheDocument());
    expect(marcadas()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Marcar o dia 5' })).toHaveAttribute('aria-pressed', 'false');
    // voltar a dezembro: o dia 5 não volta marcado (a marca saiu na troca, e não só ficou fora de vista)
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(screen.getByRole('table', { name: /dezembro de 2026/i })).toBeInTheDocument());
    expect(marcadas()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Marcar o dia 5' })).toHaveAttribute('aria-pressed', 'false');
  });
});
