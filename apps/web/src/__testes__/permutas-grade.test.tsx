import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, Permuta } from 'contratos';
import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.85, Task 4: o modo Permutas da Grade, o painel da permuta e "Registrar permuta". Dados fictícios (D7), dezembro de 2026.
const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string, extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null, ...extra });
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], afastamentos: [], pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{
    chave: 'eq', nome: 'Alfa',
    linhas: [
      linha('CORREIA', 'SD', { [`${MES}-07`]: [bloco('a-c7', { letra: 'B', inicio: '20:00', fim: '08:00', permuta: { id: 'p-12', numero: '12/2026' } })] }),
      linha('BRAGA', 'SD', { [`${MES}-05`]: [bloco('a-b5', { permuta: { id: 'p-12', numero: '12/2026' } })] }),
      linha('TAVARES', 'CB', { [`${MES}-09`]: [bloco('a-t9')], [`${MES}-14`]: [bloco('a-t14')] }),
      linha('LIMA', 'CB', { [`${MES}-11`]: [bloco('a-l11', { letra: 'B', inicio: '20:00', fim: '08:00' })] }),
      linha('NUNES', '3º SGT', { [`${MES}-20`]: [bloco('a-n20')] }),
    ],
  }],
};
const item = (alocacaoId: string, deixa: string, assume: string, data: string, letra = 'A'): Permuta['itens'][0] => ({
  alocacaoId, data, letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00', servico: 'Pronto', deixa: { militarId: `m-${deixa}`, nome: `SD ${deixa}` }, assume: { militarId: `m-${assume}`, nome: `SD ${assume}` }, vaga: 'Auxiliar da ABT',
});
const AUTORIZADA: Permuta = {
  id: 'p-12', numero: '12/2026', situacao: 'autorizada', motivo: 'Curso de capacitação no dia 7.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-27T13:12:00Z', decididaPor: '2º TEN MARQUES', decididaEm: '2026-11-27T18:40:00Z', motivoDaRecusa: null, avisos: [],
  itens: [item('a-b5', 'BRAGA', 'CORREIA', `${MES}-05`), item('a-c7', 'CORREIA', 'BRAGA', `${MES}-07`, 'B')],
};
const PENDENTE: Permuta = {
  id: 'p-13', numero: '13/2026', situacao: 'aguardando_aprovacao', motivo: 'Consulta médica no dia 9.', registradaPor: 'CB ALMEIDA', registradaEm: '2026-11-28T12:05:00Z', decididaPor: null, decididaEm: null, motivoDaRecusa: null,
  avisos: ['SD LIMA não marcou o voluntariado deste horário.'],
  itens: [item('a-t9', 'TAVARES', 'LIMA', `${MES}-09`), item('a-l11', 'LIMA', 'TAVARES', `${MES}-11`, 'B')],
};
const GESTOR: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};

