import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDiaVisto, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, ehGravacao, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.159: a Grade da Visualização (/grade-da-corporacao), só leitura. A conta é a de um militar comum lotado na 1ª SB. Dados fictícios: dezembro de 2026 (dia 1 = terça).
fixarHoje('2026-12-08');

const LOTADO = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
const UNIDADES: UnidadeDaConsulta[] = [
  { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb' }, { id: 'u-pa', sigla: 'PA Centro', nivel: 5, maeId: 'u-1sb' },
];
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: i + 1 === 25 ? 'Natal' : null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const JES = { id: 's-jes', nome: 'JES', cor: '#6E56A8', tipo: 'pjes' as const };
const bloco = (servico: BlocoDaGrade['servico'], letra: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: `a-${servico.nome}-${letra}`, servico, letra, inicio: '08:00', fim: '20:00', ...extra });
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null,
  unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const GRADE: GradeDoMes = {
  mes: MES,
  dias: DIAS,
  grupos: [
    {
      chave: 'eq-alfa', nome: 'Alfa',
      linhas: [
        linha('ROCHA', { dias: { [dia(3)]: [bloco(PRONTO, 'A')], [dia(4)]: [bloco(JES, 'B', { inicio: '20:00', fim: '08:00', previa: true })] } }),
        linha('LIMA', { posto: 'CB', matricula: '100003-3', afastamentos: [{ tipo: 'Afastado', inicio: dia(10), fim: dia(12), inicioReal: dia(10), fimReal: dia(12) }] }),
      ],
    },
    { chave: 'eq-bravo', nome: 'Bravo', linhas: [linha('SOUSA', { matricula: '100002-2', dias: { [dia(14)]: [bloco(PRONTO, 'A')] } })] },
  ],
};
const ROTA = `GET /api/visualizacao/unidades/u-1sb/grade/${MES}`;
const painel = (militarId: string, data: string) => `GET /api/visualizacao/unidades/u-1sb/grade/${MES}/militares/${militarId}/dias/${data}`;
const DIA_DE_LIMA: PainelDoDiaVisto = {
  militar: { posto: 'CB', nomeGuerra: 'LIMA', matricula: '100003-3', equipe: 'Alfa', jornada: 'pronto', cnh: ['B'] },
  data: dia(11), afastado: true, servicos: [],
};
const DIA_DE_ROCHA: PainelDoDiaVisto = {
  militar: { posto: 'SD', nomeGuerra: 'ROCHA', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: [] },
  data: dia(4), afastado: false,
  servicos: [{ escala: 'Escala JES', servico: { nome: 'JES', cor: '#6E56A8' }, letra: 'B', inicio: '20:00', fim: '08:00', guarnicao: 'APH-02', funcao: 'Socorrista', previa: true }],
};

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    [ROTA]: { status: 200, corpo: GRADE },
    [painel('m-LIMA', dia(11))]: { status: 200, corpo: DIA_DE_LIMA },
    [painel('m-ROCHA', dia(4))]: { status: 200, corpo: DIA_DE_ROCHA },
    ...extra,
  });
}
// hoje (8/12) está no mês da Grade: a tabela rola até ele ao abrir, e o jsdom não tem scrollIntoView
const original = Element.prototype.scrollIntoView;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  Element.prototype.scrollIntoView = original;
});
const linhaDe = (nome: string) => screen.getByRole('rowheader', { name: new RegExp(nome) }).closest('tr') as HTMLElement;

