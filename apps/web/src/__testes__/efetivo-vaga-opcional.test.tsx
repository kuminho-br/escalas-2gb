import type { AlocacaoNoTrecho, EfetivoDoDia, GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.134 (item 154): a "Vaga opcional" tracejada, do mínimo ao máximo, e (item 138) a linha fina "solte aqui para pôr mais um" da função sem limite, no Efetivo por dia. Dados fictícios.
const DIA = '2026-12-07';
const EXP = { id: 's-exp', nome: 'Expediente', cor: '#8A94A1' };
const OPCOES = [{ escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '17:00' }];
const aloc = (alocacaoId: string): AlocacaoNoTrecho => ({ alocacaoId, escalaId: 'e-ord', acumuloId: null, inicio: '08:00', fim: '17:00', acumulaCom: [] });
const ocupado = (nomeGuerra: string): TrechoNoEfetivo => ({
  inicio: 480, fim: 1020, opcoes: [],
  ocupante: { militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', servico: EXP, motorista: false, cnh: [], acumulo: false, alocacoes: [aloc(`a-${nomeGuerra}`)] },
});
const opcional = (tipo: 'vaga' | 'linha'): TrechoNoEfetivo => ({ inicio: 480, fim: 1020, ocupante: null, opcoes: OPCOES, opcional: tipo });
const guarnicao = (g: Partial<GuarnicaoNoEfetivo>): GuarnicaoNoEfetivo => ({ guarnicaoId: 'g-exp', nome: 'Expediente', viatura: null, ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '17:00' }], faltas: [], funcoes: [], alocados: 3, ...g });
const efetivo = (g: GuarnicaoNoEfetivo): EfetivoDoDia => ({ data: DIA, meta: { origem: 'dia', total: 1, ativadas: 1 }, guarnicoes: [g], desativadas: [], cotas: [], semEscala: [], semFuncao: [] });
const CANDIDATOS = {
  aptos: [{ militarId: 'm-zulu', posto: 'SD', nomeGuerra: 'ZULU', matricula: '100099-9', equipe: null, jornada: 'pronto', servicos: [{ servicoId: 's-exp', turnoId: 't-a', nome: 'Expediente' }] }],
  emChoque: [], fora: [], acumular: [],
};
const ESCALA_VAZIA = { escalaId: 'e-ord', nome: 'Ordinário', mes: '2026-12', dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 } };
function api(e: EfetivoDoDia, eu = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: e },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    'GET /api/escalas/e-ord/mes/2026-12/candidatos': { status: 200, corpo: CANDIDATOS },
    'POST /api/escalas/e-ord/alocacoes': { status: 201, corpo: ESCALA_VAZIA },
  });
}
// o Resgate: auxiliar de 2 a 4, com dois ocupados e duas vagas opcionais
const comOpcionais = efetivo(guarnicao({ funcoes: [{ funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 2, cnhExigida: null, linhas: [[ocupado('ALFA')], [ocupado('BRAVO')], [opcional('vaga')], [opcional('vaga')]] }] }));
// o Expediente: chefe fixo e auxiliares sem limite (três ocupados e a linha fina)
const semLimite = efetivo(guarnicao({
  funcoes: [
    { funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, cnhExigida: null, linhas: [[ocupado('FALCAO')]] },
    { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, semLimite: true, linhas: [[ocupado('ALFA')], [ocupado('BRAVO')], [ocupado('CHARLIE')], [opcional('linha')]] },
  ],
}));
afterEach(() => window.localStorage.clear());

