import type { CardDaGuarnicao, DiaDaEscala, EscalaDoMes, FaixaDoDia, FichaGuarnicao, LinhaEscala, LinhaGuarnicao, OcupanteDaVaga } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { limites } from '@/lib/guarnicoes';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.134, item 138: a função "sem limite" no cadastro e na Escala do mês. Dados fictícios.
const MES = mesAtual();
const PUT = 'PUT /api/guarnicoes/g1/versoes/2099-03';
const FICHA: FichaGuarnicao = {
  id: 'g1', nome: 'Expediente', desativadaAPartirDe: null,
  versoes: [{
    vigencia: '2026-01', viatura: null, tipoViatura: null, prioridade: 1, ativa: true,
    composicao: [
      { funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, maximo: 1, cnhExigida: null },
      { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 2, maximo: 6, cnhExigida: null },
    ],
  }],
  usadaEm: [],
};
const FUNCOES = [
  { id: 'f-chefe', nome: 'Chefe', unidadeSigla: '1ª SB', herdada: false },
  { id: 'f-aux', nome: 'Auxiliar', unidadeSigla: '1ª SB', herdada: false },
];
const LISTA: LinhaGuarnicao[] = [
  { id: 'g1', nome: 'Expediente', viatura: null, prioridade: 1, ativa: true, minimo: 3, maximo: null, aPartirDe: null },
  { id: 'g2', nome: 'Resgate', viatura: null, prioridade: 2, ativa: true, minimo: 1, maximo: 4, aPartirDe: null },
];
function apiDoCadastro(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: LISTA },
    'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: FUNCOES },
    'GET /api/guarnicoes/g1': { status: 200, corpo: FICHA },
    [PUT]: { status: 200, corpo: FICHA },
    ...extra,
  });
}

describe('o cadastro: a caixa "Sem limite" em cada função', () => {
  it('marcar "Sem limite" esconde o máximo, mostra "sem limite" no lugar e grava o máximo nulo', async () => {
    const f = apiDoCadastro();
    abrir('/configuracoes/modelos-de-guarnicao/g1');
    const caixa = await screen.findByLabelText('Sem limite para Auxiliar');
    expect(caixa).not.toBeChecked();
    expect(screen.getByLabelText('Máximo de Auxiliar')).toBeInTheDocument();
    await userEvent.click(caixa);
    expect(caixa).toBeChecked();
    expect(screen.queryByLabelText('Máximo de Auxiliar')).toBeNull();
    expect(screen.getByText('sem limite')).toBeInTheDocument();
    // as outras funções não mudam: o Chefe segue com o máximo dele e a caixa dele desmarcada
    expect(screen.getByLabelText('Máximo de Chefe')).toBeInTheDocument();
    expect(screen.getByLabelText('Sem limite para Chefe')).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('A partir de'), { target: { value: '2099-03' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar a partir de março de 2099' }));
    await waitFor(() => expect(chamadasA(f, PUT)).toBe(1));
    expect(corpoEnviado(f, PUT)).toMatchObject({
      composicao: [
        { funcaoId: 'f-chefe', minimo: 1, maximo: 1, cnhExigida: null },
        { funcaoId: 'f-aux', minimo: 2, maximo: null, cnhExigida: null },
      ],
    });
  });

  it('a função que já é sem limite abre marcada, e desmarcar volta a pedir um máximo que não fica abaixo do mínimo', async () => {
    apiDoCadastro({
      'GET /api/guarnicoes/g1': { status: 200, corpo: { ...FICHA, versoes: [{ ...FICHA.versoes[0]!, composicao: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 3, maximo: null, cnhExigida: null }] }] } },
    });
    abrir('/configuracoes/modelos-de-guarnicao/g1');
    const caixa = await screen.findByLabelText('Sem limite para Auxiliar');
    expect(caixa).toBeChecked();
    expect(screen.queryByLabelText('Máximo de Auxiliar')).toBeNull();
    await userEvent.click(caixa);
    expect(screen.getByLabelText('Máximo de Auxiliar')).toHaveTextContent('3');
    // o mínimo pode subir até o limite do contrato mesmo sem máximo
    await userEvent.click(caixa);
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar mínimo de Auxiliar' }));
    expect(screen.getByLabelText('Mínimo de Auxiliar')).toHaveTextContent('4');
  });

  // achado da foto (1440 e 390 px): com a caixa "Sem limite" ao lado do máximo, a linha da função ficava mais larga que o cartão (rolagem para o lado). A caixa desce para baixo do mínimo e do máximo,
  // e a linha segue como era: uma grade no computador (o teste "a linha da composição é uma grade que não quebra no computador" continua valendo)
  it('a caixa "Sem limite" fica embaixo do mínimo e do máximo, na mesma célula, e a linha segue numa grade', async () => {
    apiDoCadastro();
    abrir('/configuracoes/modelos-de-guarnicao/g1');
    const linha = (await screen.findByRole('button', { name: 'Remover Auxiliar' })).parentElement!.parentElement!;
    expect(linha.className).toContain('sm:grid-cols-[');
    expect(linha).not.toHaveClass('flex-wrap');
    const celula = screen.getByLabelText('Sem limite para Auxiliar').closest('label')!.parentElement!;
    expect(celula).toHaveClass('flex-col');
    expect(within(celula).getByLabelText('Mínimo de Auxiliar')).toBeInTheDocument();
  });

  it('a lista de modelos diz "3 militares ou mais" para a guarnição com função sem limite', async () => {
    apiDoCadastro();
    abrir('/configuracoes?aba=modelos');
    const item = (await screen.findByText('Expediente')).closest('li')!;
    expect(within(item).getByText('3 militares ou mais')).toBeInTheDocument();
    expect(within((await screen.findByText('Resgate')).closest('li')!).getByText('de 1 a 4 militares')).toBeInTheDocument();
  });

  it('limites: "1 militar ou mais", "2 militares ou mais" e, sem mínimo, "sem limite"', () => {
    expect([limites({ minimo: 1, maximo: null }), limites({ minimo: 2, maximo: null }), limites({ minimo: 0, maximo: null }), limites({ minimo: 2, maximo: 5 }), limites({ minimo: 0, maximo: 0 })]).toEqual([
      '1 militar ou mais', '2 militares ou mais', 'sem limite', 'de 2 a 5 militares', 'sem composição',
    ]);
  });
});

