import type { LinhaEscala } from 'contratos';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_DO_MES, lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.89, Task 6: a Grade, a Escala do mês e o Efetivo por dia lembram o último mês (só no navegador). `?mes=` no endereço vence sempre. Dados fictícios.
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const VAZIA = { mes: '2026-10', dias: [], grupos: [] };
const chamadas = (f: ReturnType<typeof simularApi>, trecho: string) => f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes(trecho));

describe('lib/mes-de-trabalho', () => {
  it('guarda e devolve o mês; sem nada ou com formato inválido, null', () => {
    expect(mesLembrado()).toBeNull();
    lembrarMes('2026-10');
    expect(mesLembrado()).toBe('2026-10');
    for (const ruim of ['lixo', '2026-13', '2026-00', '1899-12', '2026-1', '26-10', '', '2026-10-01']) {
      localStorage.setItem(CHAVE_DO_MES, ruim);
      expect(mesLembrado(), ruim).toBeNull();
    }
  });

  it('sem acesso ao armazenamento do navegador, não quebra', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(mesLembrado()).toBeNull();
    expect(() => lembrarMes('2026-10')).not.toThrow();
  });
});

describe('as telas lembram o mês (6.89)', () => {
  it('a Grade abre no último mês escolhido', async () => {
    lembrarMes('2026-10');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-10': { status: 200, corpo: VAZIA } });
    abrir('/grade');
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-10')).toBe(1));
    expect(chamadas(f, `/grade/${mesAtual()}`).length).toBe(mesAtual() === '2026-10' ? 1 : 0);
  });

  it('escolher outro mês na Grade o lembra', async () => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-10': { status: 200, corpo: VAZIA }, 'GET /api/unidades/u-1sb/grade/2026-11': { status: 200, corpo: { ...VAZIA, mes: '2026-11' } } });
    lembrarMes('2026-10');
    abrir('/grade');
    await userEvent.click(await screen.findByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-11')).toBe(1));
    expect(mesLembrado()).toBe('2026-11');
  });

  it('a Escala do mês abre no mês que a Grade lembrou', async () => {
    lembrarMes('2027-02');
    const lista: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: lista } });
    abrir('/escala-do-mes');
    await waitFor(() => expect(chamadas(f, '/api/escalas/e1/mes/2027-02').length).toBeGreaterThan(0));
  });

  it('o Efetivo por dia abre num dia do mês lembrado: o último dia visto se é do mês; senão o dia 1', async () => {
    const dia = (d: string) => `GET /api/unidades/u-1sb/efetivo-do-dia/${d}`;
    const rotas = (d: string) => ({ '/api/eu': { status: 200 as const, corpo: EU_EXEMPLO }, [dia(d)]: { status: 200 as const, corpo: {} } });
    // o último dia visto é do mês lembrado: vale ele
    lembrarMes('2026-10');
    localStorage.setItem('efetivo-por-dia:ultimo-dia', '2026-10-20');
    let f = simularApi(rotas('2026-10-20'));
    abrir('/efetivo-por-dia');
    await waitFor(() => expect(chamadas(f, '/efetivo-do-dia/2026-10-20').length).toBeGreaterThan(0));
  });

  it('o Efetivo por dia: o último dia visto de outro mês cede ao dia 1 do mês lembrado', async () => {
    lembrarMes('2026-10');
    localStorage.setItem('efetivo-por-dia:ultimo-dia', '2026-12-15');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/efetivo-por-dia');
    await waitFor(() => expect(chamadas(f, '/efetivo-do-dia/2026-10-01').length).toBeGreaterThan(0));
    expect(chamadas(f, '/efetivo-do-dia/2026-12-15')).toHaveLength(0);
  });

  it('o Efetivo por dia: se o mês lembrado é o atual, abre em hoje', async () => {
    lembrarMes(mesAtual());
    localStorage.setItem('efetivo-por-dia:ultimo-dia', `${mesAtual() === '2026-01' ? '2025' : '2020'}-01-05`);
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/efetivo-por-dia');
    const hojeStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(new Date());
    await waitFor(() => expect(chamadas(f, `/efetivo-do-dia/${hojeStr}`).length).toBeGreaterThan(0));
  });

  it('trocar de dia no Efetivo por dia lembra também o mês; só abrir a tela, não', async () => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/efetivo-por-dia?data=2026-09-30');
    await waitFor(() => expect(chamadas(f, '/efetivo-do-dia/2026-09-30').length).toBeGreaterThan(0));
    expect(mesLembrado()).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Dia seguinte' }));
    await waitFor(() => expect(mesLembrado()).toBe('2026-10'));
  });

  it('outra aba que grave outro mês não muda o mês da Grade aberta', async () => {
    lembrarMes('2026-10');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-10': { status: 200, corpo: VAZIA } });
    abrir('/grade');
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-10')).toBe(1));
    // a outra aba grava janeiro; esta tela segue em outubro mesmo ao se redesenhar
    lembrarMes('2027-01');
    await userEvent.click(await screen.findByRole('button', { name: 'Expandir grade' }).catch(() => document.body));
    await new Promise((r) => setTimeout(r, 50));
    expect(chamadas(f, '/grade/2027-01')).toHaveLength(0);
  });

  it('?mes= no endereço vence o lembrado', async () => {
    lembrarMes('2026-10');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: { ...VAZIA, mes: '2026-12' } } });
    abrir('/grade?mes=2026-12');
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-12')).toBe(1));
    expect(chamadas(f, '/grade/2026-10')).toHaveLength(0);
    // o endereço não apaga o que a pessoa escolheu: o lembrado continua o mesmo até ela trocar de mês
    expect(mesLembrado()).toBe('2026-10');
  });

  it('mês lembrado inválido abre no mês atual', async () => {
    localStorage.setItem(CHAVE_DO_MES, '2026-99');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/grade/${mesAtual()}`]: { status: 200, corpo: { ...VAZIA, mes: mesAtual() } } });
    abrir('/grade');
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/grade/${mesAtual()}`)).toBe(1));
  });
});
