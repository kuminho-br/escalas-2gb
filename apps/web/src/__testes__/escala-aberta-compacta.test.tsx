import { mesPorExtenso, somarMeses, type CardDaGuarnicao, type DiaDaEscala, type EscalaDoMes, type EstadoDoMes, type FaixaDoDia, type FuncaoNoCard, type OcupanteDaVaga } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.160.1, Tarefa 1: os dias da escala aberta (Visualização) no painel compacto do mockup aprovado em 09/12: o número e o dia da semana, a barra, e a faixa com
// "1º turno · 7h às 19h" e uma linha por pessoa (a função e "posto nome"). Só leitura. Militares e guarnições fictícios (D7).
const MES = mesAtual();
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null } };
const ocupante = (posto: string, nome: string): OcupanteDaVaga => ({
  alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto, nomeGuerra: nome, motorista: false, cnh: [], matricula: '', servico: { id: 's1', nome: 'Defensoria', cor: '#8C4A7A' }, letra: 'A',
});
const funcao = (nome: string, ...ocupantes: OcupanteDaVaga[]): FuncaoNoCard => ({ funcaoId: `f-${nome}`, funcao: nome, minimo: 1, maximo: 1, cnhExigida: null, ocupantes });
const guarnicao = (nome: string, ...funcoes: FuncaoNoCard[]): CardDaGuarnicao => ({ guarnicaoId: `g-${nome}`, nome, viatura: null, prioridade: 1, completa: true, faltam: [], funcoes });
const faixa = (inicio: string, fim: string, guarnicoes: CardDaGuarnicao[], semPosto: OcupanteDaVaga[] = []): FaixaDoDia => ({
  inicio, fim, noturna: false, turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Defensoria', cor: '#8C4A7A', letra: 'A' }], guarnicoes, semPosto, removidos: [],
});
const dia = (n: number, diaDaSemana: number, faixas: FaixaDoDia[], feriado: string | null = null): DiaDaEscala => ({ data: `${MES}-${String(n).padStart(2, '0')}`, diaDaSemana, feriado, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
const DEFENSORIA = guarnicao('Defensoria', funcao('Chefe', ocupante('3º SGT', 'ROCHA')), funcao('Auxiliar'));
const escala = (dias: DiaDaEscala[]): EscalaDoMes => ({
  escalaId: 'e9', unidadeId: 'u-1sb', nome: 'Defensoria', mes: MES, dias, resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
  estado: { estado: 'publicada', emRetificacao: false, em: '2026-11-28T15:00:00.000Z', por: null }, podePublicar: false, podeAlterarPassado: false,
  documento: { titulo: 'Escala Defensoria Pública', militares: 'todos', dias: 'todos' },
});
const abrirCom = (dias: DiaDaEscala[], militares: 'todos' | 'escalados' = 'todos') => {
  const corpo = { ...escala(dias), documento: { titulo: 'Escala Defensoria Pública', militares, dias: 'todos' as const } };
  simularApi({ '/api/eu': { status: 200, corpo: COMUM }, 'GET /api/consulta/unidades': { status: 200, corpo: [] }, [`GET /api/visualizacao/escalas/e9/mes/${MES}`]: { status: 200, corpo } });
  abrir('/escalas-da-corporacao/e9');
};
const doDia = async (n: number) => within(await screen.findByRole('region', { name: `Dia ${n}` }));
const linhas = (d: ReturnType<typeof within>) => d.getAllByTestId('linha-do-turno').map((l: HTMLElement) => l.textContent);

describe('o painel compacto da escala aberta (6.160.1)', () => {
  it('o dia: o número, o dia da semana curto, o turno com as horas e uma linha por pessoa; a função sem ninguém diz "Sem escalado"', async () => {
    abrirCom([dia(1, 1, [faixa('07:00', '19:00', [DEFENSORIA])])]);
    const d = await doDia(1);
    expect(d.getByText('1')).toBeInTheDocument();
    expect(d.getByText('seg')).toBeInTheDocument();
    expect(d.getByText('1º turno · 7h às 19h')).toBeInTheDocument();
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHA', 'AuxiliarSem escalado']);
    // a guarnição única não tem o nome no painel, como no mockup
    expect(d.queryByText('Defensoria')).toBeNull();
    // só leitura: nenhum botão no dia
    expect(d.queryAllByRole('button')).toEqual([]);
  });

  it('o feriado: o número em alerta e o nome embaixo; o fim de semana muda o fundo', async () => {
    abrirCom([dia(25, 5, [faixa('07:00', '19:00', [DEFENSORIA])], 'Natal'), dia(26, 6, [faixa('07:00', '19:00', [DEFENSORIA])])]);
    const natal = await doDia(25);
    expect(natal.getByText('Natal')).toBeInTheDocument();
    expect(natal.getByText('25').className).toMatch(/text-alerta/);
    expect(screen.getByRole('region', { name: 'Dia 25' })).not.toHaveAttribute('data-fim-de-semana');
    expect(screen.getByRole('region', { name: 'Dia 26' })).toHaveAttribute('data-fim-de-semana');
    expect((await doDia(26)).getByText('26').className).not.toMatch(/text-alerta/);
  });

  it('duas guarnições na faixa: o nome de cada uma antes das linhas dela (decisão B)', async () => {
    const abs = guarnicao('ABS', funcao('Motorista', ocupante('CB', 'LEAL')));
    abrirCom([dia(2, 2, [faixa('07:00', '19:00', [DEFENSORIA, abs])])]);
    const d = await doDia(2);
    expect(d.getByText('Defensoria')).toBeInTheDocument();
    expect(d.getByText('ABS')).toBeInTheDocument();
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHA', 'AuxiliarSem escalado', 'MotoristaCB LEAL']);
  });

  it('a faixa que mistura serviços (o Pronto e o Saldo) diz o serviço de cada pessoa; com um serviço só, não (como no mockup) — revisão final', async () => {
    const saldo = { ...ocupante('CB', 'MOURA'), servico: { id: 's2', nome: 'Saldo', cor: '#2B7BB9' } };
    const mista: FaixaDoDia = { ...faixa('07:00', '19:00', [guarnicao('ABT', funcao('Chefe', ocupante('3º SGT', 'ROCHA')), funcao('Motorista', saldo))]), turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Defensoria', cor: '#8C4A7A', letra: 'A' }, { turnoId: 't2', servicoId: 's2', servico: 'Saldo', cor: '#2B7BB9', letra: 'A' }] };
    abrirCom([dia(6, 0, [mista]), dia(7, 1, [faixa('07:00', '19:00', [DEFENSORIA])])]);
    const d = await doDia(6);
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHADefensoria', 'MotoristaCB MOURASaldo']);
    expect(linhas(await doDia(7))).toEqual(['Chefe3º SGT ROCHA', 'AuxiliarSem escalado']);
  });

  it('com duas guarnições, a viatura vem junto do nome de cada uma — revisão final', async () => {
    const abt = { ...guarnicao('ABT', funcao('Chefe', ocupante('SD', 'NUNES'))), viatura: 'ABT-21' };
    abrirCom([dia(8, 2, [faixa('07:00', '19:00', [abt, guarnicao('APH', funcao('Socorrista', ocupante('CB', 'LEAL')))])])]);
    const d = await doDia(8);
    expect(d.getByText('ABT · ABT-21')).toBeInTheDocument();
    expect(d.getByText('APH')).toBeInTheDocument();
  });

  it('quem está no turno sem posto entra no fim, com "Sem função" (decisão C); a função com dois ocupantes tem duas linhas', async () => {
    const dupla = guarnicao('Defensoria', { ...funcao('Chefe', ocupante('3º SGT', 'ROCHA'), ocupante('CB', 'MOURA')), maximo: 2 });
    abrirCom([dia(3, 3, [faixa('07:00', '19:00', [dupla], [ocupante('SD', 'LIMA')])])]);
    expect(linhas(await doDia(3))).toEqual(['Chefe3º SGT ROCHA', 'ChefeCB MOURA', 'Sem funçãoSD LIMA']);
  });

  it('duas faixas: "1º turno" e "2º turno", com as horas de cada uma, e os minutos quando há (decisão A)', async () => {
    abrirCom([dia(4, 4, [faixa('07:30', '19:00', [DEFENSORIA]), faixa('19:00', '07:00', [guarnicao('ABT', funcao('Chefe', ocupante('SD', 'NUNES')))])])]);
    const d = await doDia(4);
    expect(d.getByText('1º turno · 7h30 às 19h')).toBeInTheDocument();
    expect(d.getByText('2º turno · 19h às 7h')).toBeInTheDocument();
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHA', 'AuxiliarSem escalado', 'ChefeSD NUNES']);
  });

  it('o dia sem faixa nenhuma ("Todos os dias"): o número e a barra, sem o texto do turno (Review Focus 2)', async () => {
    abrirCom([dia(5, 5, [])]);
    const d = await doDia(5);
    expect(d.getByText('5')).toBeInTheDocument();
    expect(d.queryByText(/turno/)).toBeNull();
    expect(d.queryAllByTestId('linha-do-turno')).toEqual([]);
  });

  it('os dias numa grade de painéis, cada um com o atraso da cascata', async () => {
    abrirCom([dia(1, 1, [faixa('07:00', '19:00', [DEFENSORIA])]), dia(2, 2, [faixa('07:00', '19:00', [DEFENSORIA])])]);
    await doDia(2);
    const grade = document.querySelector('[data-dias-compactos]')!;
    expect(grade).not.toBeNull();
    expect(screen.getByRole('region', { name: 'Dia 2' }).getAttribute('style')).toMatch(/animation-delay: 25ms/);
  });
});

// 6.203 (item 171): a marca de quem entrou por permuta, e "Sem escalado" só onde falta gente
describe('a escala aberta: a permuta e as vagas vazias (6.203)', () => {
  const opcional = (nome: string, ...ocupantes: OcupanteDaVaga[]): FuncaoNoCard => ({ ...funcao(nome, ...ocupantes), minimo: 0 });
  const porPermuta = (posto: string, nome: string): OcupanteDaVaga => ({ ...ocupante(posto, nome), permuta: { numero: '12/2026', deixou: { posto: 'CB', nomeGuerra: 'LEAL' } } });

  it('quem entrou por permuta tem a marca "permuta", em cinza, depois do nome; com ou sem função', async () => {
    abrirCom([dia(1, 1, [faixa('07:00', '19:00', [guarnicao('Defensoria', funcao('Chefe', porPermuta('3º SGT', 'ROCHA')), funcao('Motorista', ocupante('CB', 'MOURA')))], [porPermuta('SD', 'LIMA')])])]);
    const d = await doDia(1);
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHApermuta', 'MotoristaCB MOURA', 'Sem funçãoSD LIMApermuta']);
    const marcas = d.getAllByText('permuta');
    expect(marcas).toHaveLength(2);
    expect(marcas[0]!.className).toMatch(/text-apagado/);
  });

  it('a função opcional (mínimo 0) vazia some; a ocupada e a obrigatória vazia ficam', async () => {
    abrirCom([dia(2, 2, [faixa('07:00', '19:00', [guarnicao('Defensoria', funcao('Chefe'), opcional('Auxiliar'), opcional('Motorista', ocupante('CB', 'MOURA')))])])]);
    expect(linhas(await doDia(2))).toEqual(['ChefeSem escalado', 'MotoristaCB MOURA']);
  });

  it('a guarnição sem linha nenhuma não deixa o nome solto', async () => {
    abrirCom([dia(3, 3, [faixa('07:00', '19:00', [DEFENSORIA, guarnicao('ABS', opcional('Motorista'))])])]);
    const d = await doDia(3);
    expect(d.getByText('Defensoria')).toBeInTheDocument();
    expect(d.queryByText('ABS')).toBeNull();
  });

  it('com "só os escalados no documento", nenhum "Sem escalado" (nem o nome da guarnição vazia)', async () => {
    abrirCom([dia(4, 4, [faixa('07:00', '19:00', [DEFENSORIA, guarnicao('ABS', funcao('Motorista'))])])], 'escalados');
    const d = await doDia(4);
    expect(linhas(d)).toEqual(['Chefe3º SGT ROCHA']);
    expect(d.queryByText('Sem escalado')).toBeNull();
    expect(d.queryByText('ABS')).toBeNull();
  });
});

// 6.160.1, Tarefa 2: os dois consertos de antes da 6.160 e os testes que faltaram (Review Focus 4 e 5)
describe('a escala aberta: o mês trocado e a linha do estado (6.160.1)', () => {
  const MES_EXTENSO = mesPorExtenso(MES).replace(/^./, (x) => x.toUpperCase());
  const comEstado = (estado: EstadoDoMes, extra: Parameters<typeof simularApi>[0] = {}) => {
    const fetchFalso = simularApi({
      '/api/eu': { status: 200, corpo: COMUM }, 'GET /api/consulta/unidades': { status: 200, corpo: [] },
      [`GET /api/visualizacao/escalas/e9/mes/${MES}`]: { status: 200, corpo: { ...escala([dia(1, 1, [faixa('07:00', '19:00', [DEFENSORIA])])]), estado } },
      ...extra,
    });
    return fetchFalso;
  };
  const urls = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => (typeof e === 'string' ? e : e instanceof URL ? e.href : e.url));

  it('trocar de mês numa escala adaptada (?unidade= de uma unidade de baixo) continua lendo a da unidade de baixo (Review Focus 4)', async () => {
    const seguinte = somarMeses(MES, 1);
    const f = comEstado({ estado: 'publicada', emRetificacao: false, em: '2026-11-28T15:00:00.000Z', por: null }, {
      [`GET /api/visualizacao/escalas/e9/mes/${seguinte}`]: { status: 200, corpo: { ...escala([]), mes: seguinte } },
    });
    const router = abrir('/escalas-da-corporacao/e9?unidade=u-baixo');
    await screen.findByRole('region', { name: 'Dia 1' });
    expect(urls(f)).toContain(`/api/visualizacao/escalas/e9/mes/${MES}?unidade=u-baixo`);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(urls(f)).toContain(`/api/visualizacao/escalas/e9/mes/${seguinte}?unidade=u-baixo`));
    expect(router.state.location.search).toMatchObject({ mes: seguinte, unidade: 'u-baixo' });
  });

  it('retificada e remessada: a frase, o mês e o cadastro (Review Focus 5)', async () => {
    const { cleanup } = await import('@testing-library/react');
    for (const [estado, frase] of [['retificada', 'Republicada em 02/12.'], ['remessada', 'Remessada em 02/12.']] as const) {
      cleanup();
      comEstado({ estado, emRetificacao: false, em: '2026-12-02T15:00:00.000Z', por: null });
      abrir('/escalas-da-corporacao/e9');
      expect(await screen.findByText(`${frase} ${MES_EXTENSO}.`), estado).toBeInTheDocument();
      expect(screen.getByText('Todos os dias do mês · com as vagas vazias no documento')).toBeInTheDocument();
    }
  });

  it('o rascunho diz que ainda não foi publicado, e sem data a frase não fica com "em ."', async () => {
    const { cleanup } = await import('@testing-library/react');
    comEstado({ estado: 'rascunho', emRetificacao: false, em: null, por: null });
    abrir('/escalas-da-corporacao/e9');
    expect(await screen.findByText(`Rascunho, ainda não publicado. ${MES_EXTENSO}.`)).toBeInTheDocument();
    for (const [estado, frase] of [['publicada', 'Publicada.'], ['retificada', 'Republicada.'], ['remessada', 'Remessada.']] as const) {
      cleanup();
      comEstado({ estado, emRetificacao: false, em: null, por: null });
      abrir('/escalas-da-corporacao/e9');
      expect(await screen.findByText(`${frase} ${MES_EXTENSO}.`), estado).toBeInTheDocument();
      expect(screen.queryByText(/ em \./)).toBeNull();
    }
  });
});
