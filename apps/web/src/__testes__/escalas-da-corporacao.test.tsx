import type { CardDaGuarnicao, DiaDaEscala, EscalaDoMes, EscalaVisivel, FaixaDoDia, OcupanteDaVaga, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesPorExtenso, somarMeses } from 'contratos';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, escolherNaArvore, simularApi } from './apoio';

// Entrega 7.5, Task 2: as Escalas da corporação (lista e escala aberta só para leitura). O militar comum lotado na 1ª SB. Dados fictícios (D7).
const MES = mesAtual();
const LOTADO = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
const UNIDADES: UnidadeDaConsulta[] = [
  { id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-divop', sigla: 'DivOp', nivel: 4, maeId: 'u-gb' }, { id: 'u-1sb', sigla: '1ª SB', nivel: 5, maeId: 'u-divop' }, { id: 'u-3gb', sigla: '3º GB', nivel: 3, maeId: null },
];
const visivel = (escalaId: string, nome: string, unidadeId: string, unidadeSigla: string, extra: Partial<EscalaVisivel> = {}): EscalaVisivel => ({
  escalaId, nome, unidadeId, unidadeSigla, mes: MES, estado: 'publicada', emRetificacao: false, em: '2026-11-20T15:00:00.000Z', dosOficiais: false, prazoDaRemessa: `${somarMeses(MES, 1)}-05`, ...extra,
});
const ESCALAS: EscalaVisivel[] = [
  visivel('e1', 'Ordinário', 'u-1sb', '1ª SB', { estado: 'previa' }),
  visivel('e2', 'Oficiais', 'u-1sb', '1ª SB', { dosOficiais: true }),
  visivel('e3', 'Ordinário da DivOp', 'u-divop', 'DivOp', { emRetificacao: true }),
  visivel('e4', 'Ordinário do 3º GB', 'u-3gb', '3º GB', { estado: 'retificada' }),
];
const ocupante = (nome: string): OcupanteDaVaga => ({
  alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: false, cnh: [], matricula: '', servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A',
});
const card: CardDaGuarnicao = {
  guarnicaoId: 'g1', nome: 'ABT', viatura: null, prioridade: 1, completa: true, faltam: [],
  funcoes: [{ funcaoId: 'f1', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [ocupante('MOTOR')] }],
};
const faixa: FaixaDoDia = { inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't1', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }], guarnicoes: [card], semPosto: [], removidos: [] };
const dia: DiaDaEscala = { data: `${MES}-01`, diaDaSemana: 1, feriado: null, faixas: [faixa], obrigatoriasVazias: 0, metasAbaixo: [] };
const ESCALA: EscalaDoMes = {
  escalaId: 'e3', unidadeId: 'u-1sb', nome: 'Ordinário da DivOp', mes: MES, dias: [dia], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
  estado: { estado: 'publicada', emRetificacao: false, em: '2026-11-20T15:00:00.000Z', por: null }, podePublicar: false, podeAlterarPassado: false,
};

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: unknown = COMUM) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
    [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: ESCALAS },
    [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 200, corpo: ESCALA },
    ...extra,
  });
}
const lista = async (nome: string) => within(await screen.findByRole('region', { name: nome }));

describe('achado da revisão: unidades com a mesma sigla', () => {
  it('duas unidades com a mesma sigla (a 1ª SB do 2º GB e a do 3º GB) não se juntam num bloco só: cada uma é um bloco, com a unidade de cima no título', async () => {
    const duas: EscalaVisivel[] = [visivel('e1', 'Ordinário', 'u-1sb', '1ª SB'), visivel('e5', 'Ordinário', 'u-1sb-3gb', '1ª SB')];
    api({
      'GET /api/consulta/unidades': { status: 200, corpo: [...UNIDADES, { id: 'u-1sb-3gb', sigla: '1ª SB', nivel: 4, maeId: 'u-3gb' }] },
      [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: duas },
    });
    abrir('/escalas-da-corporacao');
    await lista('1ª SB');
    await userEvent.click(screen.getByLabelText('Escalas da unidade'));
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar' }));
    expect(await screen.findByRole('region', { name: '1ª SB, em DivOp' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '1ª SB, em 3º GB' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: '1ª SB, em 3º GB' })).getAllByRole('link')).toHaveLength(1);
  });

  it('com o filtro da lotação escondendo tudo, a tela diz para limpar o filtro', async () => {
    api({ [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: [visivel('e4', 'Ordinário do 3º GB', 'u-3gb', '3º GB')] } });
    abrir('/escalas-da-corporacao');
    expect(await screen.findByText(/^Nenhuma escala desta unidade está aberta para você neste mês\. Limpe o filtro para ver as outras\.$/)).toBeInTheDocument();
  });
});

