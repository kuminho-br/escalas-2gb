import { screen, within } from '@testing-library/react';
import type { BlocoDaGrade, EfetivoDoDia, GradeDoMes, LinhaDaGrade } from 'contratos';
import { describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.85, Task 3: a marca da permuta na Grade (duas setas no canto do quadradinho), a legenda "Permuta" e o original riscado no Efetivo do dia. Dados fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const linha = (nome: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('ANDRADE', { [`${MES}-05`]: [bloco('a-1', { permuta: { id: 'p-1', numero: '12/2026' } })], [`${MES}-06`]: [bloco('a-2')] })] }],
};
const SEM_PERMUTA: GradeDoMes = { ...GRADE, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('ANDRADE', { [`${MES}-06`]: [bloco('a-2')] })] }] };

function grade(g: GradeDoMes) {
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: g } });
  abrir(`/grade?mes=${MES}`);
}

describe('a marca da permuta na Grade', () => {
  it('o quadradinho tem as setas e a dica "Permuta nº 12/2026"; o serviço sem permuta não tem', async () => {
    grade(GRADE);
    const celula = await screen.findByRole('button', { name: /^SD ANDRADE, dia 5/ });
    const marcadas = celula.querySelectorAll('[data-permuta]');
    expect(marcadas).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^SD ANDRADE, dia 6/ }).querySelector('[data-permuta]')).toBeNull();
    const quadrado = marcadas[0]!.parentElement!;
    expect(quadrado).toHaveAttribute('title', 'Permuta nº 12/2026');
    expect(quadrado).toHaveTextContent('A');
    // a cor e a letra seguem as do serviço: a marca é só um acréscimo
    expect(quadrado.style.backgroundColor).not.toBe('');
  });

  it('a legenda tem "Permuta" quando há um serviço em permuta, e não tem quando não há', async () => {
    grade(GRADE);
    const legenda = await screen.findByRole('list', { name: 'Legenda' });
    expect(within(legenda).getByText('Permuta')).toBeInTheDocument();
  });

  it('sem permuta, nem a marca nem a legenda', async () => {
    grade(SEM_PERMUTA);
    const legenda = await screen.findByRole('list', { name: 'Legenda' });
    expect(within(legenda).queryByText('Permuta')).toBeNull();
    expect(document.querySelector('[data-permuta]')).toBeNull();
  });
});

describe('o Efetivo do dia com permuta', () => {
  const EFETIVO = (permutaDe: { posto: string; nomeGuerra: string } | null): EfetivoDoDia => ({
    data: '2026-12-03', meta: { origem: 'padrao', total: 1, ativadas: 1 }, desativadas: [], cotas: [], semEscala: [], semFuncao: [],
    guarnicoes: [{
      guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '20:00' }], faltas: [], alocados: 1,
      funcoes: [{
        funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, cnhExigida: null,
        linhas: [[{ inicio: 480, fim: 1200, opcoes: [], ocupante: { militarId: 'm-novo', posto: 'SD', nomeGuerra: 'MOURA', matricula: '100002-2', servico: PRONTO, motorista: false, cnh: [], permutaDe, acumulo: false, alocacoes: [{ alocacaoId: 'a-1', escalaId: 'e1', acumuloId: null, inicio: '08:00', fim: '20:00', acumulaCom: [] }] } }]],
      }],
    }],
  });
  const abrirEfetivo = (e: EfetivoDoDia) => {
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/unidades/u-1sb/efetivo-do-dia/2026-12-03': { status: 200, corpo: e }, 'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] } });
    abrir('/efetivo-por-dia?data=2026-12-03');
  };

  it('mostra o original riscado e "Permuta" ao lado do novo', async () => {
    abrirEfetivo(EFETIVO({ posto: 'CB', nomeGuerra: 'ALMEIDA' }));
    const grupo = await screen.findByRole('group', { name: /^SD MOURA/ });
    const marca = grupo.querySelector('[data-permuta-de]')!;
    expect(marca).toHaveTextContent('Permuta');
    expect(within(marca as HTMLElement).getByText('CB ALMEIDA').tagName).toBe('S');
  });

  it('sem permuta, o trecho é o de sempre', async () => {
    abrirEfetivo(EFETIVO(null));
    const grupo = await screen.findByRole('group', { name: /^SD MOURA/ });
    expect(grupo.querySelector('[data-permuta-de]')).toBeNull();
  });
});
