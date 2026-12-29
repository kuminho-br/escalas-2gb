import type { LinhaEscala } from 'contratos';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_DO_MES, escalaLembrada, lembrarEscala, lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';
import { apiDaMinhaEscala } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

// 6.89, Task 6: a Grade, a Escala do mês e o Efetivo por dia lembram o último mês (só no navegador). `?mes=` no endereço vence sempre. Dados fictícios.
// 6.146: o mês lembrado vale até 2 meses do atual, e a Escala do mês lembra também a escala. "Hoje" fixo em dezembro de 2026: valem 2026-10 a 2027-02.
fixarHoje('2026-12-09');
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

  it('mês lembrado a 3 meses para trás ou para a frente é ignorado; a 2 meses vale (item 70)', () => {
    // hoje = 2026-12: valem de 2026-10 a 2027-02
    for (const [lembrado, vale] of [['2026-09', false], ['2026-10', true], ['2026-12', true], ['2027-02', true], ['2027-03', false], ['2025-12', false]] as const) {
      lembrarMes(lembrado);
      expect(mesLembrado('2026-12'), lembrado).toBe(vale ? lembrado : null);
    }
    // sem o argumento, "hoje" é o mês atual do relógio (fixado em 2026-12): o lembrado fora do prazo não é apagado, só ignorado
    lembrarMes('2026-09');
    expect(mesLembrado()).toBeNull();
    expect(localStorage.getItem(CHAVE_DO_MES)).toBe('2026-09');
  });

  it('a escala lembrada é por unidade, guarda e devolve; sem nada, null', () => {
    expect(escalaLembrada('u-1sb')).toBeNull();
    lembrarEscala('u-1sb', 'e-2');
    lembrarEscala('u-outra', 'e-9');
    expect(escalaLembrada('u-1sb')).toBe('e-2');
    expect(escalaLembrada('u-outra')).toBe('e-9');
    expect(localStorage.getItem('escala-de-trabalho:u-1sb')).toBe('e-2');
    localStorage.setItem('escala-de-trabalho:u-1sb', '');
    expect(escalaLembrada('u-1sb')).toBeNull();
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
    expect(escalaLembrada('u-1sb')).toBeNull();
    expect(() => lembrarEscala('u-1sb', 'e-1')).not.toThrow();
  });
});

describe('as telas ignoram o mês lembrado de mais de 2 meses (item 70)', () => {
  it('Review Focus 3: lembrado de 2026-09 com o mês atual 2026-12, a Grade abre em 2026-12 (o de 2026-10 vale: testado acima)', async () => {
    lembrarMes('2026-09');
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: { ...VAZIA, mes: '2026-12' } } });
    abrir('/grade');
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/grade/2026-12')).toBe(1));
    expect(chamadas(f, '/grade/2026-09')).toHaveLength(0);
  });
});

