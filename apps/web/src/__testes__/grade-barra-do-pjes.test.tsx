import { render, screen, within } from '@testing-library/react';
import type { GradeDoMes, LinhaDaGrade } from 'contratos';
import { describe, expect, it } from 'vitest';
import { TabelaDaGrade } from '@/componentes/grade/TabelaDaGrade';
import { dicaDoRisco, situacaoDaBarraPjes } from '@/lib/barra-do-pjes';
import { fixarHoje } from './relogio-fixo';

// 6.277 (item 238): a barra de PJES da Grade só para quem é Voluntário PJES; quem deixou de ser e tirou PJES no mês mantém a barra e o número, cortados por um risco vinho tracejado. Nomes fictícios.
fixarHoje();

describe('situacaoDaBarraPjes', () => {
  it('o voluntário tem a barra, com PJES ou com zero; o valor ausente (dado antigo) conta como voluntário', () => {
    expect(situacaoDaBarraPjes({ pjes: 3, voluntarioPjes: true })).toBe('barra');
    expect(situacaoDaBarraPjes({ pjes: 0, voluntarioPjes: true })).toBe('barra');
    expect(situacaoDaBarraPjes({ pjes: 2 })).toBe('barra');
  });

  it('quem não é voluntário: sem PJES no mês, a célula fica vazia; com PJES, a barra é riscada', () => {
    expect(situacaoDaBarraPjes({ pjes: 0, voluntarioPjes: false })).toBe('vazia');
    expect(situacaoDaBarraPjes({ pjes: 3, voluntarioPjes: false })).toBe('riscada');
  });

  it('a dica do risco diz quantos PJES ele tirou', () => {
    expect(dicaDoRisco(3)).toBe('Deixou de ser voluntário PJES; tirou 3 no mês.');
  });
});

const linha = (militarId: string, nomeGuerra: string, pjes: number, voluntarioPjes: boolean): LinhaDaGrade => ({
  militarId, posto: 'SD', nomeGuerra, matricula: `107${militarId.slice(1)}01-1`, jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null,
  unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes, diarias: 2, horasTiradas: 0, horasPedidas: 0, voluntarioPjes,
});
const GRADE: GradeDoMes = {
  mes: '2026-12',
  dias: [{ data: '2026-12-01', diaDaSemana: 2, feriado: null }],
  grupos: [{ chave: 'a', nome: 'Alfa', linhas: [linha('m1', 'SOUZA', 3, true), linha('m2', 'COSTA', 0, false), linha('m3', 'ALVES', 3, false)] }],
};

describe('a coluna PJES da Grade', () => {
  const desenhar = () => render(<TabelaDaGrade grade={GRADE} grupos={GRADE.grupos} maximos={{ pjes: 3, diarias: 2 }} escolhida={null} aoEscolher={() => undefined} recolhidas={new Set()} aoAlternar={() => undefined} />);
  /** As duas células finais (PJES e Diárias) da linha do militar. */
  const celulas = (nome: string) => {
    const linhaDoMilitar = screen.getByText(nome, { selector: '*' }).closest('tr')!;
    const tds = within(linhaDoMilitar).getAllByRole('cell');
    return { pjes: tds.at(-2)!, diarias: tds.at(-1)! };
  };

  it('o voluntário tem a barra e o número; quem não é voluntário e não tirou PJES fica com a célula vazia', () => {
    desenhar();
    const souza = celulas('SOUZA').pjes;
    expect(souza.querySelector('[data-barra]')).not.toBeNull();
    expect(souza).toHaveTextContent('3');
    expect(souza.querySelector('[data-risco]')).toBeNull();
    const costa = celulas('COSTA').pjes;
    expect(costa.querySelector('[data-barra]')).toBeNull();
    expect(costa.textContent).toBe('');
  });

  it('quem deixou de ser voluntário e tirou PJES mantém a barra e o número, cortados pelo risco, com a dica', () => {
    desenhar();
    const alves = celulas('ALVES').pjes;
    expect(alves.querySelector('[data-barra]')).not.toBeNull();
    expect(alves).toHaveTextContent('3');
    const risco = alves.querySelector('[data-risco]');
    expect(risco).not.toBeNull();
    expect(risco!.className).toMatch(/border-dashed/);
    expect(risco!.className).toMatch(/border-vinho-texto/);
    const barra = alves.querySelector('[title]');
    expect(barra).toHaveAttribute('title', dicaDoRisco(3));
    // o leitor de tela lê a dica (um span sem papel não tem nome): a barra é uma imagem com o nome da dica
    expect(within(alves).getByRole('img', { name: 'Deixou de ser voluntário PJES; tirou 3 no mês.' })).toBe(barra);
    expect(within(celulas('SOUZA').pjes).queryByRole('img')).toBeNull();
  });

  it('as três células da coluna PJES têm a mesma largura, e a coluna Diárias não muda', () => {
    desenhar();
    for (const nome of ['SOUZA', 'COSTA', 'ALVES']) {
      expect(celulas(nome).pjes.className, nome).toMatch(/\bw-16\b/);
      expect(celulas(nome).diarias.querySelector('[data-barra]'), nome).not.toBeNull();
      expect(celulas(nome).diarias.querySelector('[data-risco]'), nome).toBeNull();
    }
  });

  it('o risco passa por baixo do número: o número fica numa camada acima (legível também no tema escuro)', () => {
    desenhar();
    const alves = celulas('ALVES').pjes;
    const numero = alves.querySelector('span.font-cond')!;
    expect(numero.className).toMatch(/\bz-10\b/);
    expect(alves.querySelector('[data-risco]')!.className).not.toMatch(/\bz-10\b/);
  });
});
