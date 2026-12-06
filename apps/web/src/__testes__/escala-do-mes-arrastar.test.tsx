import type { CardDaGuarnicao, DiaDaEscala, EscalaDoMes, FaixaDoDia, LinhaEscala, OcupanteDaVaga } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.76, Task 4: o dar função na Escala do mês (a lista "Alocados sem função", as placas e os encaixes como alvos, a linha entre os turnos). Dados fictícios.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const MOVER = 'POST /api/alocacoes/movimentos';

const ocupante = (nome: string, extra: Partial<OcupanteDaVaga> = {}): OcupanteDaVaga => ({
  alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: true, cnh: ['D'], matricula: '100001-1',
  servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A', ...extra,
});
const card = (motorista: OcupanteDaVaga[], combatente: OcupanteDaVaga[]): CardDaGuarnicao => ({
  guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', prioridade: 1, completa: motorista.length > 0 && combatente.length > 0, faltam: [],
  funcoes: [
    { funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: 'D', ocupantes: motorista },
    { funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 2, cnhExigida: null, ocupantes: combatente },
  ],
});
const faixa = (noturna: boolean, c: CardDaGuarnicao, semPosto: OcupanteDaVaga[] = []): FaixaDoDia => ({
  inicio: noturna ? '20:00' : '08:00', fim: noturna ? '08:00' : '20:00', noturna,
  turnos: [{ turnoId: noturna ? 't-b' : 't-a', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: noturna ? 'B' : 'A' }], guarnicoes: [c], semPosto, removidos: [],
});
const dia = (n: number, faixas: FaixaDoDia[]): DiaDaEscala => ({ data: `${MES}-0${n}`, diaDaSemana: n % 7, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
const MOTOR = ocupante('MOTOR');
const COMB = ocupante('COMB', { cnh: [], motorista: false });
const SOLTO = ocupante('SOLTO');
const SEM_CNH = ocupante('FRACO', { cnh: ['B'] });
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [
    dia(1, [faixa(false, card([MOTOR], [COMB]), [SOLTO, SEM_CNH]), faixa(true, card([], []))]),
    dia(2, [faixa(false, card([MOTOR], []))]),
  ],
  resumo: { preenchidas: 2, obrigatorias: 4, obrigatoriasVazias: 2 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};

function api(escala: EscalaDoMes = ESCALA, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: escala },
    [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: MES } },
    ...extra,
  });
}
const diaN = (n: number) => screen.findByRole('region', { name: `Dia ${n}` });
const primeiraFaixa = async (n: number) => within((await diaN(n)).querySelector('[data-faixa]') as HTMLElement);

