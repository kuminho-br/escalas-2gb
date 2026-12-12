import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.174, Tarefa 3: o "Escolher militar" com os grupos Da unidade, Externos, Acumulando e Em choque, e a chave "Marcaram o voluntariado neste horário", que vale para os quatro. Dados fictícios:
// uma escala de um dia, uma vaga de Combatente na ABT.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [{
    data: `${MES}-02`, diaDaSemana: 3, feriado: null, obrigatoriasVazias: 1, metasAbaixo: [],
    faixas: [{
      inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-jes', servicoId: 's2', servico: 'JES', cor: '#6E56A8', letra: 'A' }],
      guarnicoes: [{ guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, prioridade: 1, completa: false, faltam: ['Falta 1 Combatente'], funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }] }],
      semPosto: [], removidos: [],
    }],
  }],
  resumo: { preenchidas: 0, obrigatorias: 1, obrigatoriasVazias: 1 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};
const servicos = [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES' }];
const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto', servicos, ...extra });
const choque = { tipo: 'expediente', data: `${MES}-02`, podeResolver: false };
const emChoque = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ ...pessoa(id, nome, n, extra), servicos: [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES', choque }] });
const acumulando = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ alocacaoId: `a-${id}`, militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, vaga: 'Chefe de ABT', ...extra });

// quem marcou o horário (sem o campo) e quem não marcou (`voluntario: false`), em cada grupo; o externo leva `externo: true`
const COM_CHAVE = {
  consideraVoluntariado: true,
  aptos: [
    pessoa('zulu', 'ZULU', 2),
    pessoa('dantas', 'DANTAS', 3, { voluntario: false }),
    pessoa('exte', 'EXTE', 4, { externo: true }),
    pessoa('extsem', 'EXTSEM', 5, { externo: true, voluntario: false }),
  ],
  acumular: [acumulando('marcou', 'AMARELO', 6), acumulando('naomarcou', 'ROXO', 7, { voluntario: false })],
  emChoque: [emChoque('bravo', 'BRAVO', 8), emChoque('choqsem', 'CHOQSEM', 9, { voluntario: false })],
  fora: [],
};
const SEM_CHAVE = {
  aptos: [pessoa('zulu', 'ZULU', 2), pessoa('exte', 'EXTE', 4, { externo: true })],
  acumular: [acumulando('marcou', 'AMARELO', 6)],
  emChoque: [emChoque('bravo', 'BRAVO', 8)],
  fora: [],
};
const CHAVE = 'Marcaram o voluntariado neste horário';
const LINHA_DA_CHAVE = 'Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.';

async function abrirVaga(candidatos: object, extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: candidatos },
    ...extra,
  });
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
  return { f, dialogo: await screen.findByRole('dialog', { name: 'Escolher militar' }) };
}
const aba = (dialogo: HTMLElement, nome: RegExp) => within(dialogo).getByRole('tab', { name: nome });
const irPara = async (dialogo: HTMLElement, nome: RegExp) => userEvent.click(await within(dialogo).findByRole('tab', { name: nome }));
const nomes = (dialogo: HTMLElement) => within(dialogo).queryAllByRole('listitem').map((li) => li.textContent);
const aparece = (dialogo: HTMLElement, nome: RegExp) => within(dialogo).queryByText(nome) !== null;