describe('a Grade da Visualização', () => {
  it('o trilho mostra "Minha escala, Escalas, Grade, Efetivo do dia", nessa ordem, e a aba se chama "Grade"', async () => {
    api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    const trilho = screen.getByRole('navigation', { name: 'Navegação principal' });
    const nomes = within(trilho).getAllByRole('link').map((l) => l.textContent).filter((n) => ['Minha escala', 'Escalas', 'Grade', 'Efetivo do dia'].includes(n ?? ''));
    expect(nomes).toEqual(['Minha escala', 'Escalas', 'Grade', 'Efetivo do dia']);
    expect(document.title).toBe('Grade · Sistema de Gestão - 2º GB');
  });

  it('abre na unidade de lotação, com os filtros da Grade da Confecção', async () => {
    const f = api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    expect(chamadasA(f, ROTA)).toBeGreaterThan(0);
    expect(screen.getByLabelText('Buscar militar')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar outro militar')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Unidades subordinadas' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Equipe' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Esconder quem está afastado o mês todo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expandir grade' })).toBeInTheDocument();
  });

  it('sem nada que grava: sem "Em lote", sem Permutas, sem a cota do saldo, sem PJES e Diárias, e o nome não abre a ficha', async () => {
    const f = api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    expect(screen.queryByRole('button', { name: /Em lote/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Permutas/ })).toBeNull();
    expect(document.querySelector('[data-cota-de-saldo]')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'PJES' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Diárias' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Abrir a ficha/ })).toBeNull();
    expect(f.mock.calls.some(ehGravacao)).toBe(false);
  });

  it('o clique na célula abre o painel do dia, só com o que o militar tem: "Afastado", sem trocar, remover, permutar, adicionar nem voluntariado', async () => {
    api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /LIMA/ });
    await userEvent.click(within(linhaDe('LIMA')).getByRole('button', { name: /CB LIMA, dia 11:/ }));
    const p = await screen.findByRole('complementary', { name: 'Dia de CB LIMA' });
    expect(await within(p).findByText('Afastado')).toBeInTheDocument();
    expect(within(p).getByText('Matrícula 100003-3, equipe Alfa, jornada Pronto')).toBeInTheDocument();
    expect(within(p).getByText('CNH B')).toBeInTheDocument();
    expect(within(p).getByText('Sem serviço neste dia.')).toBeInTheDocument();
    for (const nome of [/Trocar/, /Remover/, /Permutar/, /Adicionar serviço/]) expect(within(p).queryByRole('button', { name: nome })).toBeNull();
    expect(p.textContent).not.toMatch(/voluntari/i);
  });

  it('o painel mostra o serviço com o horário, a escala, a guarnição e a função, e a marca de prévia', async () => {
    api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    await userEvent.click(within(linhaDe('ROCHA')).getByRole('button', { name: /SD ROCHA, dia 4:/ }));
    const p = await screen.findByRole('complementary', { name: 'Dia de SD ROCHA' });
    const servico = await within(p).findByRole('listitem', { name: /JES B/ });
    expect(within(servico).getByText('JES B')).toBeInTheDocument();
    expect(within(servico).getByText('20h às 8h')).toBeInTheDocument();
    expect(within(servico).getByText('Prévia')).toBeInTheDocument();
    expect(within(servico).getByText('Escala JES · APH-02 · Socorrista')).toBeInTheDocument();
    for (const nome of [/Trocar/, /Remover/, /Permutar/, /Adicionar serviço/]) expect(within(p).queryByRole('button', { name: nome })).toBeNull();
  });

  it('o bloco da escala em prévia leva a marca de prévia, na célula e na legenda', async () => {
    api();
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    const celula = within(linhaDe('ROCHA')).getByRole('button', { name: 'SD ROCHA, dia 4: JES B em prévia' });
    expect(celula.querySelector('[data-bloco][data-previa]')).not.toBeNull();
    // o Pronto do dia 3 é de escala publicada: sem a marca
    expect(within(linhaDe('ROCHA')).getByRole('button', { name: 'SD ROCHA, dia 3: Pronto A' }).querySelector('[data-previa]')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Legenda' })).getByText('Em prévia')).toBeInTheDocument();
  });

  it('o serviço em prévia de outra unidade diz "em prévia", e não "em rascunho" (revisão final, achado 2)', async () => {
    const deOutra = bloco(JES, 'A', { previa: true, deOutraUnidade: { unidadeSigla: '2ª SB', emRascunho: false } });
    const comOutra: GradeDoMes = { ...GRADE, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('ROCHA', { dias: { [dia(6)]: [deOutra] } })] }] };
    api({ [ROTA]: { status: 200, corpo: comOutra } });
    abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    expect(within(linhaDe('ROCHA')).getByRole('button', { name: 'SD ROCHA, dia 6: Escalado em outra unidade: JES A (2ª SB), em prévia' })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Legenda' })).queryByText(/rascunho/)).toBeNull();
  });

  it('o dia do cabeçalho leva ao Efetivo daquele dia, na mesma unidade', async () => {
    api();
    const router = abrir('/grade-da-corporacao');
    await screen.findByRole('rowheader', { name: /ROCHA/ });
    await userEvent.click(screen.getByRole('link', { name: 'Ver o efetivo do dia 8' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-da-corporacao'));
    expect(router.state.location.search).toEqual({ dia: '2026-12-08', unidade: 'u-1sb' });
  });
});
