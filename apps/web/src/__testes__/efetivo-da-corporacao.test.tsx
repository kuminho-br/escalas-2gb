import type { EfetivoDaCorporacao, GuarnicaoNaCorporacao, LinhaDaFuncaoNaCorporacao, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, ehGravacao, EU_EXEMPLO, escolherNaArvore, simularApi } from './apoio';

// 6.158: o Efetivo do dia da Visualização (/efetivo-da-corporacao). A conta é a de um militar comum lotado na 1ª SB. Dados fictícios (D7): terça, 8 de dezembro de 2026.
const LOTADO = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
const SEM_LOTACAO = { ...EU_EXEMPLO, papeis: [], lotacao: null };
const UNIDADES: UnidadeDaConsulta[] = [
  { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-divop', sigla: 'DivOp', nivel: 4, maeId: 'u-gb' }, { id: 'u-1sb', sigla: '1ª SB', nivel: 5, maeId: 'u-divop' }, { id: 'u-3gb', sigla: '3º GB', nivel: 3, maeId: null },
];
const PRONTO = { nome: 'Pronto', cor: '#2F8F5B' };
const gente = (funcao: string, nomeGuerra: string, matricula: string, posto = 'SD', servico = PRONTO, afastamento?: string): LinhaDaFuncaoNaCorporacao => ({
  funcao, vaga: false, posto, nomeGuerra, matricula, servico, ...(afastamento ? { afastamento } : {}),
});
const vaga = (funcao: string): LinhaDaFuncaoNaCorporacao => ({ funcao, vaga: true });
const guarnicao = (nome: string, extra: Partial<GuarnicaoNaCorporacao>): GuarnicaoNaCorporacao => ({
  guarnicaoId: `g-${nome}`, nome, descricao: null, viatura: null, ativada: true, escala: { escalaId: 'e-cartao', nome: 'Escala ordinária', estado: 'publicada' }, linhas: [], ...extra,
});
const DIA_8: EfetivoDaCorporacao = {
  dia: '2026-12-08', unidadeId: 'u-1sb', unidadeSigla: '1ª SB',
  turnos: [
    {
      letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false,
      guarnicoes: [
        guarnicao('ABT-01', { descricao: 'Auto bomba tanque', viatura: 'ABT 01', linhas: [gente('Chefe', 'BARRETO', '102300-0', '2º Sgt'), gente('Motorista', 'ALMEIDA', '102337-7', 'CB')] }),
        guarnicao('APH-02', { descricao: 'Atendimento pré-hospitalar', viatura: 'UR 02', linhas: [gente('Chefe', 'FARIAS', '102374-4', '3º Sgt'), gente('Motorista', 'MORAES', '102411-1')] }),
        guarnicao('ACO-03', { ativada: false, descricao: 'Auto combate a ocorrências', viatura: 'ACO 03', linhas: [gente('Chefe', 'VIEIRA', '102448-8'), vaga('Socorrista')] }),
      ],
    },
    {
      letra: 'B', inicio: '20:00', fim: '08:00', fimNoDiaSeguinte: true,
      guarnicoes: [
        guarnicao('ABT-01', { viatura: 'ABT 01', linhas: [gente('Chefe', 'PINTO', '102485-5')] }),
        guarnicao('APH-02', { viatura: 'UR 02', escala: { escalaId: 'e-cartao', nome: 'Escala JES', estado: 'previa' }, linhas: [gente('Chefe', 'LIMA', '102522-2', 'CB', { nome: 'JES', cor: '#6E56A8' })] }),
      ],
    },
  ],
  escalas: [
    { escalaId: 'e1', nome: 'Escala ordinária', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false },
    { escalaId: 'e2', nome: 'Escala JES', cor: '#6E56A8', estado: 'previa', emRetificacao: false },
  ],
};
const DIA_9: EfetivoDaCorporacao = {
  dia: '2026-12-09', unidadeId: 'u-1sb', unidadeSigla: '1ª SB',
  turnos: [{ letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false, guarnicoes: [guarnicao('ABT-01', { linhas: [gente('Chefe', 'COSTA', '102559-9')] })] }],
  escalas: [{ escalaId: 'e1', nome: 'Escala ordinária', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false }],
};
const SEM_NADA: EfetivoDaCorporacao = { dia: '2026-12-10', unidadeId: 'u-1sb', unidadeSigla: '1ª SB', turnos: [], escalas: [] };
const rota = (unidade: string, dia: string) => `GET /api/visualizacao/unidades/${unidade}/efetivo/${dia}`;

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: unknown = COMUM) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    [rota('u-1sb', '2026-12-08')]: { status: 200, corpo: DIA_8 },
    [rota('u-1sb', '2026-12-09')]: { status: 200, corpo: DIA_9 },
    [rota('u-1sb', '2026-12-10')]: { status: 200, corpo: SEM_NADA },
    ...extra,
  });
}
const secaoDe = async (nome: string) => within(await screen.findByRole('region', { name: nome }));

afterEach(() => {
  vi.useRealTimers();
});

