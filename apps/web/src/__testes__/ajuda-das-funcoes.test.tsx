import { CHAVES_DE_AJUDA, ROTULO_DA_AJUDA, type ChaveDeAjuda, type EscalaDoMes, type GradeDoMes, type LinhaEscala, type PreviaDaPreEscala, type TextoDeAjuda } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.91, Tarefa 3: a ajuda própria das funções (lote, permutas e pré-escala): o botão só aparece com a função ligada, e cada um abre o texto da própria função. Dados fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const texto = (chave: ChaveDeAjuda): TextoDeAjuda => ({ chave, rotulo: ROTULO_DA_AJUDA[chave], texto: `Texto próprio de ${ROTULO_DA_AJUDA[chave]}.${chave === 'pre-escala' ? '\n\n1. Primeiro passo.\n2. Segundo **passo**.' : ''}`, origem: 'inicial', deQuem: null });
const AJUDA = CHAVES_DE_AJUDA.map(texto);
const MES = '2026-12';
const GRADE: GradeDoMes = { mes: MES, dias: Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null })), grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [] }] };
const base = {
  '/api/eu': { status: 200 as const, corpo: EU_EXEMPLO },
  'GET /api/unidades/u-1sb/ajuda': { status: 200 as const, corpo: AJUDA },
  [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200 as const, corpo: GRADE },
  'GET /api/unidades/u-1sb/escalas': { status: 200 as const, corpo: [{ id: 'e-1', nome: 'Ordinário', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: false, distribuicao: 'pre_escala' }] satisfies LinhaEscala[] },
  'GET /api/unidades/u-1sb/servicos': { status: 200 as const, corpo: [] },
};
const botao = (chave: ChaveDeAjuda) => screen.queryByRole('button', { name: `Ajuda: ${ROTULO_DA_AJUDA[chave]}` });
const janela = (chave: ChaveDeAjuda) => screen.queryByRole('dialog', { name: `Ajuda: ${ROTULO_DA_AJUDA[chave]}` });

afterEach(() => cleanup());

describe('a ajuda própria das funções (6.91)', () => {
  it('a ajuda do lote só aparece com o lote ligado, e abre o texto do lote (não o da Grade)', async () => {
    simularApi(base);
    abrir(`/grade?mes=${MES}`);
    expect(await screen.findByRole('button', { name: 'Ajuda: Grade geral' })).toBeInTheDocument();
    expect(botao('lote')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Em lote' }));
    const ajuda = await screen.findByRole('button', { name: 'Ajuda: Escalar e remover em lote' });
    expect(within(await screen.findByRole('region', { name: 'Lote' })).getByRole('button', { name: 'Ajuda: Escalar e remover em lote' })).toBe(ajuda);
    await userEvent.click(ajuda);
    const j = await screen.findByRole('dialog', { name: 'Ajuda: Escalar e remover em lote' });
    expect(j).toHaveTextContent('Texto próprio de Escalar e remover em lote.');
    expect(j).not.toHaveTextContent('Texto próprio de Grade geral.');
  });

  it('desligar a função fecha a janela da ajuda dela, e o botão some', async () => {
    simularApi(base);
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Escalar e remover em lote' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Escalar e remover em lote' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    await waitFor(() => expect(janela('lote')).toBeNull());
    expect(botao('lote')).toBeNull();
    // a ajuda da Grade aberta não é fechada por desligar o lote
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda: Grade geral' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Grade geral' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Em lote' }));
    await screen.findByRole('region', { name: 'Lote' });
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Lote' })).toBeNull());
    expect(janela('grade')).toBeInTheDocument();
  });

  it('a ajuda das permutas só aparece com o modo Permutas ligado, e abre o texto das permutas', async () => {
    simularApi({ ...base, 'GET /api/unidades/u-1sb/permutas': { status: 200, corpo: [] } });
    abrir(`/grade?mes=${MES}`);
    await screen.findByRole('button', { name: 'Ajuda: Grade geral' });
    expect(botao('permutas')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Permutas' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Permutas' })).toHaveTextContent('Texto próprio de Permutas.');
    // desligar o modo fecha a janela e tira o botão
    await userEvent.click(screen.getByRole('button', { name: /^Permutas/ }));
    await waitFor(() => expect(janela('permutas')).toBeNull());
    expect(botao('permutas')).toBeNull();
  });
});