describe('a vaga opcional no Efetivo por dia (6.134, item 154)', () => {
  it('a vaga opcional vem tracejada e escrita "Vaga opcional", e a guarnição segue sem "Falta"', async () => {
    api(comOpcionais);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    const vagas = within(card).getAllByRole('button', { name: 'Auxiliar: vaga opcional 8h às 17h' });
    expect(vagas).toHaveLength(2);
    for (const v of vagas) {
      expect(v).toHaveTextContent('Vaga opcional');
      // tracejada de 1 px `encaixe` e sem a marca de obrigatória (a de pendência é só da falta)
      expect(v).toHaveClass('border-dashed', 'border-encaixe');
      expect(v).not.toHaveAttribute('data-obrigatoria');
      expect(v).toHaveAttribute('data-opcional');
    }
    expect(within(card).queryByText(/Falta/)).toBeNull();
    expect(within(card).getByText('ativada')).toBeInTheDocument();
  });

  it('a vaga opcional aceita soltar e clicar, como a vaga comum', async () => {
    const f = api(comOpcionais);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    const [primeira] = within(card).getAllByRole('button', { name: 'Auxiliar: vaga opcional 8h às 17h' });
    // alvo de soltar: o mesmo do dar função das vagas
    expect(primeira!.closest('[data-alvo]')).not.toBeNull();
    await userEvent.click(primeira!);
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: /ZULU/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-ord/alocacoes')).toEqual({ militarId: 'm-zulu', data: DIA, turnoId: 't-a', guarnicaoId: 'g-exp', funcaoId: 'f-aux' }));
    expect(chamadasA(f, 'POST /api/escalas/e-ord/alocacoes')).toBe(1);
  });

  it('numa unidade só de consulta a vaga opcional é só para ver: sem botão', async () => {
    api(comOpcionais, { ...EU_EXEMPLO, unidadesSoConsulta: EU_EXEMPLO.unidades });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    const vagas = within(card).getAllByRole('group', { name: 'Auxiliar: vaga opcional 8h às 17h' });
    expect(vagas).toHaveLength(2);
    expect(within(card).queryByRole('button', { name: /vaga opcional/ })).toBeNull();
  });
});

describe('a função sem limite no Efetivo por dia (6.134, item 138)', () => {
  it('a função sem limite tem uma linha "solte aqui para pôr mais um", fina, depois de uma linha por militar', async () => {
    api(semLimite);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    const linha = within(card).getByRole('button', { name: 'Auxiliar: solte aqui para pôr mais um' });
    expect(linha).toHaveTextContent('solte aqui para pôr mais um');
    expect(linha).not.toHaveAttribute('data-obrigatoria');
    expect(linha.closest('[data-alvo]')).not.toBeNull();
    // fina: a linha da régua dela é mais baixa que a das placas (min-h-8 e não min-h-16)
    expect(linha.closest('[data-linha-da-regua]')).toHaveClass('min-h-8');
    expect(within(card).getByText('CHARLIE').closest('[data-linha-da-regua]')).toHaveClass('min-h-16');
  });

  it('o rótulo da função diz quantos militares ela tem; a de máximo fixo não diz', async () => {
    api(semLimite);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    expect(within(card).getByText('3 militares')).toBeInTheDocument();
    expect(within(card).queryByText(/^1 militar$/)).toBeNull();
  });

  it('clicar na linha fina escolhe o militar para a função', async () => {
    const f = api(semLimite);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Auxiliar: solte aqui para pôr mais um' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher militar' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: /ZULU/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-ord/alocacoes')).toMatchObject({ militarId: 'm-zulu', guarnicaoId: 'g-exp', funcaoId: 'f-aux' }));
  });
});

