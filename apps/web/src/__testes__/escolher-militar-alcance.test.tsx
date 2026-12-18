import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.95: o "Escolher militar" mostra a sigla de quem é do alcance da competência Escalas. Dados fictícios: uma escala de um dia, uma vaga de Combatente na ABT.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [{
    data: `${MES}-02`, diaDaSemana: 3, feriado: null, obrigatoriasVazias: 1, metasAbaixo: [],
    faixas: [{
      inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-a', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }],
      guarnicoes: [{ guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, prioridade: 1, completa: false, faltam: ['Falta 1 Combatente'], funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }] }],
      semPosto: [], removidos: [],
    }],
  }],
  resumo: { preenchidas: 0, obrigatorias: 1, obrigatoriasVazias: 1 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};
const servicos = [{ servicoId: 's1', turnoId: 't-a', nome: 'Pronto' }];
const CANDIDATOS = {
  aptos: [
    { militarId: 'm-zulu', posto: 'SD', nomeGuerra: 'ZULU', matricula: '100002-2', equipe: 'Alfa', jornada: 'pronto', servicos },
    { militarId: 'm-alfa', posto: 'SD', nomeGuerra: 'ALFA', matricula: '100004-4', equipe: null, jornada: 'adm', unidade: 'DA', servicos },
  ],
  emChoque: [{ militarId: 'm-bravo', posto: 'SD', nomeGuerra: 'BRAVO', matricula: '100005-5', equipe: null, jornada: 'adm', unidade: 'DA', servicos: [{ servicoId: 's1', turnoId: 't-a', nome: 'Pronto', choque: { tipo: 'expediente', data: `${MES}-02`, podeResolver: false } }] }],
  fora: [], acumular: [],
};

async function abrirVaga() {
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: CANDIDATOS },
  });
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
  return screen.findByRole('dialog', { name: 'Escolher militar' });
}

describe('o "Escolher militar" com o efetivo do alcance', () => {
  it('mostra a unidade de quem é do alcance', async () => {
    const dialogo = await abrirVaga();
    const alfa = await within(dialogo).findByRole('button', { name: /ALFA/ });
    expect(within(alfa).getByText('DA')).toBeInTheDocument();
    // quem é da unidade aparece como antes
    expect(within(within(dialogo).getByRole('button', { name: /ZULU/ })).queryByText('DA')).toBeNull();
  });

  it('quem está em choque também mostra a unidade', async () => {
    const dialogo = await abrirVaga();
    await userEvent.click(await within(dialogo).findByRole('tab', { name: /^Em choque \(\d+\)$/ }));
    expect((await within(dialogo).findByText('BRAVO')).closest('li')).toHaveTextContent('DA');
    // 6.112: na placa do choque, a unidade tem a linha dela
    expect([...document.querySelectorAll('[data-placa] [data-linha]')].some((l) => l.textContent === 'DA' && l.classList.contains('basis-full'))).toBe(true);
  });
});
