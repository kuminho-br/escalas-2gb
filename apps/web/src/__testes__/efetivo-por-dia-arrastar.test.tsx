import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, SemFuncaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MAX_MOVIMENTOS } from 'contratos';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.76, Task 5: o dar função no Efetivo por dia (a faixa "Alocados sem função", as vagas e os trechos como alvos). Dia fictício 3/12/2026.
const DIA = '2026-12-03';
const MOVER = 'POST /api/alocacoes/movimentos';
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
const aloc = (alocacaoId: string, inicio: string, fim: string, extra: Partial<AlocacaoNoTrecho> = {}): AlocacaoNoTrecho => ({ alocacaoId, escalaId: 'e1', acumuloId: null, inicio, fim, acumulaCom: [], ...extra });
const ocupado = (nome: string, inicio: number, fim: number, alocacoes: AlocacaoNoTrecho[], cnh: string[] = ['D']): TrechoNoEfetivo => ({
  inicio, fim, opcoes: [], ocupante: { militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', servico: PRONTO, motorista: true, cnh: cnh as never, acumulo: false, alocacoes },
});
const vaga = (inicio: number, fim: number, faixa: [string, string]): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes: [{ escalaId: 'e1', escala: 'Ordinário', inicio: faixa[0], fim: faixa[1] }] });
const ABT: GuarnicaoNoEfetivo = {
  guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '08:00' }], faltas: [], alocados: 3,
  funcoes: [
    { funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, cnhExigida: null, linhas: [[vaga(480, 1200, ['08:00', '20:00'])]] },
    { funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, cnhExigida: 'C', linhas: [[ocupado('MOTOR', 480, 1200, [aloc('a-MOTOR', '08:00', '20:00')]), vaga(1200, 1920, ['20:00', '08:00'])]] },
    { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[ocupado('DUPLO', 480, 1920, [aloc('a-D1', '08:00', '20:00'), aloc('a-D2', '20:00', '08:00')])]] },
  ],
};
const SOLTO: SemFuncaoNoEfetivo['militares'][number] = { alocacaoId: 'a-SOLTO', militarId: 'm-SOLTO', posto: 'SD', nomeGuerra: 'SOLTO', servico: PRONTO, motorista: true, cnh: ['D'] };
const NOITE: SemFuncaoNoEfetivo['militares'][number] = { alocacaoId: 'a-NOITE', militarId: 'm-NOITE', posto: 'CB', nomeGuerra: 'NOITE', servico: PRONTO, motorista: false, cnh: [] };
const SEM_FUNCAO: SemFuncaoNoEfetivo[] = [
  { escalaId: 'e1', escala: 'Ordinário', inicio: '08:00', fim: '20:00', militares: [SOLTO] },
  { escalaId: 'e1', escala: 'Ordinário', inicio: '20:00', fim: '08:00', militares: [NOITE] },
];
const EFETIVO = (semFuncao: SemFuncaoNoEfetivo[] = SEM_FUNCAO): EfetivoDoDia => ({ data: DIA, meta: { origem: 'padrao', total: 1, ativadas: 1 }, guarnicoes: [ABT], desativadas: [], cotas: [], semEscala: [], semFuncao });

function api(efetivo: EfetivoDoDia = EFETIVO(), extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: '2026-12' } },
    ...extra,
  });
}
const faixaDosSemFuncao = () => screen.findByRole('region', { name: 'Alocados sem função' });
const cartao = () => screen.findByRole('region', { name: 'ABT' });
const placa = (nome: string) => screen.getByRole('group', { name: new RegExp(`^SD ${nome}|^CB ${nome}`) });