describe('a Escala do mês lembra a escala (item 70)', () => {
  const lista = (extra: Partial<LinhaEscala>[] = []): LinhaEscala[] => [
    { id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' },
    { id: 'e2', nome: 'Auxiliar', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: false, distribuicao: 'pre_escala' },
    ...extra.map((x, i) => ({ id: `x${i}`, nome: `Extra ${i}`, ativa: true, servicos: ['JES'], montaBlocosVoluntariado: false, distribuicao: 'pre_escala' as const, ...x })),
  ];
  const mes = mesAtual();
  const abrirCom = (escalas: LinhaEscala[], endereco = '/escala-do-mes') => {
    const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: escalas } });
    abrir(endereco);
    return f;
  };

  it('a Escala do mês abre na última escala aberta nesta unidade', async () => {
    lembrarEscala('u-1sb', 'e2');
    const f = abrirCom(lista());
    await waitFor(() => expect(chamadas(f, `/api/escalas/e2/mes/${mes}`).length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/escalas/e1/mes/')).toHaveLength(0);
  });

  it('trocar a escala no seletor a lembra para a próxima vez', async () => {
    const f = abrirCom(lista());
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
    await userEvent.selectOptions(await screen.findByLabelText('Escala'), 'e2');
    await waitFor(() => expect(escalaLembrada('u-1sb')).toBe('e2'));
  });

  it('?escala= vence a lembrada, e a escala aberta passa a ser a lembrada', async () => {
    lembrarEscala('u-1sb', 'e2');
    const f = abrirCom(lista(), '/escala-do-mes?escala=e1');
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/escalas/e2/mes/')).toHaveLength(0);
    // é a "última escala aberta": diferente do mês, o endereço também a grava
    expect(escalaLembrada('u-1sb')).toBe('e1');
  });

  it('escala lembrada inativa, ou que não vale no mês, ou que não existe, abre a padrão', async () => {
    // inativa
    lembrarEscala('u-1sb', 'e2');
    let f = abrirCom([{ ...lista()[0]! }, { ...lista()[1]!, ativa: false }]);
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/escalas/e2/mes/')).toHaveLength(0);
  });

  it('escala lembrada com adaptação que ainda não vale no mês abre a padrão', async () => {
    lembrarEscala('u-1sb', 'e2');
    const f = abrirCom([lista()[0]!, { ...lista()[1]!, adaptacao: { origemId: 'e-cima', origemNome: 'Auxiliar', de: 'DEFENSORIA', desde: '2027-06', ate: null } }]);
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/escalas/e2/mes/')).toHaveLength(0);
  });

  it('escala lembrada que não existe na lista abre a padrão', async () => {
    lembrarEscala('u-1sb', 'e-sumiu');
    const f = abrirCom(lista());
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
  });

  it('Review Focus 4: a escala lembrada de outra unidade não vale nesta; abre a padrão', async () => {
    lembrarEscala('u-outra', 'e2');
    const f = abrirCom(lista());
    await waitFor(() => expect(chamadas(f, `/api/escalas/e1/mes/${mes}`).length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/escalas/e2/mes/')).toHaveLength(0);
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
    await userEvent.click(await screen.findByRole('button', { name: 'Dia seguinte (→)' }));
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

describe('Cotas, Voluntariado e Oficiais lembram o mês (6.207, item 71)', () => {
  const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
  const GESTOR_DO_GB = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB] };
  const TELAS = [
    ['Cotas', '/cotas', EU_EXEMPLO],
    ['Voluntariado', '/voluntariado', EU_EXEMPLO],
    ['Oficiais', '/oficiais', GESTOR_DO_GB],
  ] as const;

  it.each(TELAS)('%s abre no último mês visto', async (_nome, endereco, eu) => {
    lembrarMes('2026-11');
    simularApi({ '/api/eu': { status: 200, corpo: eu } });
    abrir(endereco);
    expect(await screen.findByLabelText('Mês')).toHaveValue('2026-11');
  });

  it.each(TELAS)('escolher outro mês na tela %s o lembra', async (_nome, endereco, eu) => {
    simularApi({ '/api/eu': { status: 200, corpo: eu } });
    abrir(endereco);
    fireEvent.change(await screen.findByLabelText('Mês'), { target: { value: '2026-10' } });
    await waitFor(() => expect(mesLembrado()).toBe('2026-10'));
  });

  it('o ?mes= do endereço vence o lembrado', async () => {
    lembrarMes('2026-11');
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/cotas?mes=2026-10');
    expect(await screen.findByLabelText('Mês')).toHaveValue('2026-10');
  });

  it('a Minha escala continua no mês atual', async () => {
    lembrarMes('2026-11');
    // dezembro vazio e nenhum próximo serviço: a tela fica no mês atual (6.318), e não no lembrado
    const f = apiDaMinhaEscala([], [], { 'GET /api/eu/proximos-servicos': { status: 200, corpo: { servicos: [] } } });
    abrir('/minha-escala');
    await waitFor(() => expect(chamadas(f, '/api/eu/escala/2026-12').length).toBeGreaterThan(0));
    expect(chamadas(f, '/api/eu/escala/2026-11')).toHaveLength(0);
  });
});