describe('o dia na tela', () => {
  it('a linha do dia diz o dia por extenso e o intervalo do dia de serviço; o resumo conta guarnições ativadas, militares e vagas', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    expect(await screen.findByText('Terça, 8 de dezembro de 2026')).toBeInTheDocument();
    expect(screen.getByText('das 8h às 8h de qua 9')).toBeInTheDocument();
    // ativadas: A tem 2 e B tem 2; militares de serviço: 7 pessoas; vaga aberta: a do Socorrista do ACO-03
    const resumo = await screen.findByTestId('resumo-do-dia');
    expect(resumo).toHaveTextContent('4 guarnições ativadas');
    expect(resumo).toHaveTextContent('7 militares de serviço');
    expect(resumo).toHaveTextContent('1 vaga aberta');
  });

  it('quem manteve o serviço num afastamento leva o tipo entre parênteses depois do nome; o nome longo corta com reticências e o tipo fica inteiro (6.175.1, Review Focus 5)', async () => {
    const dia: EfetivoDaCorporacao = {
      ...DIA_8,
      turnos: [{
        letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false,
        guarnicoes: [guarnicao('ABT-01', { linhas: [gente('Chefe', 'FULANA DE TAL DOS SANTOS BARRETO', '102300-0', '3º Sgt', PRONTO, 'Curso'), gente('Motorista', 'BELTRANO', '102337-7', 'CB')] })],
      }],
    };
    api({ [rota('u-1sb', '2026-12-08')]: { status: 200, corpo: dia } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    const abt = within((await secaoDe('Turno A')).getByRole('article', { name: 'ABT-01' }));
    const nome = abt.getByText('FULANA DE TAL DOS SANTOS BARRETO');
    // para quem lê e para o leitor de tela, o texto é o nome, um espaço e o tipo entre parênteses
    expect(nome.parentElement).toHaveTextContent(/^FULANA DE TAL DOS SANTOS BARRETO \(Curso\)$/);
    // o nome corta; o tipo, num elemento próprio, não corta nem encolhe
    expect(nome.className).toMatch(/\btruncate\b/);
    const tipo = abt.getByText('(Curso)');
    expect(tipo).not.toBe(nome);
    expect(tipo.className).toMatch(/\bshrink-0\b/);
    expect(tipo.className).not.toMatch(/truncate/);
    // quem não tem afastamento no dia fica só com o nome
    expect(abt.getByText('BELTRANO').parentElement).toHaveTextContent(/^BELTRANO$/);
    expect(abt.getAllByText(/\(/)).toHaveLength(1);
  });

  it('sem vaga, a conta das vagas não aparece', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-09');
    await screen.findByText('Quarta, 9 de dezembro de 2026');
    const resumo = await screen.findByTestId('resumo-do-dia');
    expect(resumo).toHaveTextContent('1 guarnição ativada');
    expect(resumo).not.toHaveTextContent(/vagas? abertas?/);
  });

  it('o turno mostra a letra, o horário e quantas guarnições estão ativadas; o B diz onde termina', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    const a = await secaoDe('Turno A');
    expect(a.getByRole('heading', { name: 'Turno A' })).toBeInTheDocument();
    expect(a.getByText('8h às 20h')).toBeInTheDocument();
    expect(a.getByText('2 de 3 guarnições ativadas')).toBeInTheDocument();
    const b = await secaoDe('Turno B');
    expect(b.getByText('20h às 8h de qua 9')).toBeInTheDocument();
    expect(b.getByText('2 de 2 guarnições ativadas')).toBeInTheDocument();
  });

  it('o cartão mostra a situação, a descrição e a viatura, a função, a patente, o nome e a matrícula; a vaga vem escrita "vaga"', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    const a = await secaoDe('Turno A');
    const abt = within(a.getByRole('article', { name: 'ABT-01' }));
    expect(abt.getByText('Ativada')).toBeInTheDocument();
    expect(abt.getByText('Auto bomba tanque · ABT 01')).toBeInTheDocument();
    expect(abt.getByText('2º Sgt')).toBeInTheDocument();
    expect(abt.getByText('BARRETO')).toBeInTheDocument();
    expect(abt.getByText('102300-0')).toBeInTheDocument();
    expect(abt.getAllByTitle('Pronto')).toHaveLength(2);
    const aco = within(a.getByRole('article', { name: 'ACO-03' }));
    expect(aco.getByText('Não ativada')).toBeInTheDocument();
    expect(aco.getByText('Socorrista')).toBeInTheDocument();
    expect(aco.getByText('vaga')).toBeInTheDocument();
  });

  it('a prévia é dita no cartão, no alto da tela e na lista "Escalas do dia" do pé', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    const b = await secaoDe('Turno B');
    expect(b.getByText('Escala JES, prévia')).toBeInTheDocument();
    expect(screen.getByText('Uma escala em prévia')).toBeInTheDocument();
    const pe = within(screen.getByTestId('escalas-do-dia'));
    expect(pe.getByText('Escalas do dia:')).toBeInTheDocument();
    expect(pe.getByText('Escala ordinária · Publicada')).toBeInTheDocument();
    expect(pe.getByText('Escala JES · Prévia')).toBeInTheDocument();
  });

  it('sem nenhuma escala aberta para a conta, a tela diz isso e explica a regra', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-10');
    expect(await screen.findByText('Nenhuma escala da 1ª SB está aberta para você neste dia.')).toBeInTheDocument();
    expect(screen.getByText('A prévia só aparece para a unidade e as de baixo; a publicada, para toda a corporação.')).toBeInTheDocument();
    expect(screen.queryByTestId('resumo-do-dia')).toBeNull();
  });

  it('é só leitura: abrir não grava nada; o único botão de pedido é o "Gerar PDF" (6.161)', async () => {
    const f = api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByTestId('resumo-do-dia');
    expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeEnabled();
    expect(f.mock.calls.some(ehGravacao)).toBe(false);
  });

  it('o erro da API aparece como aviso', async () => {
    api({ [rota('u-1sb', '2026-12-08')]: { status: 500, corpo: { erro: 'Falha ao montar o dia.' } } });
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao montar o dia.');
  });
});

