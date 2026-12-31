import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, Permuta } from 'contratos';
import { afterAll, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { guardarUnidade, esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.325.1: só quem decide vê os botões da permuta. A lista da unidade traz, em cada permuta, a unidade dela e se quem vê decide (`podeDecidir`); a permuta de outra unidade (a entre seções é da unidade de cima)
// aparece sem os botões e diz de quem é. Dados fictícios (D7), dezembro de 2026.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{
    chave: 'eq', nome: 'Alfa',
    linhas: [
      linha('CORREIA', 'SD', { [`${MES}-07`]: [bloco('a-c7', { letra: 'B', inicio: '20:00', fim: '08:00' })] }),
      linha('BRAGA', 'SD', { [`${MES}-05`]: [bloco('a-b5')] }),
      linha('TAVARES', 'CB', { [`${MES}-09`]: [bloco('a-t9')] }),
      linha('LIMA', 'CB', { [`${MES}-11`]: [bloco('a-l11', { letra: 'B', inicio: '20:00', fim: '08:00' })] }),
    ],
  }],
};
const item = (alocacaoId: string, deixa: string, assume: string, data: string, letra = 'A'): Permuta['itens'][0] => ({
  alocacaoId, data, letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00', servico: 'Pronto', cor: '#2F8F5B', deixa: { militarId: `m-${deixa}`, nome: `SD ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `SD ${assume}` }, vaga: 'Auxiliar da ABT',
});
const DA_1SB = { id: 'u-1sb', sigla: '1ª SB' };
const DO_GB = { id: 'u-gb', sigla: '2º GB' };
const base = { motivo: 'Curso de capacitação.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-27T13:12:00Z', motivoDaRecusa: null, numeroSei: null, avisos: [] };
/** A permuta entre seções, aguardando a aprovação: é do 2º GB. */
const ENTRE_PENDENTE: Permuta = { ...base, id: 'p-13', numero: '13/2026', situacao: 'aguardando_aprovacao', decididaPor: null, decididaEm: null, unidade: DO_GB, itens: [item('a-t9', 'TAVARES', 'LIMA', `${MES}-09`), item('a-l11', 'LIMA', 'TAVARES', `${MES}-11`, 'B')] };
/** A permuta entre seções, já autorizada. */
const ENTRE_AUTORIZADA: Permuta = { ...base, id: 'p-12', numero: '12/2026', situacao: 'autorizada', decididaPor: '2º TEN MARQUES', decididaEm: '2026-11-27T18:40:00Z', unidade: DO_GB, itens: [item('a-b5', 'BRAGA', 'CORREIA', `${MES}-05`), item('a-c7', 'CORREIA', 'BRAGA', `${MES}-07`, 'B')] };
/** A permuta da própria 1ª SB, aguardando a aprovação. */
const DA_SECAO: Permuta = { ...ENTRE_PENDENTE, unidade: DA_1SB };