describe('o "Escolher militar" com os quatro grupos (6.174)', () => {
  it('as abas são Da unidade, Externos, Acumulando e Em choque, cada uma com a contagem de quem aparece; abre em Da unidade; não existe a aba "Sem voluntariado"', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    const abas = await within(dialogo).findAllByRole('tab');
    expect(abas.map((a) => a.textContent?.replace(/[0-9]+$/, ''))).toEqual(['Da unidade', 'Externos', 'Acumulando', 'Em choque']);
    expect(abas[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(dialogo).queryByRole('tab', { name: /Sem voluntariado/ })).toBeNull();
    // com a chave marcada (o padrão), a contagem é só de quem marcou
    expect(aba(dialogo, /^Da unidade\s*1$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Externos\s*1$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Acumulando\s*1$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Em choque\s*1$/)).toBeInTheDocument();
  });

  it('com consideraVoluntariado, a chave abre marcada e só aparecem os que marcaram o horário, nos quatro grupos', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    const chave = await within(dialogo).findByRole('checkbox', { name: CHAVE });
    expect(chave).toBeChecked();
    expect(within(dialogo).queryByText(LINHA_DA_CHAVE)).toBeNull();
    expect(within(dialogo).getByRole('button', { name: /ZULU/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /DANTAS/ })).toBeNull();
    await irPara(dialogo, /^Externos/);
    expect(within(dialogo).getByRole('button', { name: /EXTE(?!SEM)/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /EXTSEM/ })).toBeNull();
    await irPara(dialogo, /^Acumulando/);
    expect(within(dialogo).getByRole('button', { name: /AMARELO/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /ROXO/ })).toBeNull();
    await irPara(dialogo, /^Em choque/);
    expect(aparece(dialogo, /^BRAVO$/)).toBe(true);
    expect(aparece(dialogo, /^CHOQSEM$/)).toBe(false);
  });

  it('desmarcada, a chave mostra a linha de explicação e só os que não marcaram, nos quatro grupos, com "Escalar mesmo assim" e "Acumular mesmo assim"', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    expect(within(dialogo).getByRole('checkbox', { name: CHAVE })).not.toBeChecked();
    expect(within(dialogo).getByText(LINHA_DA_CHAVE)).toBeInTheDocument();
    // a contagem acompanha a chave
    expect(aba(dialogo, /^Da unidade\s*1$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Externos\s*1$/)).toBeInTheDocument();
    const dantas = within(dialogo).getByRole('button', { name: /DANTAS/ });
    expect(dantas).toHaveTextContent('Escalar mesmo assim');
    expect(within(dialogo).queryByRole('button', { name: /ZULU/ })).toBeNull();
    await irPara(dialogo, /^Externos/);
    expect(within(dialogo).getByRole('button', { name: /EXTSEM/ })).toHaveTextContent('Escalar mesmo assim');
    expect(within(dialogo).queryByRole('button', { name: /EXTE(?!SEM)/ })).toBeNull();
    await irPara(dialogo, /^Acumulando/);
    expect(within(dialogo).getByRole('button', { name: /ROXO/ })).toHaveTextContent('Acumular mesmo assim');
    expect(within(dialogo).queryByRole('button', { name: /AMARELO/ })).toBeNull();
    await irPara(dialogo, /^Em choque/);
    expect(aparece(dialogo, /^CHOQSEM$/)).toBe(true);
    expect(aparece(dialogo, /^BRAVO$/)).toBe(false);
  });

  it('com a chave marcada os botões dizem Escolher e Acumular, como antes', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    expect(within(await within(dialogo).findByRole('button', { name: /ZULU/ })).getByText('Escolher')).toBeInTheDocument();
    await irPara(dialogo, /^Acumulando/);
    expect(within(dialogo).getByRole('button', { name: /AMARELO/ })).toHaveTextContent(/Acumular$/);
  });

  it('sem consideraVoluntariado (o serviço da vaga não considera), a chave não aparece e todos aparecem', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).queryByRole('checkbox', { name: CHAVE })).toBeNull();
    expect(within(dialogo).queryByText(LINHA_DA_CHAVE)).toBeNull();
    expect(aba(dialogo, /^Da unidade\s*1$/)).toBeInTheDocument();
    await irPara(dialogo, /^Acumulando/);
    expect(within(dialogo).getByRole('button', { name: /AMARELO/ })).toHaveTextContent(/Acumular$/);
    await irPara(dialogo, /^Em choque/);
    expect(aparece(dialogo, /^BRAVO$/)).toBe(true);
  });

  it('o externo vai para Externos, e não para Da unidade', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).queryByRole('button', { name: /EXTE(?!SEM)/ })).toBeNull();
    await irPara(dialogo, /^Externos/);
    expect(within(dialogo).getByRole('button', { name: /EXTE(?!SEM)/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /ZULU/ })).toBeNull();
  });

  it('a aba sem ninguém não some: diz "Ninguém nesta aba."', async () => {
    const { dialogo } = await abrirVaga({ ...SEM_CHAVE, aptos: [pessoa('zulu', 'ZULU', 2)] });
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(aba(dialogo, /^Externos\s*0$/)).toBeInTheDocument();
    await irPara(dialogo, /^Externos/);
    expect(within(dialogo).getByText('Ninguém nesta aba.')).toBeInTheDocument();
  });

  it('a busca vale para todos os grupos e respeita a chave', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    await userEvent.type(within(dialogo).getByLabelText('Buscar por nome ou matrícula'), 'dantas');
    // com a chave marcada, DANTAS (que não marcou) não aparece nem na busca; nenhuma aba tem ninguém com esse nome
    expect(within(dialogo).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
    expect(aba(dialogo, /^Da unidade\s*0$/)).toBeInTheDocument();
    // desmarcada, a busca acha o DANTAS, e só ele
    await userEvent.click(within(dialogo).getByRole('checkbox', { name: CHAVE }));
    expect(within(dialogo).getByRole('button', { name: /DANTAS/ })).toBeInTheDocument();
    expect(aba(dialogo, /^Da unidade\s*1$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Externos\s*0$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Acumulando\s*0$/)).toBeInTheDocument();
    expect(aba(dialogo, /^Em choque\s*0$/)).toBeInTheDocument();
    expect(nomes(dialogo).length).toBeGreaterThan(0);
  });

  it('escolher quem não marcou, com a chave desmarcada, manda a mesma alocação dos aptos (a API deixa passar só o voluntariado)', async () => {
    const { f, dialogo } = await abrirVaga(COM_CHAVE, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    await userEvent.click(within(dialogo).getByRole('button', { name: /DANTAS/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toEqual({ militarId: 'm-dantas', data: `${MES}-02`, turnoId: 't-jes', guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('"Acumular mesmo assim" acumula quem já está na faixa e não marcou o horário', async () => {
    const { f, dialogo } = await abrirVaga(COM_CHAVE, { 'POST /api/alocacoes/a-naomarcou/acumulos': { status: 201, corpo: ESCALA } });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    await irPara(dialogo, /^Acumulando/);
    await userEvent.click(within(dialogo).getByRole('button', { name: /ROXO/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/alocacoes/a-naomarcou/acumulos')).toEqual({ guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('o rodapé "Ficaram de fora" segue como antes, e não conta mais quem só não marcou o horário', async () => {
    const { dialogo } = await abrirVaga({ ...COM_CHAVE, fora: [{ motivo: 'Afastado', quantidade: 2 }] });
    expect(await within(dialogo).findByText('Ficaram de fora 2: 2 afastados')).toBeInTheDocument();
  });
});