describe('dar função na Escala do mês (6.76)', () => {
  it('a lista se chama "Alocados sem função", com as placas de quem está no turno sem guarnição', async () => {
    api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    expect(faixa1.getByText('Alocados sem função')).toBeInTheDocument();
    expect(faixa1.queryByText('Sem guarnição')).toBeNull();
    expect(faixa1.getByRole('group', { name: /^SD SOLTO, sem função/ })).toBeInTheDocument();
  });

  it('arrastar (clicar e clicar) da lista para a vaga chama mover; o aviso diz para onde foi', async () => {
    const f = api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('group', { name: /^SD SOLTO/ }));
    // o motorista do ABT já tem ocupante (MOTOR, CNH D) e aceita troca; o combatente tem um encaixe livre
    const encaixe = faixa1.getByRole('button', { name: 'Escolher militar para Combatente de ABT' });
    expect(encaixe.closest('[data-alvo]')).toHaveAttribute('data-estado', 'cabe');
    await userEvent.click(encaixe);
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-SOLTO', de: null, para: { guarnicaoId: 'g-abt', funcaoId: 'f-comb' } }] });
    expect(await screen.findByText('SD SOLTO foi para Combatente da ABT.')).toBeInTheDocument();
    // o clique no encaixe com alguém pego solta: não abre o "Escolher militar"
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('placa da vaga para a lista: "Solte aqui para tirar a função. Ele continua no turno."', async () => {
    const f = api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('group', { name: /^SD COMB, Combatente da ABT/ }));
    expect(faixa1.getByText('Solte aqui para tirar a função. Ele continua no turno.')).toBeInTheDocument();
    await userEvent.click(faixa1.getByRole('group', { name: /^SD SOLTO/ }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-COMB', de: { guarnicaoId: 'g-abt', funcaoId: 'f-comb' }, para: null }] });
    expect(await screen.findByText('SD COMB saiu de Combatente da ABT e continua no turno, sem função.')).toBeInTheDocument();
  });

  it('quando a lista está vazia, pegar alguém de uma vaga mostra a área de soltar', async () => {
    api();
    abrir('/escala-do-mes');
    const d2 = within(await diaN(2));
    expect(d2.queryByText('Alocados sem função')).toBeNull();
    await userEvent.click(d2.getByRole('group', { name: /^SD MOTOR, Motorista da ABT/ }));
    expect(d2.getByText('Alocados sem função')).toBeInTheDocument();
    expect(d2.getByText('Solte aqui para tirar a função. Ele continua no turno.')).toBeInTheDocument();
  });

  it('a vaga de outra faixa do dia fica apagada com "Outro turno"', async () => {
    api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('group', { name: /^SD SOLTO/ }));
    const noturnas = (await diaN(1)).querySelectorAll('[data-faixa]')[1] as HTMLElement;
    const vazia = within(noturnas).getAllByRole('button', { name: /^Escolher militar para/ })[0]!;
    expect(vazia.closest('[data-alvo]')).toHaveAttribute('data-estado', 'nao');
    expect(vazia.closest('[data-alvo]')).toHaveAttribute('title', 'Outro turno');
  });

  it('a vaga de outro dia do mês fica apagada com "Outro dia": só se move dentro do mesmo dia', async () => {
    const f = api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('group', { name: /^SD SOLTO/ }));
    const d2 = within(await diaN(2));
    const vazia = d2.getAllByRole('button', { name: 'Escolher militar para Combatente de ABT' })[0]!;
    expect(vazia.closest('[data-alvo]')).toHaveAttribute('data-estado', 'nao');
    expect(vazia.closest('[data-alvo]')).toHaveAttribute('title', 'Outro dia');
    await userEvent.click(vazia);
    expect(chamadasA(f, MOVER)).toBe(0);
  });

  it('o militar sem a CNH da vaga a vê apagada ("Precisa de CNH D") e quem tem a CNH, acesa', async () => {
    api(ESCALA);
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    // o motorista do ABT está ocupado (MOTOR): é uma vaga de troca para quem tem CNH D; para o FRACO (CNH B) fica apagada
    await userEvent.click(faixa1.getByRole('group', { name: /^SD FRACO/ }));
    const motorista = faixa1.getByRole('group', { name: /^SD MOTOR/ }).closest('[data-alvo]')!;
    expect(motorista).toHaveAttribute('data-estado', 'nao');
    expect(motorista).toHaveAttribute('title', 'Precisa de CNH D');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(faixa1.getByRole('group', { name: /^SD SOLTO/ }));
    expect(faixa1.getByRole('group', { name: /^SD MOTOR/ }).closest('[data-alvo]')).toHaveAttribute('data-estado', 'troca');
  });

  it('sem alguém pego, o encaixe abre "Escolher militar"', async () => {
    api(ESCALA, { [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: { aptos: [], semVoluntariado: [], fora: [], acumular: [], emChoque: [] } } });
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
    expect(await screen.findByRole('dialog', { name: 'Escolher militar' })).toBeInTheDocument();
  });

  it('o menu da placa continua: "Remover do turno" na lista', async () => {
    api();
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    await userEvent.click(faixa1.getByRole('button', { name: 'Ações de SOLTO em Alocados sem função' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Remover do turno']);
    // abrir o menu não pega o militar
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('quem tem acúmulo não se pega, e a dica é a da 6.74', async () => {
    const acumulado = ocupante('DUPLO', { acumulaCom: ['Combatente ABT'] });
    api({ ...ESCALA, dias: [dia(1, [faixa(false, card([acumulado], [COMB]), [])])] });
    abrir('/escala-do-mes');
    const faixa1 = await primeiraFaixa(1);
    const placa = faixa1.getByText('DUPLO').closest('[data-parada]')!;
    expect(placa).toHaveAttribute('title', 'Tire o acúmulo antes de mudar de função.');
    await userEvent.click(faixa1.getByText('DUPLO'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  // 6.125 (escolha 4C): a linha tracejada entre os turnos (6.76) saiu; o cabeçalho de cada turno é uma faixa cinza (dia-da-escala-faixas.test.tsx)
  it('não há linha tracejada entre os turnos, com um turno ou com mais de um no dia', async () => {
    api();
    abrir('/escala-do-mes');
    const d1 = await diaN(1);
    const faixas = Array.from(d1.querySelectorAll('[data-faixa]')) as HTMLElement[];
    expect(faixas.length).toBeGreaterThan(1);
    for (const f of faixas) expect(f.className).not.toMatch(/border-dashed|border-encaixe/);
    const d2 = await diaN(2);
    expect((d2.querySelector('[data-faixa]') as HTMLElement).className).not.toMatch(/border-dashed/);
    expect(d1.querySelectorAll('[data-cabecalho-do-turno]')).toHaveLength(faixas.length);
  });
});