describe('a faixa "Alocados sem função"', () => {
  it('mostra quem está sem função, por turno, com o horário, o serviço e a CNH', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const faixa = within(await faixaDosSemFuncao());
    expect(faixa.getByText('08h–20h')).toBeInTheDocument();
    expect(faixa.getByText('20h–08h')).toBeInTheDocument();
    expect(faixa.getByText('SOLTO')).toBeInTheDocument();
    expect(faixa.getByText('CNH D')).toBeInTheDocument();
    // quem não tem CNH não leva a etiqueta
    expect(within(placa('NOITE')).queryByText(/^CNH/)).toBeNull();
  });

  it('ao receber função, ele sai da faixa; vazia, a faixa some', async () => {
    const sozinho = EFETIVO([SEM_FUNCAO[0]!]);
    const depois = EFETIVO([]);
    let moveu = false;
    const f = api(sozinho);
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (url.includes('/api/alocacoes/movimentos')) moveu = true;
      if (url.includes('/efetivo-do-dia/') && moveu) return new Response(JSON.stringify(depois), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('SOLTO'));
    // o Chefe 08h–20h está vago e não exige CNH
    const chefe = within(await cartao()).getByRole('button', { name: /^Chefe: vaga/ });
    await userEvent.click(chefe);
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-SOLTO', de: null, para: { guarnicaoId: 'g-abt', funcaoId: 'f-chefe' } }] });
    expect(await screen.findByText('SD SOLTO foi para Chefe da ABT.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Alocados sem função' })).toBeNull());
  });

  it('a vaga de outro turno fica apagada, com o motivo', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('SOLTO'));
    const noturna = within(await cartao()).getByRole('button', { name: /^Motorista: vaga 20h–08h/ });
    expect(noturna.closest('[data-alvo]')).toHaveAttribute('data-estado', 'nao');
    expect(noturna.closest('[data-alvo]')).toHaveAttribute('title', 'Outro turno');
    // a do mesmo turno acende
    expect(within(await cartao()).getByRole('button', { name: /^Chefe: vaga/ }).closest('[data-alvo]')).toHaveAttribute('data-estado', 'cabe');
  });

  it('com a faixa vazia, pegar alguém de uma vaga mostra a área de soltar, e soltar tira a função', async () => {
    const f = api(EFETIVO([]));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await cartao();
    expect(screen.queryByRole('region', { name: 'Alocados sem função' })).toBeNull();
    await userEvent.click(placa('MOTOR'));
    const faixa = within(await faixaDosSemFuncao());
    expect(faixa.getByText('Solte aqui para tirar a função. Ele continua no turno.')).toBeInTheDocument();
    await userEvent.click(faixa.getByText('Solte aqui para tirar a função. Ele continua no turno.'));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-MOTOR', de: { guarnicaoId: 'g-abt', funcaoId: 'f-mot' }, para: null }] });
  });

  // 6.106: o grupo que vem de ontem pode ter a mesma escala e a mesma faixa de um turno de hoje (00h–08h)
  it('o grupo que vem de ontem não recebe ninguém: quem é pego num turno de hoje na mesma faixa tem a área de soltar dele', async () => {
    const deHoje: GuarnicaoNoEfetivo = { ...ABT, horarios: [{ inicio: '00:00', fim: '08:00' }], funcoes: [{ funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, cnhExigida: null, linhas: [[ocupado('MOTOR', 0, 480, [aloc('a-MOTOR', '00:00', '08:00')])]] }] };
    const f = api({ ...EFETIVO([{ escalaId: 'e1', escala: 'Ordinário', inicio: '00:00', fim: '08:00', militares: [{ ...NOITE, vemDoDia: '2026-12-02' }] }]), guarnicoes: [deHoje] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await cartao();
    await userEvent.click(placa('MOTOR'));
    const faixa = within(await faixaDosSemFuncao());
    await userEvent.click(faixa.getByText('Solte aqui para tirar a função. Ele continua no turno.'));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-MOTOR', de: { guarnicaoId: 'g-abt', funcaoId: 'f-mot' }, para: null }] });
  });
});