// ---------- a Escala do mês ----------
const LISTA_DE_ESCALAS: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Expediente'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ocupante = (nome: string): OcupanteDaVaga => ({
  alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: false, cnh: [], matricula: '100001-1',
  servico: { id: 's1', nome: 'Expediente', cor: '#8A94A1' }, letra: 'A',
});
const nomes = (n: number) => Array.from({ length: n }, (_, i) => ocupante(`SD${i + 1}`));
const cartao = (auxiliares: OcupanteDaVaga[], minimo = 1): CardDaGuarnicao => ({
  guarnicaoId: 'g-exp', nome: 'Expediente', viatura: null, prioridade: 1, completa: auxiliares.length >= minimo, faltam: auxiliares.length >= minimo ? [] : [`Falta ${minimo - auxiliares.length} Auxiliar`],
  funcoes: [
    { funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [ocupante('FALCAO')] },
    { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo, maximo: null, cnhExigida: null, ocupantes: auxiliares },
  ],
});
const faixa = (c: CardDaGuarnicao): FaixaDoDia => ({
  inicio: '08:00', fim: '17:00', noturna: false, turnos: [{ turnoId: 't-a', servicoId: 's1', servico: 'Expediente', cor: '#8A94A1', letra: 'A' }], guarnicoes: [c], semPosto: [], removidos: [],
});
const dia = (n: number, c: CardDaGuarnicao): DiaDaEscala => ({ data: `${MES}-0${n}`, diaDaSemana: n % 7, feriado: null, faixas: [faixa(c)], obrigatoriasVazias: c.completa ? 0 : 1, metasAbaixo: [] });
const escala = (...cards: CardDaGuarnicao[]): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: cards.map((c, i) => dia(i + 1, c)),
  resumo: { preenchidas: 2, obrigatorias: 2, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
});
function apiDaEscala(e: EscalaDoMes, eu = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA_DE_ESCALAS },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: e },
    'POST /api/alocacoes/movimentos': { status: 200, corpo: { escalaId: 'e1', mes: MES } },
  });
}
const diaN = (n: number) => screen.findByRole('region', { name: `Dia ${n}` });
const funcaoDe = (raiz: HTMLElement, nome: string) => within(raiz).getByText(nome, { selector: 'span' }).closest('[data-funcao-do-cartao]') as HTMLElement;