function entrar(eu: EuDaApi = EU_EXEMPLO, extra: Parameters<typeof simularApi>[0] = {}, permutas: Permuta[] = [AUTORIZADA, PENDENTE]) {
  // o gestor do 2º GB trabalha no 2º GB; o escalante, na 1ª SB
  const u = eu === GESTOR ? 'u-gb' : 'u-1sb';
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/${u}/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/${u}/permutas`]: { status: 200, corpo: permutas },
    ...extra,
  });
  abrir(`/grade?mes=${MES}`);
  return f;
}
const botaoPermutas = () => screen.findByRole('button', { name: /^Permutas/ });
const celula = (nome: string, dia: number) => screen.getByRole('button', { name: new RegExp(`${nome}, dia ${dia}:`) });
const ligarModo = async () => userEvent.click(await botaoPermutas());

describe('o modo Permutas na Grade (6.85)', () => {
  it('o botão mostra a contagem das pendentes', async () => {
    entrar();
    const botao = await botaoPermutas();
    await waitFor(() => expect(botao).toHaveTextContent('1'));
    expect(botao).toHaveAccessibleName(/Permutas, 1 aguardando aprovação/);
    expect(botao).toHaveAttribute('aria-pressed', 'false');
  });

  it('o modo acende só as permutas, com as pendentes tracejadas', async () => {
    entrar();
    await ligarModo();
    await screen.findByRole('button', { name: /^Registrar permuta$/ });
    const quadrado = (nome: string, dia: number) => celula(nome, dia).querySelector('[title], span.relative')!;
    // a autorizada acesa; a pendente tracejada e acesa; o serviço sem permuta apagado
    await waitFor(() => expect(celula('TAVARES', 9).querySelector('[data-pendente]')).not.toBeNull());
    expect(celula('BRAGA', 5).querySelector('[data-pendente]')).toBeNull();
    expect(celula('BRAGA', 5).querySelector('span.relative')!.className).not.toMatch(/opacity-20/);
    expect(celula('TAVARES', 14).querySelector('span.relative')!.className).toMatch(/opacity-20/);
    expect(quadrado('NUNES', 20).className).toMatch(/opacity-20/);
    // clicar na pendente abre o painel e contorna o par
    await userEvent.click(celula('TAVARES', 9));
    const painel = await screen.findByRole('complementary', { name: 'Permuta 13/2026' });
    expect(painel).toHaveTextContent('Aguardando aprovação');
    await waitFor(() => expect(celula('LIMA', 11).querySelector('[data-par]')).not.toBeNull());
    expect(celula('TAVARES', 9).querySelector('[data-par]')).not.toBeNull();
    // clicar num serviço sem permuta não faz nada
    await userEvent.click(celula('NUNES', 20));
    expect(screen.getByRole('complementary', { name: 'Permuta 13/2026' })).toBeInTheDocument();
  });

  it('o gestor autoriza pelo painel e a marca aparece', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/autorizar': { status: 200, corpo: { ...PENDENTE, situacao: 'autorizada' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.getByText(/SD TAVARES/)).toBeInTheDocument();
    expect(painel.getByText('Consulta médica no dia 9.')).toBeInTheDocument();
    expect(painel.getByText('SD LIMA não marcou o voluntariado deste horário.')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Autorizar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/permutas/p-13/autorizar')).toBe(1));
    expect(await screen.findByText('Permuta nº 13/2026 autorizada.')).toBeInTheDocument();
  });

  it('o gestor desfaz uma autorizada', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-12/desfazer': { status: 200, corpo: { ...AUTORIZADA, situacao: 'desfeita' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('BRAGA', 5)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    expect(painel.getByText('Autorizou')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/permutas/p-12/desfazer')).toBe(1));
  });

  it('recusar pede o motivo', async () => {
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/recusar': { status: 200, corpo: { ...PENDENTE, situacao: 'recusada', motivoDaRecusa: 'Falta gente' } } });
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    await userEvent.click(painel.getByRole('button', { name: 'Recusar' }));
    const gravar = painel.getAllByRole('button', { name: 'Recusar' })[0]!;
    expect(gravar).toBeDisabled();
    expect(chamadasA(f, 'POST /api/permutas/p-13/recusar')).toBe(0);
    await userEvent.type(painel.getByLabelText('Motivo da recusa (obrigatório)'), 'Falta gente');
    await userEvent.click(gravar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/p-13/recusar')).toEqual({ motivo: 'Falta gente' }));
  });

  it('o pedido que espera o colega: o gestor só tem Recusar (não autoriza antes do aceite)', async () => {
    const ESPERA: Permuta = { ...PENDENTE, situacao: 'aguardando_aceite' };
    const f = entrar(GESTOR, { 'POST /api/permutas/p-13/recusar': { status: 200, corpo: { ...ESPERA, situacao: 'recusada', motivoDaRecusa: 'Colega sem resposta' } } }, [AUTORIZADA, ESPERA]);
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    await userEvent.click(painel.getByRole('button', { name: 'Recusar' }));
    await userEvent.type(painel.getByLabelText('Motivo da recusa (obrigatório)'), 'Colega sem resposta');
    await userEvent.click(painel.getAllByRole('button', { name: 'Recusar' })[0]!);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/p-13/recusar')).toEqual({ motivo: 'Colega sem resposta' }));
  });

  it('o escalante vê o painel sem Autorizar e sem Desfazer', async () => {
    entrar(EU_EXEMPLO);
    await ligarModo();
    await userEvent.click(await waitFor(() => celula('TAVARES', 9)));
    const painel = within(await screen.findByRole('complementary', { name: 'Permuta 13/2026' }));
    expect(painel.queryByRole('button', { name: 'Autorizar' })).toBeNull();
    expect(painel.queryByRole('button', { name: 'Recusar' })).toBeNull();
    expect(painel.getByText('Quem autoriza ou desfaz é o gestor da unidade.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o painel da permuta' }));
    await userEvent.click(celula('BRAGA', 5));
    const aut = within(await screen.findByRole('complementary', { name: 'Permuta 12/2026' }));
    expect(aut.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });
});

describe('Registrar permuta (6.85)', () => {
  const CONFERE = (corpo: object) => ({ 'POST /api/permutas/conferir': { status: 200, corpo } });
  async function abrirJanela(eu: EuDaApi, extra: Parameters<typeof simularApi>[0] = {}) {
    const f = entrar(eu, { ...CONFERE({ pode: true, recusa: null, avisos: [], resumo: 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).' }), ...extra });
    await ligarModo();
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    return { f, janela };
  }
  async function escolherPar(janela: ReturnType<typeof within>) {
    await userEvent.selectOptions(janela.getByLabelText('Primeiro militar'), 'm-TAVARES');
    await userEvent.selectOptions(janela.getByLabelText('Serviço que o primeiro deixa'), 'a-t14');
    await userEvent.selectOptions(janela.getByLabelText('Segundo militar'), 'm-NUNES');
    await userEvent.selectOptions(janela.getByLabelText('Serviço que o segundo deixa'), 'a-n20');
  }

  it('o gestor vê "Registrar e autorizar" e "Só registrar"; o escalante, "Registrar e enviar ao gestor"', async () => {
    const g = await abrirJanela(GESTOR);
    expect(g.janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeInTheDocument();
    expect(g.janela.getByRole('button', { name: 'Só registrar' })).toBeInTheDocument();
    expect(g.janela.queryByRole('button', { name: 'Registrar e enviar ao gestor' })).toBeNull();
  });

  it('o escalante vê só "Registrar e enviar ao gestor"', async () => {
    const e = await abrirJanela(EU_EXEMPLO);
    expect(e.janela.getByRole('button', { name: 'Registrar e enviar ao gestor' })).toBeInTheDocument();
    expect(e.janela.queryByRole('button', { name: 'Registrar e autorizar' })).toBeNull();
    expect(e.janela.queryByRole('button', { name: 'Só registrar' })).toBeNull();
  });

  it('mostra quem assume o quê e a conferência; sem motivo, não grava; com motivo, grava e avisa', async () => {
    const { f, janela } = await abrirJanela(GESTOR, { 'POST /api/permutas': { status: 201, corpo: { ...PENDENTE, numero: '14/2026', situacao: 'autorizada' } } });
    await escolherPar(janela);
    expect(await janela.findByText('Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).')).toBeInTheDocument();
    expect(janela.getByText(/CB TAVARES assume/)).toBeInTheDocument();
    const autorizar = janela.getByRole('button', { name: 'Registrar e autorizar' });
    // sem o motivo, não grava
    expect(autorizar).toBeDisabled();
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Compromisso de família');
    expect(autorizar).toBeEnabled();
    await userEvent.click(autorizar);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'a-n20', motivo: 'Compromisso de família', comoGestor: 'autorizar' }));
    expect(await screen.findByText('Permuta nº 14/2026 autorizada.')).toBeInTheDocument();
  });

  it('"Só registrar" manda o modo certo e avisa "registrada"', async () => {
    const { f, janela } = await abrirJanela(GESTOR, { 'POST /api/permutas': { status: 201, corpo: { ...PENDENTE, numero: '15/2026' } } });
    await escolherPar(janela);
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Curso');
    await userEvent.click(await waitFor(() => { const b = janela.getByRole('button', { name: 'Só registrar' }); if ((b as HTMLButtonElement).disabled) throw new Error('espera'); return b; }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas')).toMatchObject({ comoGestor: 'so-registrar' }));
    expect(await screen.findByText('Permuta nº 15/2026 registrada.')).toBeInTheDocument();
  });

  it('Registrar permuta mostra a recusa da conferência e não deixa gravar', async () => {
    const { f, janela } = await abrirJanela(GESTOR, CONFERE({ pode: false, recusa: 'Não dá para registrar: SD NUNES não tem o cadastro de voluntário JES, que o serviço JES exige.', avisos: [], resumo: '' }));
    await escolherPar(janela);
    await userEvent.type(janela.getByLabelText('Motivo (obrigatório)'), 'Curso');
    expect(await janela.findByRole('alert')).toHaveTextContent('SD NUNES não tem o cadastro de voluntário JES, que o serviço JES exige.');
    expect(janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeDisabled();
    expect(janela.getByRole('button', { name: 'Só registrar' })).toBeDisabled();
    expect(chamadasA(f, 'POST /api/permutas')).toBe(0);
  });

  it('os serviços que já estão numa permuta não são oferecidos', async () => {
    const { janela } = await abrirJanela(GESTOR);
    await userEvent.selectOptions(janela.getByLabelText('Primeiro militar'), 'm-BRAGA');
    expect(janela.getByText('Sem serviço neste mês')).toBeInTheDocument();
  });
});