describe('as Escalas da corporação (7.5)', () => {
  it('a lista começa filtrada na unidade de lotação da pessoa e nas de baixo, por unidade, cada escala com o estado', async () => {
    api();
    abrir('/escalas-da-corporacao');
    expect(await screen.findByRole('heading', { name: 'Escalas' })).toBeInTheDocument();
    const sb = await lista('1ª SB');
    expect(sb.getByRole('link', { name: /Ordinário/ })).toHaveTextContent('Prévia');
    expect(sb.getByRole('link', { name: /Oficiais/ })).toHaveTextContent('Publicada');
    expect(sb.getByRole('link', { name: /Oficiais/ })).toHaveTextContent('Oficiais');
    // a DivOp (acima) e o 3º GB (outro) só aparecem sem o filtro
    expect(screen.queryByRole('region', { name: 'DivOp' })).toBeNull();
    expect(screen.queryByRole('region', { name: '3º GB' })).toBeNull();
  });

  it('a árvore troca a unidade (a escolhida e as de baixo), e "Limpar" mostra todas, com a etiqueta de retificação', async () => {
    api();
    abrir('/escalas-da-corporacao');
    await lista('1ª SB');
    await escolherNaArvore(screen.getByLabelText('Escalas da unidade'), 'DivOp, em 2º GB');
    expect(await lista('DivOp')).toBeTruthy();
    expect(screen.getByRole('region', { name: '1ª SB' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '3º GB' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'DivOp' })).getByRole('link')).toHaveTextContent('Escala em retificação');
    await userEvent.click(screen.getByLabelText('Escalas da unidade'));
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar' }));
    const tres = await lista('3º GB');
    expect(tres.getByRole('link')).toHaveTextContent('Retificada');
  });

  it('o vazio do mês tem o texto fixo; com o filtro escondendo tudo, diz para limpar o filtro', async () => {
    api({ [`GET /api/visualizacao/escalas/${MES}`]: { status: 200, corpo: [] } });
    abrir('/escalas-da-corporacao');
    expect(await screen.findByText(/^Nenhuma escala de .+ está aberta para você\.$/)).toBeInTheDocument();
  });

  it('abrir uma escala mostra a Escala do mês só para leitura, com a linha do estado e sem nenhum botão de montagem ou de passagem', async () => {
    api();
    const router = abrir('/escalas-da-corporacao');
    await escolherNaArvore(await screen.findByLabelText('Escalas da unidade'), 'DivOp, em 2º GB');
    await userEvent.click((await lista('DivOp')).getByRole('link', { name: /Ordinário da DivOp/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/escalas-da-corporacao/e3'));
    expect(await screen.findByRole('heading', { name: 'Ordinário da DivOp' })).toBeInTheDocument();
    expect(await screen.findByText(/^Publicada em 20\/11\./)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Dia 1' })).toBeInTheDocument();
    for (const b of [/Escalar/, /Remover/, /Trocar/, /Lançar prévia/, /Publicar/, /Republicar/, /Gerar pré-escala/, /Ações de/, /Desfazer/, /Escolher/]) expect(screen.queryByRole('button', { name: b }), String(b)).toBeNull();
    expect(screen.getByRole('link', { name: 'Voltar às escalas' })).toBeInTheDocument();
  });

  // 6.160.1: no painel compacto, a função sem ninguém é a linha "Sem escalado"; a vaga a mais de uma função com gente (a opcional) não ganha linha
  it('(pool 27 c) a escala aberta só para leitura com vaga vazia: a vaga aparece como texto ("Sem escalado"), nunca como botão de escolher', async () => {
    const comVagas: CardDaGuarnicao = {
      ...card,
      funcoes: [{ funcaoId: 'f1', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }, { funcaoId: 'f2', funcao: 'Combatente', minimo: 1, maximo: 2, cnhExigida: null, ocupantes: [ocupante('COMBATE')] }],
    };
    const escala: EscalaDoMes = { ...ESCALA, dias: [{ ...dia, faixas: [{ ...faixa, guarnicoes: [comVagas] }] }] };
    api({ [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 200, corpo: escala } });
    abrir('/escalas-da-corporacao/e3');
    const diaUm = within(await screen.findByRole('region', { name: 'Dia 1' }));
    expect(await diaUm.findByText('Sem escalado')).toBeInTheDocument(); // a obrigatória do Motorista
    expect(diaUm.getByText('SD COMBATE')).toBeInTheDocument(); // o Combatente que está lá; a segunda vaga dele não ganha linha
    expect(diaUm.getAllByText('Sem escalado')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Escolher militar/ })).toBeNull();
    expect(diaUm.queryAllByRole('button')).toEqual([]);
  });

  // 6.175.1 (item 178): o serviço mantido num afastamento mostra o tipo para todos os níveis de acesso, ao lado do nome, entre parênteses
  it('quem manteve o serviço num afastamento aparece com o tipo entre parênteses depois do nome; os outros, só com o nome', async () => {
    const comTipo: CardDaGuarnicao = {
      ...card,
      funcoes: [{ funcaoId: 'f1', funcao: 'Combatente', minimo: 1, maximo: 2, cnhExigida: null, ocupantes: [{ ...ocupante('FULANA'), posto: '3º Sgt', afastamento: 'Curso' }, ocupante('COMBATE')] }],
    };
    const escala: EscalaDoMes = { ...ESCALA, dias: [{ ...dia, faixas: [{ ...faixa, guarnicoes: [comTipo] }] }] };
    api({ [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 200, corpo: escala } });
    abrir('/escalas-da-corporacao/e3');
    const diaUm = within(await screen.findByRole('region', { name: 'Dia 1' }));
    expect(await diaUm.findByText('3º Sgt FULANA (Curso)')).toBeInTheDocument();
    expect(diaUm.getByText('SD COMBATE')).toBeInTheDocument();
    expect(diaUm.getAllByText(/\(/)).toHaveLength(1);
  });

  it('(pool 27 d) enquanto as unidades carregam, a lista mostra a espera e não só a lotação da pessoa', async () => {
    let liberar!: () => void;
    const espera = new Promise<void>((r) => { liberar = r; });
    api({ 'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES, espera } });
    abrir('/escalas-da-corporacao');
    // as escalas já chegaram (a 1ª SB e as outras), mas o filtro da lotação ainda não sabe quais unidades ficam abaixo dela: nenhuma lista, só a espera
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
    liberar();
    expect(await lista('1ª SB')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a linha do estado de cada estado, com o texto fixo', async () => {
    for (const [estado, texto] of [['previa', 'Prévia lançada em 20/11. Pode mudar até o dia do serviço.'], ['retificada', 'Republicada em 20/11.'], ['remessada', 'Remessada em 20/11.']] as const) {
      const { cleanup } = await import('@testing-library/react');
      cleanup();
      api({ [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 200, corpo: { ...ESCALA, estado: { ...ESCALA.estado, estado } } } });
      abrir('/escalas-da-corporacao/e3');
      expect(await screen.findByText((t) => t.startsWith(texto)), estado).toBeInTheDocument();
    }
  });

  it('Review Focus 4: a escala que deixou de estar aberta (404) diz "Esta escala não está aberta para você." e tem o caminho de volta', async () => {
    api({ [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 404, corpo: { erro: 'Esta escala não está aberta para você.' } } });
    abrir('/escalas-da-corporacao/e3');
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta escala não está aberta para você.');
    expect(screen.getByRole('link', { name: 'Voltar às escalas' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Dia/ })).toBeNull();
  });
});

describe('a escala aberta obedece ao cadastro (6.160)', () => {
  const MES_EXTENSO = mesPorExtenso(MES).replace(/^./, (x) => x.toUpperCase());
  const vazia: CardDaGuarnicao = { ...card, funcoes: [{ ...card.funcoes[0]!, ocupantes: [] }] };
  const dia8: DiaDaEscala = { ...dia, data: `${MES}-08`, faixas: [{ ...faixa, guarnicoes: [vazia] }] };
  const doc = (dias: 'todos' | 'com_escalados', militares: 'todos' | 'escalados' = 'todos') => ({ titulo: 'ESCALA DEFENSORIA PÚBLICA', militares, dias });
  const abrirCom = (escala: EscalaDoMes) => {
    api({ [`GET /api/visualizacao/escalas/e3/mes/${MES}`]: { status: 200, corpo: escala } });
    abrir('/escalas-da-corporacao/e3');
  };

  it('o título é o do cadastro, como está escrito; a linha do estado traz o mês e o cadastro do documento', async () => {
    abrirCom({ ...ESCALA, dias: [dia, dia8], documento: doc('com_escalados') });
    expect(await screen.findByRole('heading', { name: 'ESCALA DEFENSORIA PÚBLICA' })).toBeInTheDocument();
    expect(screen.getByText(`Publicada em 20/11. ${MES_EXTENSO}.`)).toBeInTheDocument();
    expect(screen.getByText('Só os dias com escalados · com as vagas vazias no documento')).toBeInTheDocument();
  });

  it('"Todos os dias do mês" e "só os escalados no documento" quando o cadastro pede', async () => {
    abrirCom({ ...ESCALA, dias: [dia, dia8], documento: doc('todos', 'escalados') });
    expect(await screen.findByText('Todos os dias do mês · só os escalados no documento')).toBeInTheDocument();
  });

  it('"Só os dias com escalados": o dia 8, sem ninguém, não aparece; com "todos", aparece', async () => {
    abrirCom({ ...ESCALA, dias: [dia, dia8], documento: doc('com_escalados') });
    expect(await screen.findByRole('region', { name: 'Dia 1' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Dia 8' })).toBeNull();
    const { cleanup } = await import('@testing-library/react');
    cleanup();
    abrirCom({ ...ESCALA, dias: [dia, dia8], documento: doc('todos') });
    expect(await screen.findByRole('region', { name: 'Dia 8' })).toBeInTheDocument();
  });

  it('"Só os dias com escalados" num mês sem nenhum escalado: a tela diz isso e não fica em branco (Review Focus 1)', async () => {
    abrirCom({ ...ESCALA, dias: [dia8], documento: doc('com_escalados') });
    expect(await screen.findByText('Nenhum dia com escalado neste mês.')).toBeInTheDocument();
  });

  it('o título vazio usa o nome da escala (Review Focus 4)', async () => {
    abrirCom({ ...ESCALA, documento: { ...doc('todos'), titulo: '  ' } });
    expect(await screen.findByRole('heading', { name: 'Ordinário da DivOp' })).toBeInTheDocument();
  });
});
