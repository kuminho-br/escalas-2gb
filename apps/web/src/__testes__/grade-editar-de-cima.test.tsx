import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, LinhaEscala, MapaDoLote, PainelDoDia, Permuta, Servico } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.111 (item 119): de cima também edita. A unidade da Grade é a do exemplo (u-1sb); a linha do ERICK é de uma unidade de baixo (u-3sb, "3ª SB"). Dados fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO3 = { id: 's-pronto3', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const BLOCO: BlocoDaGrade = { alocacaoId: 'a-erick', servico: PRONTO3, letra: 'A', inicio: '08:00', fim: '20:00' };
const linha = (nome: string, unidadeId: string, unidadeSigla: string, dias: LinhaDaGrade['dias'] = {}): LinhaDaGrade => ({
  militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId, unidadeSigla, pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const GRADE: GradeDoMes = {
  mes: MES,
  dias: DIAS,
  grupos: [
    { chave: 'unidade:u-1sb', nome: '1ª SB', linhas: [linha('CABO', 'u-1sb', '1ª SB')] },
    { chave: 'unidade:u-3sb', nome: '3ª SB', linhas: [linha('ERICK', 'u-3sb', '3ª SB', { [dia(3)]: [BLOCO] })] },
  ],
};
const turno = (id: string) => ({ id, letra: 'A' as const, inicio: '08:00', fim: '20:00', duracaoMinutos: 720, turnosPadrao: [] });
const servico = (id: string, nome: string, t: string): Servico => ({ id, nome, cor: '#2F8F5B', tipo: 'ordinario', operacao: null, rotuloImpressao: null, tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, fixo: true, turnos: [turno(t)] });
const escala = (id: string, nome: string, servicos: string[]): LinhaEscala => ({ id, nome, ativa: true, servicos, montaBlocosVoluntariado: false, distribuicao: 'pre_escala' });
const E1 = escala('e-1', 'Ordinário', ['JES']);
const E3 = escala('e-3', 'Ordinário 3ª', ['Pronto']);
const mapa = (militarId: string): MapaDoLote => ({ turnoId: 't', servico: 'x', cota: null, vagas: [], celulas: DIAS.map((d) => ({ militarId, data: d.data, motivo: null })) });
const painel = (militarId: string, nome: string, escalaId: string, servicoId: string, turnoId: string): PainelDoDia => ({
  semLancar: null,
  militar: { militarId, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: [], voluntarioPjes: false },
  data: dia(10), afastamento: null, disponibilidade: [], servicos: [], choques: [],
  opcoes: [{ escalaId, escala: 'Ordinário', inicio: '08:00', fim: '20:00', guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null, servicos: [{ servicoId, turnoId, nome: 'Pronto', semVoluntariado: false }], semVoluntariado: false, ordinario: true }],
});

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [E1] },
    'GET /api/unidades/u-3sb/escalas': { status: 200, corpo: [E3] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [servico('s-jes', 'JES', 't-jes')] },
    'GET /api/unidades/u-3sb/servicos': { status: 200, corpo: [servico('s-pronto3', 'Pronto', 't-pronto3')] },
    [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${dia(10)}`]: { status: 200, corpo: painel('m-CABO', 'CABO', 'e-1', 's-jes', 't-jes') },
    [`GET /api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}`]: { status: 200, corpo: painel('m-ERICK', 'ERICK', 'e-3', 's-pronto3', 't-pronto3') },
    [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: mapa('m-CABO') },
    [`GET /api/escalas/e-3/mes/${MES}/lote`]: { status: 200, corpo: mapa('m-ERICK') },
    [`POST /api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}/alocacoes`]: { status: 201, corpo: { alocacoes: ['n-1'], linhas: { grupos: [] } } },
    'GET /api/unidades/u-1sb/permutas': { status: 200, corpo: [] },
    'GET /api/unidades/u-3sb/permutas': { status: 200, corpo: [] },
    ...extra,
  });
}
type Falso = ReturnType<typeof simularApi>;
const enderecos = (f: Falso, trecho: string) => f.mock.calls.map(([e]) => String(e instanceof Request ? e.url : e)).filter((u) => u.includes(trecho));
const celula = (nome: string, n: number) => screen.findByRole('button', { name: new RegExp(`^SD ${nome}, dia ${n}:`) });
const ligar = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
  return screen.findByRole('region', { name: 'Lote' });
};
const estado = async (nome: string, n: number, tipo: string) => {
  const c = await celula(nome, n);
  await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', tipo));
  return c;
};

afterEach(() => localStorage.clear());

describe('de cima também edita (6.111)', () => {
  it('o painel da linha de baixo é o da unidade dela, dizendo a Grade de cima, e escala na escala de lá', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await celula('ERICK', 10));
    const p = await screen.findByRole('complementary', { name: 'Dia de SD ERICK' });
    expect(enderecos(f, '/militares/m-ERICK/').at(-1)).toContain(`/api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}?daGrade=u-1sb`);
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    await userEvent.selectOptions(await within(p).findByLabelText('Turno de Pronto'), 't-pronto3');
    await userEvent.click(within(p).getByRole('button', { name: /^Escalar / }));
    // 6.261: o pedido vai para a unidade da linha (a da 3ª SB), com a escala de lá; o item sem `unidadeId` lança na unidade da linha
    const rota = `/api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}/alocacoes`;
    await waitFor(() => expect(enderecos(f, rota)).toHaveLength(1));
    expect(corpoEnviado(f, `POST ${rota}`)).toEqual({ itens: [{ escalaId: 'e-3', turnoId: 't-pronto3', guarnicaoId: null, funcaoId: null }] });
  });

  // 6.121: a linha de baixo também oferece as escalas da Grade, com a sigla; cada opção lança na unidade dela, mesmo quando a escala é a mesma
  it('as opções da unidade da Grade ficam em grupo próprio e lançam na unidade dela (`unidadeId` no item)', async () => {
    const daLinha = painel('m-ERICK', 'ERICK', 'e-3', 's-pronto3', 't-pronto3');
    const daGrade = { ...daLinha.opcoes[0]!, unidadeId: 'u-1sb', escala: 'Ordinário (1ª SB)', servicos: [{ servicoId: 's-jes', turnoId: 't-jes', nome: 'JES', semVoluntariado: false }] };
    const f = api({ [`GET /api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}`]: { status: 200, corpo: { ...daLinha, opcoes: [daLinha.opcoes[0]!, daGrade] } } });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await celula('ERICK', 10));
    const p = await screen.findByRole('complementary', { name: 'Dia de SD ERICK' });
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    // cada serviço é um grupo: o Pronto da linha e o JES da unidade da Grade, que lança na unidade dela
    const jes = await within(p).findByRole('region', { name: 'JES' });
    expect(within(p).getByRole('region', { name: 'Pronto' })).toBeInTheDocument();
    await userEvent.selectOptions(within(jes).getByLabelText('Turno de JES'), 't-jes');
    await userEvent.click(within(p).getByRole('button', { name: /^Escalar / }));
    const rota = `/api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(10)}/alocacoes`;
    await waitFor(() => expect(enderecos(f, rota)).toHaveLength(1));
    expect(corpoEnviado(f, `POST ${rota}`)).toEqual({ itens: [{ escalaId: 'e-3', turnoId: 't-jes', guarnicaoId: null, funcaoId: null, unidadeId: 'u-1sb' }] });
  });

  // o lote lança na unidade da linha: as vagas dele são as dela, sem as da Grade
  it('no lote, escolhendo a vaga a cada clique, as vagas da linha de baixo são pedidas sem a Grade de cima', async () => {
    const f = api({ [`GET /api/unidades/u-3sb/grade/${MES}/militares/m-ERICK/dias/${dia(5)}`]: { status: 200, corpo: painel('m-ERICK', 'ERICK', 'e-3', 's-pronto3', 't-pronto3') } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const caixa = within(faixa).getByRole('combobox', { name: 'Serviço' });
    await waitFor(() => expect(within(caixa).getAllByRole('option')).toHaveLength(2));
    await userEvent.selectOptions(caixa, 'Serviço: Pronto (3ª SB)');
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), 'cada');
    await userEvent.click(await estado('ERICK', 5, 'livre'));
    await waitFor(() => expect(enderecos(f, `/militares/m-ERICK/dias/${dia(5)}`)).toHaveLength(1));
    expect(enderecos(f, `/militares/m-ERICK/dias/${dia(5)}`)[0]).not.toContain('daGrade');
  });

  it('o painel da linha da própria unidade segue como antes', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await celula('CABO', 10));
    await screen.findByRole('complementary', { name: 'Dia de SD CABO' });
    const [url] = enderecos(f, '/militares/m-CABO/');
    expect(url).toContain(`/api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${dia(10)}`);
    expect(url).not.toContain('daGrade');
  });

  it('o lote traz as escalas das unidades de baixo, com a sigla; a linha de baixo é escalada na unidade dela e a de outra unidade fica travada', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const caixa = within(faixa).getByRole('combobox', { name: 'Serviço' });
    await waitFor(() => expect(within(caixa).getAllByRole('option').map((o) => o.textContent)).toEqual(['Serviço: JES', 'Serviço: Pronto (3ª SB)']));
    // a escala da unidade da Grade não é da 3ª SB
    await estado('CABO', 5, 'livre');
    expect(await estado('ERICK', 5, 'travada')).toHaveAttribute('title', 'Esta escala não é da unidade deste militar.');
    await userEvent.selectOptions(caixa, 'Serviço: Pronto (3ª SB)');
    const c = await estado('ERICK', 5, 'livre');
    expect(await estado('CABO', 5, 'travada')).toHaveAttribute('title', 'Esta escala não é da unidade deste militar.');
    expect(enderecos(f, '/api/escalas/e-3/mes/').at(-1)).toContain('unidade=u-3sb');
    await userEvent.click(c);
    await waitFor(() => expect(enderecos(f, '/api/escalas/e-3/alocacoes')).toHaveLength(1));
    expect(enderecos(f, '/api/escalas/e-3/alocacoes')[0]).toContain('?unidade=u-3sb');
  });

  it('a escala que desce para a unidade de baixo vale nas duas, cada linha com o mapa e a gravação da sua unidade', async () => {
    const f = api({
      'GET /api/unidades/u-3sb/escalas': { status: 200, corpo: [E1] },
      'GET /api/unidades/u-3sb/servicos': { status: 200, corpo: [servico('s-jes', 'JES', 't-jes')] },
      'POST /api/escalas/e-1/alocacoes': { status: 201, corpo: { alocacaoId: 'n-2' } },
      [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: { ...mapa('m-CABO'), celulas: [...mapa('m-CABO').celulas, ...mapa('m-ERICK').celulas] } },
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await waitFor(() => expect(within(within(faixa).getByRole('combobox', { name: 'Serviço' })).getAllByRole('option')).toHaveLength(1));
    await estado('CABO', 5, 'livre');
    await userEvent.click(await estado('ERICK', 5, 'livre'));
    await waitFor(() => expect(enderecos(f, '/api/escalas/e-1/alocacoes')).toHaveLength(1));
    expect(enderecos(f, '/api/escalas/e-1/alocacoes')[0]).toContain('?unidade=u-3sb');
    expect(new Set(enderecos(f, '/api/escalas/e-1/mes/').map((u) => new URL(u, 'http://x').searchParams.get('unidade')))).toEqual(new Set(['u-1sb', 'u-3sb']));
  });

  // revisão final: com 10 seções, cada carga da Grade fazia uma busca por seção, e o contador somava as delas (a permuta entre duas contava duas vezes)
  it('as permutas das unidades de baixo só são buscadas no modo Permutas, e o contador do botão continua o da unidade da Grade', async () => {
    const pendente = (id: string) => ({ id, numero: '4/2026', mes: MES, situacao: 'aguardando_aprovacao', motivo: 'x', pedidaEm: `${dia(1)}T10:00:00Z`, itens: [{ alocacaoId: 'a-erick' }] }) as unknown as Permuta;
    const f = api({ 'GET /api/unidades/u-1sb/permutas': { status: 200, corpo: [pendente('p-1')] }, 'GET /api/unidades/u-3sb/permutas': { status: 200, corpo: [pendente('p-1'), pendente('p-2')] } });
    abrir(`/grade?mes=${MES}`);
    await celula('ERICK', 3);
    const botao = await screen.findByRole('button', { name: /^Permutas/ });
    await waitFor(() => expect(botao).toHaveTextContent('1'));
    expect(enderecos(f, '/api/unidades/u-3sb/permutas')).toEqual([]);
    await userEvent.click(botao);
    await waitFor(() => expect(enderecos(f, '/api/unidades/u-3sb/permutas')).toHaveLength(1));
    await waitFor(async () => expect(await celula('ERICK', 3)).toHaveAccessibleName(/abrir a permuta/));
    expect(botao).toHaveTextContent('1');
  });

  it('o modo Permutas mostra também as permutas das unidades de baixo', async () => {
    const permuta = {
      id: 'p-3', numero: '3/2026', mes: MES, situacao: 'autorizada', motivo: 'x', pedidaEm: `${dia(1)}T10:00:00Z`,
      itens: [{ alocacaoId: 'a-erick' }],
    } as unknown as Permuta;
    api({ 'GET /api/unidades/u-3sb/permutas': { status: 200, corpo: [permuta] } });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
    await waitFor(async () => expect(await celula('ERICK', 3)).toHaveAccessibleName(/abrir a permuta/));
  });
});

// 6.206: a escala que desce vale nas duas unidades, cada uma com as guarnições dela: o mesmo rótulo aparece duas vezes na lista "Vaga"
describe('a Vaga do lote com duas unidades (6.206)', () => {
  const vaga = (guarnicaoId: string, funcaoId: string, rotulo: string) => ({ guarnicaoId, funcaoId, rotulo });
  const VAGAS_1SB = [vaga('g-1', 'f-mot', 'Motorista, ABT'), vaga('g-1', 'f-chefe', 'Chefe, ABT')];
  const VAGAS_3SB = [vaga('g-3', 'f-mot', 'Motorista, ABT')];

  it('o rótulo que se repete diz a unidade, e segue dizendo com a vaga escolhida (o mapa da outra unidade a recusa)', async () => {
    const f = api({
      'GET /api/unidades/u-3sb/escalas': { status: 200, corpo: [E1] },
      'GET /api/unidades/u-3sb/servicos': { status: 200, corpo: [servico('s-jes', 'JES', 't-jes')] },
    });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      if (url.pathname !== `/api/escalas/e-1/mes/${MES}/lote`) return original(entrada, init);
      const daTerceira = url.searchParams.get('unidade') === 'u-3sb';
      const pedida = url.searchParams.get('guarnicaoId');
      // a vaga de uma unidade não existe no mapa da outra
      if (pedida && pedida !== (daTerceira ? 'g-3' : 'g-1')) return new Response(JSON.stringify({ erro: 'Esta vaga não faz parte deste turno neste mês.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      const corpo = { ...mapa(daTerceira ? 'm-ERICK' : 'm-CABO'), vagas: daTerceira ? VAGAS_3SB : VAGAS_1SB };
      return new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const caixa = within(faixa).getByRole('combobox', { name: 'Vaga' });
    const opcoes = () => within(caixa).getAllByRole('option').map((o) => o.textContent);
    const ESPERADAS = ['Vaga: sem função', 'Vaga: escolher a cada clique', 'Vaga: Motorista, ABT (1ª SB)', 'Vaga: Chefe, ABT', 'Vaga: Motorista, ABT (3ª SB)'];
    await waitFor(() => expect(opcoes()).toEqual(ESPERADAS));
    await userEvent.selectOptions(caixa, 'Vaga: Motorista, ABT (3ª SB)');
    await estado('ERICK', 5, 'livre');
    expect(await estado('CABO', 5, 'travada')).toHaveAttribute('title', 'Esta vaga não faz parte deste turno neste mês.');
    expect(opcoes()).toEqual(ESPERADAS);
    expect(caixa).toHaveDisplayValue('Vaga: Motorista, ABT (3ª SB)');
  });
});