describe('a Escala do mês: a função sem limite', () => {
  it('a função sem limite diz "6 militares", sem "de"; com um só, "1 militar"; a função com máximo não diz nada', async () => {
    apiDaEscala(escala(cartao(nomes(6)), cartao(nomes(1))));
    abrir('/escala-do-mes');
    const um = await diaN(1);
    expect(within(funcaoDe(um, 'Auxiliar')).getByText('6 militares')).toBeInTheDocument();
    expect(funcaoDe(um, 'Auxiliar')).not.toHaveTextContent(/\bde \d/);
    expect(funcaoDe(um, 'Chefe')).not.toHaveTextContent(/militar/);
    expect(within(funcaoDe(await diaN(2), 'Auxiliar')).getByText('1 militar')).toBeInTheDocument();
  });

  it('"+ Acrescentar" abre "Escolher militar" para a função e não conta como vaga vazia', async () => {
    apiDaEscala(escala(cartao(nomes(3))));
    abrir('/escala-do-mes');
    const um = await diaN(1);
    const botao = within(funcaoDe(um, 'Auxiliar')).getByRole('button', { name: 'Acrescentar um militar em Auxiliar de Expediente' });
    expect(botao).toHaveTextContent('Acrescentar');
    // a função cumpriu o mínimo: nada de "Falta", e nenhuma vaga obrigatória sobrando
    expect(within(um).queryByText(/Falta/)).toBeNull();
    expect(um.querySelectorAll('[data-obrigatoria]')).toHaveLength(0);
    await userEvent.click(botao);
    expect(await screen.findByRole('dialog', { name: /Escolher militar|Auxiliar/ })).toBeInTheDocument();
  });

  it('"+ Acrescentar" é um alvo de soltar como as vagas', async () => {
    apiDaEscala(escala(cartao(nomes(2))));
    abrir('/escala-do-mes');
    const botao = within(funcaoDe(await diaN(1), 'Auxiliar')).getByRole('button', { name: 'Acrescentar um militar em Auxiliar de Expediente' });
    expect(botao.closest('[data-alvo]')).not.toBeNull();
  });

  it('abaixo do mínimo, as vagas obrigatórias aparecem e o "+ Acrescentar" vem depois delas', async () => {
    apiDaEscala(escala(cartao(nomes(1), 3)));
    abrir('/escala-do-mes');
    const lugares = funcaoDe(await diaN(1), 'Auxiliar').querySelector('[data-lugares]')!;
    const filhos = [...lugares.children].map((el) => el.querySelector('[data-encaixe]') ?? el);
    // uma placa, duas vagas obrigatórias e o "+ Acrescentar" no fim
    expect(within(lugares as HTMLElement).getAllByRole('button', { name: 'Escolher militar para Auxiliar de Expediente' })).toHaveLength(2);
    expect(filhos.at(-1)).toHaveAttribute('aria-label', 'Acrescentar um militar em Auxiliar de Expediente');
    expect(within(lugares as HTMLElement).getByRole('button', { name: 'Acrescentar um militar em Auxiliar de Expediente' })).not.toHaveAttribute('data-obrigatoria');
  });

  it('as placas da função sem limite se arrumam em colunas dentro do cartão; a função com máximo segue em coluna única', async () => {
    apiDaEscala(escala(cartao(nomes(10))));
    abrir('/escala-do-mes');
    const um = await diaN(1);
    expect(funcaoDe(um, 'Auxiliar').querySelector('[data-lugares]')).toHaveClass('grid-cols-[repeat(auto-fill,minmax(min(100%,9.25rem),1fr))]');
    expect(funcaoDe(um, 'Chefe').querySelector('[data-lugares]')).toHaveClass('grid-cols-[minmax(0,1fr)]');
    expect(funcaoDe(um, 'Auxiliar').querySelectorAll('[data-placa]')).toHaveLength(10);
  });

  // Review Focus 1: a função sem limite com o mínimo cumprido deixa a guarnição completa
  it('com o mínimo cumprido a guarnição está completa e some com "Ocultar guarnições completas"', async () => {
    // o dia 1 cumpre o mínimo (2 auxiliares); o dia 2 não (falta um)
    apiDaEscala(escala(cartao(nomes(2), 2), cartao(nomes(1), 2)));
    abrir('/escala-do-mes');
    const um = await diaN(1);
    expect(within(um).getByRole('img', { name: 'Completa' })).toBeInTheDocument();
    expect(within(um).queryByRole('button', { name: 'Escolher militar para Auxiliar de Expediente' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar guarnições completas' }));
    expect(screen.queryByRole('region', { name: 'Dia 1' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Dia 2' })).toBeInTheDocument();
  });

  it('numa unidade só de consulta não há "+ Acrescentar" (nada para clicar), mas a contagem aparece', async () => {
    apiDaEscala(escala(cartao(nomes(4))), { ...EU_EXEMPLO, unidadesSoConsulta: EU_EXEMPLO.unidades });
    abrir('/escala-do-mes');
    const um = await diaN(1);
    expect(within(funcaoDe(um, 'Auxiliar')).getByText('4 militares')).toBeInTheDocument();
    expect(within(um).queryByRole('button', { name: /Acrescentar/ })).toBeNull();
  });
});