describe('os trechos', () => {
  // 6.97: o trecho de quem emenda dois turnos pode voltar para "Alocados sem função" (só tira a função dos dois turnos); em vaga, continua apagado com a dica de sempre
  it('o trecho que emenda se pega e só acende "Alocados sem função"', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('DUPLO'));
    // as vagas ficam apagadas, com a dica de hoje
    const motorista = within(await cartao()).getByRole('button', { name: /^Motorista: vaga 20h–08h/ });
    expect(motorista.closest('[data-alvo]')).toHaveAttribute('data-estado', 'nao');
    expect(motorista.closest('[data-alvo]')).toHaveAttribute('title', 'Mude pela Escala do mês: ele emenda mais de um turno nesta função.');
    expect(within(await cartao()).getByRole('button', { name: /^Chefe: vaga/ }).closest('[data-alvo]')).toHaveAttribute('data-estado', 'nao');
    // os dois grupos da faixa dos turnos dele acendem
    const grupos = within(await faixaDosSemFuncao()).getAllByText('Solte aqui para tirar a função dos dois turnos. Ele continua nos turnos.');
    expect(grupos).toHaveLength(2);
  });

  it('solto, ele fica sem função nos dois turnos numa operação só; o Desfazer devolve os dois à vaga', async () => {
    const f = api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('DUPLO'));
    const de = { guarnicaoId: 'g-abt', funcaoId: 'f-aux' };
    await userEvent.click(within(await faixaDosSemFuncao()).getAllByText('Solte aqui para tirar a função dos dois turnos. Ele continua nos turnos.')[0]!);
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-D1', de, para: null }, { alocacaoId: 'a-D2', de, para: null }] });
    expect(await screen.findByText('SD DUPLO saiu de Auxiliar da ABT e continua nos turnos, sem função.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(2));
    expect(corpoEnviado(f, MOVER)).toEqual({ movimentos: [{ alocacaoId: 'a-D1', de: null, para: de }, { alocacaoId: 'a-D2', de: null, para: de }] });
  });

  it('o trecho que emenda com acúmulo continua parado, com a dica do acúmulo', async () => {
    const comAcumulo: GuarnicaoNoEfetivo = {
      ...ABT,
      funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[ocupado('DUPLO', 480, 1920, [aloc('a-D1', '08:00', '20:00'), aloc('a-D2', '20:00', '08:00', { acumulaCom: ['Chefe ABT'] })])]] }],
    };
    api({ ...EFETIVO(), guarnicoes: [comAcumulo] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const parado = within(await cartao()).getByText('DUPLO').closest('[data-parada]')!;
    expect(parado).toHaveAttribute('title', 'Tire o acúmulo antes de mudar de função.');
  });

  // 6.99: a frase diz o número de turnos; o trecho com mais alocações do que a API aceita num pedido não se pega, e a dica diz por quê
  const comAlocacoes = (n: number): GuarnicaoNoEfetivo => ({
    ...ABT,
    funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[ocupado('DUPLO', 480, 1920, Array.from({ length: n }, (_, i) => aloc(`a-D${i + 1}`, `${String(8 + i * 4).padStart(2, '0')}:00`, `${String(12 + i * 4).padStart(2, '0')}:00`)))]] }],
  });

  it('o trecho de três turnos diz "dos 3 turnos"', async () => {
    api({ ...EFETIVO([]), guarnicoes: [comAlocacoes(3)] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(within(await cartao()).getByText('DUPLO'));
    expect(await screen.findByRole('status')).toHaveTextContent('Para tirar a função de SD DUPLO dos 3 turnos, escolha "Alocados sem função".');
    expect((await screen.findAllByText('Solte aqui para tirar a função dos 3 turnos. Ele continua nos turnos.')).length).toBeGreaterThan(0);
  });

  it('o trecho com cinco alocações não se pega e mostra a dica', async () => {
    api({ ...EFETIVO([]), guarnicoes: [comAlocacoes(5)] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const parado = within(await cartao()).getByText('DUPLO').closest('[data-parada]')!;
    expect(parado).toHaveAttribute('title', 'Este trecho tem turnos demais para mover de uma vez. Mova um turno por vez.');
    // quatro ainda se pega
    expect(MAX_MOVIMENTOS).toBe(4);
  });

  it('o trecho com acúmulo não se pega: a dica é a da 6.74', async () => {
    const comAcumulo: GuarnicaoNoEfetivo = {
      ...ABT,
      funcoes: [{ funcaoId: 'f-mot', funcao: 'Motorista', minimo: 1, cnhExigida: 'C', linhas: [[ocupado('MOTOR', 480, 1200, [aloc('a-MOTOR', '08:00', '20:00', { acumulaCom: ['Chefe ABT'] })])]] }],
    };
    api({ ...EFETIVO(), guarnicoes: [comAcumulo] });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const parado = within(await cartao()).getByText('MOTOR').closest('[data-parada]')!;
    expect(parado).toHaveAttribute('title', 'Tire o acúmulo antes de mudar de função.');
  });

  it('soltar em vaga ocupada pergunta a troca', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('SOLTO'));
    await userEvent.click(placa('MOTOR'));
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar os dois?' });
    expect(dialogo).toHaveTextContent('SD SOLTO vai para Motorista da ABT.');
    expect(dialogo).toHaveTextContent('SD MOTOR fica sem função, no mesmo turno.');
  });

  it('sem ninguém pego, a vaga vazia segue o caminho de sempre: abre a escolha de militar', async () => {
    api(EFETIVO(), { [`GET /api/escalas/e1/mes/2026-12/candidatos`]: { status: 200, corpo: { aptos: [], semVoluntariado: [], fora: [], acumular: [], emChoque: [] } } });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await within(await cartao()).findByRole('button', { name: /^Chefe: vaga/ }));
    expect(await screen.findByRole('dialog', { name: 'Escolher militar' })).toBeInTheDocument();
  });

  it('o trecho que se pega continua com as alocações: "Ver alocações" na barra abre o painel de antes', async () => {
    api();
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixaDosSemFuncao();
    await userEvent.click(placa('MOTOR'));
    await userEvent.click(screen.getByRole('button', { name: 'Ver alocações' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