describe('a ajuda aberta não tira o Esc da Grade (6.91)', () => {
  it('com o lote ligado e a ajuda aberta, o Esc com o foco fora da janela fecha o lote', async () => {
    simularApi(base);
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Escalar e remover em lote' }));
    await screen.findByRole('dialog', { name: 'Ajuda: Escalar e remover em lote' });
    // o foco sai da janela (volta para a página) e o Esc segue sendo da faixa do lote
    screen.getByRole('button', { name: 'Concluir' }).focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Lote' })).toBeNull());
  });
});

describe('a ajuda da pré-escala (6.91)', () => {
  const MES_ATUAL = mesAtual();
  const PREVIA: PreviaDaPreEscala = {
    mes: MES_ATUAL, equipes: [{ id: 'q1', nome: 'Alfa' }], equipeDetectada: { equipeId: 'q1', motivo: '' }, equipeNoMes: null, equipeUsada: { id: 'q1', nome: 'Alfa' }, entramNoTurno: 4, entramNoExpediente: 2, removidosQueNaoVoltam: 0, adjuntos: 0, funcaoDoAdjunto: null, naFuncaoPadrao: 0, acumulos: 0, semFuncao: { total: 0, semPadrao: 0 }, naoCouberam: [], adjuntoTrocado: [], avisos: [],
  };
  const ESCALA: EscalaDoMes = { escalaId: 'e1', nome: 'Ordinário', mes: MES_ATUAL, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false } as never } as unknown as EscalaDoMes;
  const pre = {
    ...base,
    'GET /api/unidades/u-1sb/escalas': { status: 200 as const, corpo: [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }] satisfies LinhaEscala[] },
    [`GET /api/escalas/e1/mes/${MES_ATUAL}`]: { status: 200 as const, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES_ATUAL}/pre-escala`]: { status: 200 as const, corpo: PREVIA },
  };
  const abrirGerar = async () => {
    abrir('/escala-do-mes');
    await screen.findByRole('button', { name: 'Ajuda: Escala do mês' });
    // fora da área de gerar, não há ajuda da pré-escala
    expect(botao('pre-escala')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar pré-escala' }));
    return screen.findByRole('dialog', { name: 'Gerar pré-escala' });
  };

  it('a ajuda da pré-escala só aparece na área de gerar', async () => {
    simularApi(pre);
    const d = await abrirGerar();
    expect(within(d).getByRole('button', { name: 'Ajuda: Pré-escala' })).toBeInTheDocument();
  });

  it('a ajuda da pré-escala abre dentro da janela, e não atrás dela', async () => {
    simularApi(pre);
    const d = await abrirGerar();
    await userEvent.click(within(d).getByRole('button', { name: 'Ajuda: Pré-escala' }));
    const bloco = await within(d).findByRole('region', { name: 'Ajuda: Pré-escala' });
    expect(bloco).toHaveTextContent('Texto próprio de Pré-escala.');
    // 6.309: o quadro também mostra a lista numerada e o negrito, e mantém o papel de região
    expect(within(bloco).getByRole('list').tagName).toBe('OL');
    expect(within(bloco).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Primeiro passo.', 'Segundo passo.']);
    expect(bloco.querySelector('li strong')!.textContent).toBe('passo');
    // a janela flutuante (que ficaria inerte atrás do diálogo modal) não abre
    expect(janela('pre-escala')).toBeNull();
    // clicar de novo fecha o bloco
    await userEvent.click(within(d).getByRole('button', { name: 'Ajuda: Pré-escala' }));
    await waitFor(() => expect(within(d).queryByRole('region', { name: 'Ajuda: Pré-escala' })).toBeNull());
  });
});