/** A conta tem o nível de gestor nas unidades dadas (a 1ª SB trabalha na 1ª SB; o 2º GB, no 2º GB). */
const comGestor = (...unidades: (typeof DA_1SB)[]): EuDaApi => ({
  ...EU_EXEMPLO,
  papeis: unidades.map((u) => ({ papel: 'gestor' as const, unidadeId: u.id, unidadeSigla: u.sigla })),
  unidades: [...(unidades.some((u) => u.id === 'u-gb') ? [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento' as const, maeId: null }] : []), ...EU_EXEMPLO.unidades],
});
const GESTOR_DA_SECAO = comGestor(DA_1SB);
const GESTOR_DAS_DUAS = comGestor(DA_1SB, DO_GB);
/** O escalante do 2º GB (sem a gestão dele): trabalha na Grade do 2º GB, com as seções de baixo. */
const ESCALANTE_DE_CIMA: EuDaApi = { ...comGestor(DO_GB), papeis: [{ papel: 'escalante', unidadeId: 'u-gb', unidadeSigla: '2º GB' }] };

function entrar(eu: EuDaApi, permutas: Permuta[], unidade = 'u-1sb') {
  // a Grade é a da 1ª SB (quem é gestor das duas trabalha nela, e não no 2º GB), ou a do 2º GB
  guardarUnidade(unidade);
  simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/${unidade}/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/${unidade}/permutas`]: { status: 200, corpo: permutas },
  });
  abrir(`/grade?mes=${MES}`);
}
const botaoPermutas = () => screen.findByRole('button', { name: /^Permutas/ });
const celula = (nome: string, dia: number) => screen.getByRole('button', { name: new RegExp(`${nome}, dia ${dia}:`) });
const abrirPainel = async (numero: string, nome: string, dia: number) => {
  await userEvent.click(await botaoPermutas());
  await userEvent.click(await waitFor(() => celula(nome, dia)));
  return within(await screen.findByRole('complementary', { name: `Permuta ${numero}` }));
};
afterAll(() => esquecerUnidadeDaAba());
const SEM_BOTOES = ['Autorizar', 'Recusar', 'Desfazer', 'Documento para o SEI'];

describe('só quem decide vê os botões da permuta (6.325.1)', () => {
  it('o gestor só da seção, na Grade da seção: a entre seções pendente não tem botões, número SEI nem conta, e diz de quem é', async () => {
    entrar(GESTOR_DA_SECAO, [{ ...ENTRE_PENDENTE, podeDecidir: false, podeEscalar: false }]);
    const botao = await botaoPermutas();
    // a conta "aguardando aprovação" é de quem decide: ele não decide essa
    await waitFor(() => expect(botao).toHaveAttribute('aria-pressed', 'false'));
    expect(botao).toHaveAccessibleName('Permutas');
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    for (const nome of SEM_BOTOES) expect(painel.queryByRole('button', { name: nome })).toBeNull();
    expect(painel.queryByLabelText('Número SEI do documento')).toBeNull();
    expect(painel.queryByRole('button', { name: 'Salvar o número' })).toBeNull();
    expect(painel.getByText('É do 2º GB: só a gestão dessa unidade autoriza ou desfaz.')).toBeInTheDocument();
    expect(painel.queryByText('Quem autoriza ou desfaz é o gestor da unidade.')).toBeNull();
  });

  it('o gestor só da seção, na entre seções autorizada: sem Desfazer nem Documento para o SEI, com a frase de quem decide', async () => {
    entrar(GESTOR_DA_SECAO, [{ ...ENTRE_AUTORIZADA, podeDecidir: false, podeEscalar: false }]);
    const painel = await abrirPainel('12/2026', 'BRAGA', 5);
    for (const nome of SEM_BOTOES) expect(painel.queryByRole('button', { name: nome })).toBeNull();
    expect(painel.getByText('É do 2º GB: só a gestão dessa unidade autoriza ou desfaz.')).toBeInTheDocument();
  });

  it('a pendente da própria seção, com o gestor dela: os botões e a conta de sempre (a frase de outra unidade não aparece)', async () => {
    entrar(GESTOR_DA_SECAO, [{ ...DA_SECAO, podeDecidir: true, podeEscalar: true }]);
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveAccessibleName('Permutas, 1 aguardando aprovação'));
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    for (const nome of ['Autorizar', 'Recusar', 'Documento para o SEI']) expect(painel.getByRole('button', { name: nome })).toBeInTheDocument();
    expect(painel.getByLabelText('Número SEI do documento')).toBeInTheDocument();
    expect(painel.queryByText(/^É do /)).toBeNull();
  });

  it('o escalante, na pendente da própria seção: Documento para o SEI e o número SEI como sempre, e a frase da unidade (sem sigla)', async () => {
    entrar(EU_EXEMPLO, [{ ...DA_SECAO, podeDecidir: false, podeEscalar: true }]);
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    expect(painel.queryByRole('button', { name: 'Recusar' })).toBeNull();
    expect(painel.getByRole('button', { name: 'Documento para o SEI' })).toBeInTheDocument();
    expect(painel.getByLabelText('Número SEI do documento')).toBeInTheDocument();
    expect(painel.getByText('Quem autoriza ou desfaz é o gestor da unidade.')).toBeInTheDocument();
  });

  it('quem é gestor da seção e do 2º GB, na Grade da seção: a entre seções tem os botões e entra na conta (a API deixa)', async () => {
    entrar(GESTOR_DAS_DUAS, [{ ...ENTRE_PENDENTE, podeDecidir: true, podeEscalar: true }]);
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveAccessibleName('Permutas, 1 aguardando aprovação'));
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    for (const nome of ['Autorizar', 'Recusar', 'Documento para o SEI']) expect(painel.getByRole('button', { name: nome })).toBeInTheDocument();
    expect(painel.queryByText(/^É do /)).toBeNull();
  });

  // revisão final (Opus): o escalante de cima escala nas seções de baixo (a API deixa baixar o documento e gravar o número SEI), mesmo sem decidir
  it('o escalante do 2º GB, na permuta interna da 1ª SB: Documento para o SEI e o número SEI como sempre, e a frase da unidade (sem "É do")', async () => {
    entrar(ESCALANTE_DE_CIMA, [{ ...DA_SECAO, podeDecidir: false, podeEscalar: true }], 'u-gb');
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    expect(painel.getByRole('button', { name: 'Documento para o SEI' })).toBeInTheDocument();
    expect(painel.getByLabelText('Número SEI do documento')).toBeInTheDocument();
    expect(painel.getByText('Quem autoriza ou desfaz é o gestor da unidade.')).toBeInTheDocument();
    expect(painel.queryByText(/^É do /)).toBeNull();
  });

  it('o gestor do 2º GB, na Grade do 2º GB: a permuta da 1ª SB e a do 2º GB têm os botões e entram na conta', async () => {
    entrar(comGestor(DO_GB), [{ ...ENTRE_PENDENTE, podeDecidir: true, podeEscalar: true }, { ...DA_SECAO, id: 'p-14', numero: '14/2026', podeDecidir: true, podeEscalar: true, itens: [item('a-b5', 'BRAGA', 'CORREIA', `${MES}-05`), item('a-c7', 'CORREIA', 'BRAGA', `${MES}-07`, 'B')] }], 'u-gb');
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveAccessibleName('Permutas, 2 aguardando aprovação'));
    const painel = await abrirPainel('14/2026', 'BRAGA', 5);
    for (const nome of ['Autorizar', 'Recusar', 'Documento para o SEI']) expect(painel.getByRole('button', { name: nome })).toBeInTheDocument();
  });

  it('o escalante da seção continua vendo a conta das pendentes da própria seção, mesmo sem decidi-las; a entre seções que ele não decide fica fora', async () => {
    entrar(EU_EXEMPLO, [{ ...DA_SECAO, podeDecidir: false, podeEscalar: true }, { ...ENTRE_AUTORIZADA, situacao: 'aguardando_aprovacao', podeDecidir: false, podeEscalar: false }]);
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveAccessibleName('Permutas, 1 aguardando aprovação'));
  });

  it('sem `podeDecidir` (o painel aberto por outro caminho), vale o nível de acesso da Grade, como antes', async () => {
    entrar(GESTOR_DA_SECAO, [DA_SECAO]);
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveAccessibleName('Permutas, 1 aguardando aprovação'));
    const painel = await abrirPainel('13/2026', 'TAVARES', 9);
    expect(painel.getByRole('button', { name: 'Autorizar' })).toBeInTheDocument();
  });
});