describe('o dia e a unidade no endereço', () => {
  it('as setas andam um dia de cada vez e o dia vai para o endereço', async () => {
    api();
    const router = abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('Terça, 8 de dezembro de 2026');
    await userEvent.click(screen.getByRole('button', { name: 'Dia seguinte' }));
    expect(await screen.findByText('Quarta, 9 de dezembro de 2026')).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ dia: '2026-12-09' });
    await userEvent.click(screen.getByRole('button', { name: 'Dia anterior' }));
    await userEvent.click(screen.getByRole('button', { name: 'Dia anterior' }));
    expect(await screen.findByText('Segunda, 7 de dezembro de 2026')).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ dia: '2026-12-07' });
  });

  it('sem dia no endereço, abre no dia de serviço em curso: 07h59 de Recife ainda é o dia anterior, e 08h00 já é o de hoje', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:59:00Z'));
    const f = api();
    abrir('/efetivo-da-corporacao');
    expect(await screen.findByText('Terça, 8 de dezembro de 2026')).toBeInTheDocument();
    expect(chamadasA(f, rota('u-1sb', '2026-12-09'))).toBe(0);
  });

  it('às 08h00 de Recife o dia em curso é o de hoje', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T11:00:00Z'));
    api();
    abrir('/efetivo-da-corporacao');
    expect(await screen.findByText('Quarta, 9 de dezembro de 2026')).toBeInTheDocument();
  });

  it('"Hoje" só aparece quando o dia mostrado não é o dia em curso, e leva de volta a ele', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T14:00:00Z'));
    api();
    const router = abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('Terça, 8 de dezembro de 2026');
    await userEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(await screen.findByText('Quarta, 9 de dezembro de 2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hoje' })).toBeNull();
    expect(router.state.location.search.dia).toBeUndefined();
  });

  it('a unidade abre na lotação da pessoa e a árvore troca a unidade, no endereço', async () => {
    const f = api({ [rota('u-3gb', '2026-12-08')]: { status: 200, corpo: { ...DIA_9, dia: '2026-12-08', unidadeId: 'u-3gb', unidadeSigla: '3º GB', turnos: [], escalas: [] } } });
    const router = abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('Terça, 8 de dezembro de 2026');
    expect(chamadasA(f, rota('u-1sb', '2026-12-08'))).toBeGreaterThan(0);
    await escolherNaArvore(screen.getByRole('combobox', { name: 'Unidade' }), '3º GB');
    expect(await screen.findByText('Nenhuma escala da 3º GB está aberta para você neste dia.')).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ unidade: 'u-3gb' });
  });

  it('a conta sem lotação (a de administração) abre na primeira unidade da árvore', async () => {
    const f = api({ [rota('u-gb', '2026-12-08')]: { status: 200, corpo: { ...SEM_NADA, dia: '2026-12-08', unidadeId: 'u-gb', unidadeSigla: '2º GB' } } }, SEM_LOTACAO);
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    expect(await screen.findByText('Nenhuma escala da 2º GB está aberta para você neste dia.')).toBeInTheDocument();
    await waitFor(() => expect(chamadasA(f, rota('u-gb', '2026-12-08'))).toBe(1));
  });
});

describe('o módulo Visualização', () => {
  it('o trilho tem "Efetivo do dia", depois de "Escalas", e o título da aba é o da tela', async () => {
    api();
    abrir('/efetivo-da-corporacao?dia=2026-12-08');
    await screen.findByText('Terça, 8 de dezembro de 2026');
    const trilho = screen.getByRole('navigation', { name: 'Navegação principal' });
    const nomes = within(trilho).getAllByRole('link').map((l) => l.textContent);
    expect(nomes.indexOf('Efetivo do dia')).toBeGreaterThan(nomes.indexOf('Escalas'));
    expect(document.title).toBe('Efetivo do dia · Sistema de Gestão - 2º GB');
  });
});
