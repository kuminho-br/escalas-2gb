import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade } from 'contratos';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.83: o choque entre dias vizinhos é um contorno só, ligando as duas células (passa por cima da linha de segunda-feira); quando o outro dia está fora do mês, o contorno fica aberto na borda.
// Dezembro de 2026 (dia 1 = terça; o 6 é domingo e o 7, segunda). Dados fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (n: number): BlocoDaGrade => ({ alocacaoId: `a-${n}`, servico: PRONTO, letra: 'B', inicio: '19:00', fim: '07:00' });
const linha = (choques: string[], paresDeChoque: LinhaDaGrade['paresDeChoque']): LinhaDaGrade => ({
  militarId: 'm-cabo', posto: 'CB', nomeGuerra: 'CABO', matricula: '100001-1', jornada: 'pronto', dias: Object.fromEntries(choques.filter((d) => d.startsWith('2026-12')).map((d) => [d, [bloco(Number(d.slice(8)))]])),
  choques, paresDeChoque, afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const grade = (l: LinhaDaGrade): GradeDoMes => ({ mes: '2026-12', dias: DIAS, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [l] }] });
function abrirComChoque(l: LinhaDaGrade) {
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: grade(l) } });
  abrir('/grade?mes=2026-12');
  return waitFor(() => expect(document.querySelector('[data-data="2026-12-04"]')).not.toBeNull());
}
const celula = (n: number) => document.querySelector<HTMLElement>(`button[data-data="${dia(n)}"]`)!;

afterEach(() => localStorage.clear());

describe('o contorno contínuo do choque entre dias vizinhos (6.83)', () => {
  it('choque entre o dia 4 e o 5 liga as duas células: a da esquerda perde a borda direita e a da direita, a esquerda', async () => {
    await abrirComChoque(linha([dia(4), dia(5)], [{ de: dia(4), ate: dia(5) }]));
    expect(celula(4)).toHaveAttribute('data-choque-seguinte', 'liga');
    expect(celula(4)).not.toHaveAttribute('data-choque-anterior');
    expect(celula(5)).toHaveAttribute('data-choque-anterior', 'liga');
    expect(celula(5)).not.toHaveAttribute('data-choque-seguinte');
    // o contorno é um só: a célula da esquerda não tem a borda da direita (e passa por cima da linha entre as colunas), a da direita não tem a da esquerda
    expect(celula(4)).toHaveClass('after:border-r-0', 'after:-right-[3px]');
    expect(celula(4)).not.toHaveClass('after:border-l-0');
    expect(celula(5)).toHaveClass('after:border-l-0');
    expect(celula(5)).not.toHaveClass('after:border-r-0');
    // as duas continuam marcadas como choque (o campo `choques` não mudou)
    expect(celula(4)).toHaveAttribute('data-choque');
    expect(celula(5)).toHaveAttribute('data-choque');
  });

  it('o contorno passa por cima da linha da semana: o domingo 6 e a segunda 7 se ligam', async () => {
    await abrirComChoque(linha([dia(6), dia(7)], [{ de: dia(6), ate: dia(7) }]));
    expect(celula(6)).toHaveAttribute('data-choque-seguinte', 'liga');
    expect(celula(7)).toHaveAttribute('data-choque-anterior', 'liga');
    expect(celula(7).closest('td')).toHaveClass('border-l');
    expect(celula(6)).toHaveClass('after:-right-[3px]');
  });

  it('choque no mesmo dia continua com o contorno de uma célula só, inteiro', async () => {
    await abrirComChoque(linha([dia(10)], [{ de: dia(10), ate: dia(10) }]));
    const c = celula(10);
    expect(c).toHaveAttribute('data-choque');
    expect(c).not.toHaveAttribute('data-choque-anterior');
    expect(c).not.toHaveAttribute('data-choque-seguinte');
    expect(c).toHaveClass('after:border-2', 'after:border-alerta');
    expect(c).not.toHaveClass('after:border-l-0');
    expect(c).not.toHaveClass('after:border-r-0');
  });

  it('choque com o dia 1 do mês seguinte fica aberto na borda (e o mesmo no começo do mês)', async () => {
    await abrirComChoque(linha([dia(31), dia(1)], [{ de: dia(31), ate: '2027-01-01' }, { de: '2026-11-30', ate: dia(1) }]));
    expect(celula(31)).toHaveAttribute('data-choque-seguinte', 'aberto');
    expect(celula(31)).toHaveClass('after:border-r-0');
    expect(celula(31)).not.toHaveClass('after:-right-[3px]');
    expect(celula(1)).toHaveAttribute('data-choque-anterior', 'aberto');
    expect(celula(1)).toHaveClass('after:border-l-0');
  });

  it('o par de dois dias que não são vizinhos não liga nada', async () => {
    await abrirComChoque(linha([dia(12), dia(14)], [{ de: dia(12), ate: dia(14) }]));
    expect(celula(12)).not.toHaveAttribute('data-choque-seguinte');
    expect(celula(14)).not.toHaveAttribute('data-choque-anterior');
    expect(screen.getByRole('button', { name: /dia 12:.*choque/ })).toBeInTheDocument();
  });
});