// 6.133 + 6.134, depois da mesclagem: a faixa vazia "Ninguém veio do dia N nesta função" é da função sem ninguém de ontem; a vaga opcional e a linha fina são lugares a mais e não a levam
describe('a madrugada e as vagas opcionais juntas (6.133 e 6.134)', () => {
  const ONTEM = '2026-12-06';
  const deOntem = (nomeGuerra: string): TrechoNoEfetivo => ({
    inicio: 0, fim: 480, opcoes: [],
    ocupante: { militarId: `m-${nomeGuerra}`, posto: '2º SGT', nomeGuerra, matricula: '102330-1', servico: EXP, motorista: false, cnh: [], acumulo: false, alocacoes: [{ ...aloc(`o-${nomeGuerra}`), inicio: '00:00', fim: '08:00', vemDoDia: ONTEM }] },
  });
  const comMadrugada = efetivo(guarnicao({
    funcoes: [
      { funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, cnhExigida: null, linhas: [[deOntem('VIEIRA'), ocupado('TEIXEIRA')]] },
      { funcaoId: 'f-aux', funcao: 'Auxiliar', minimo: 1, cnhExigida: null, linhas: [[ocupado('ALFA')], [opcional('vaga')], [opcional('vaga')]] },
      { funcaoId: 'f-apoio', funcao: 'Apoio', minimo: 1, cnhExigida: null, semLimite: true, linhas: [[ocupado('BRAVO')], [opcional('linha')]] },
    ],
  }));

  it('a faixa vazia só aparece na linha de quem ocupa a função sem ninguém de ontem, nunca nas linhas só de opcional nem na linha fina', async () => {
    api(comMadrugada);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    const linhasDe = (nome: string) => {
      const botao = within(card).getAllByRole('button').find((b) => b.getAttribute('aria-label')?.startsWith(`${nome}: `) && b.hasAttribute('data-opcional'));
      return botao?.closest('[data-linha-da-regua]') as HTMLElement | undefined;
    };
    // o Chefe tem gente de ontem: nenhuma faixa vazia; a Auxiliar e o Apoio têm, uma cada, na linha de quem ocupa
    const faixas = [...card.querySelectorAll('[data-ninguem-de-ontem]')];
    expect(faixas).toHaveLength(2);
    expect(faixas.every((f) => f.closest('[data-linha-da-regua]')!.querySelector('[data-placa]') !== null)).toBe(true);
    // as linhas só de opcional (a vaga opcional e a linha fina) não levam a faixa
    for (const nome of ['Auxiliar', 'Apoio']) expect(linhasDe(nome)!.querySelector('[data-ninguem-de-ontem]')).toBeNull();
    expect(card.querySelectorAll('[data-linha-da-regua] [data-opcional]')).toHaveLength(3);
  });

  it('o pontilhado do começo do serviço de hoje corta todas as linhas do cartão, as de opcional também, e o rótulo da madrugada continua', async () => {
    api(comMadrugada);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    expect(within(card).getByText('do dia 6, até 8h')).toBeInTheDocument();
    expect(card.querySelectorAll('[data-linha-da-regua]')).toHaveLength(6);
    expect(card.querySelectorAll('[data-comeca-hoje]')).toHaveLength(6);
  });

  it('a conta "N militares" da função sem limite não conta quem vem de ontem', async () => {
    api(efetivo(guarnicao({ funcoes: [{ funcaoId: 'f-apoio', funcao: 'Apoio', minimo: 1, cnhExigida: null, semLimite: true, linhas: [[deOntem('VIEIRA'), ocupado('TEIXEIRA')], [ocupado('BRAVO')], [opcional('linha')]] }] })));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    expect(within(card).getByText('2 militares')).toBeInTheDocument();
  });
});

// 6.185: a API passa a mandar a vaga opcional na mesma linha de quem está na função (horários separados)
describe('a linha mista, com quem ocupa e a vaga opcional no buraco (6.185)', () => {
  const trecho = (t: TrechoNoEfetivo, inicio: number, fim: number): TrechoNoEfetivo => ({ ...t, inicio, fim });
  const misto = efetivo(guarnicao({
    horarios: [{ inicio: '08:00', fim: '20:00' }],
    funcoes: [{ funcaoId: 'f-mot', funcao: 'Motorista', minimo: 0, cnhExigida: null, linhas: [[trecho(ocupado('ALFA'), 480, 720), trecho(opcional('vaga'), 720, 840), trecho(ocupado('BRAVO'), 840, 1080), trecho(opcional('vaga'), 1080, 1200)]] }],
  }));
  const linhaDe = (el: HTMLElement) => el.closest('[data-linha-da-regua]');

  it('a vaga opcional aparece na mesma linha do militar, e não numa linha abaixo; a linha tem a altura da placa', async () => {
    api(misto);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    expect(card.querySelectorAll('[data-linha-da-regua]')).toHaveLength(1);
    const linha = card.querySelector('[data-linha-da-regua]')!;
    expect(linha.querySelectorAll('[data-placa]')).toHaveLength(2);
    expect(linha.querySelectorAll('[data-opcional]')).toHaveLength(2);
    expect(linha).toHaveClass('min-h-16');
    for (const v of within(card).getAllByRole('button', { name: /^Motorista: vaga opcional/ })) expect(linhaDe(v)).toBe(linha);
  });

  it('a unidade só de consulta continua vendo a linha mista (o filtro tira só a linha toda fina)', async () => {
    api(misto, { ...EU_EXEMPLO, papeis: [], unidadesSoConsulta: EU_EXEMPLO.unidades });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const card = await screen.findByRole('region', { name: 'Expediente' });
    expect(card.querySelectorAll('[data-linha-da-regua]')).toHaveLength(1);
    expect(card.querySelectorAll('[data-linha-da-regua] [data-placa]')).toHaveLength(2);
    // de consulta: nada se clica, e a vaga opcional continua desenhada na linha
    expect(within(card).queryAllByRole('button')).toHaveLength(0);
    expect(card.querySelectorAll('[data-linha-da-regua] [data-opcional]')).toHaveLength(2);
  });
});
