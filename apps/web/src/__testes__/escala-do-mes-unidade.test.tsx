import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { consultaCandidatos, consultaEscalaDoMes } from '@/api/escala-do-mes';
import { consultaMapaDoLote } from '@/api/lote-da-grade';
import { consultaOrdemDeEscalacao } from '@/api/ordem-de-escalacao';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.98.4, Tarefa 4: o site pede a escala do mês pela unidade de trabalho (`?unidade=`) e a chave do cache leva a unidade. Dados fictícios.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};

describe('a escala do mês pela unidade de trabalho (6.98.4)', () => {
  it('a escala do mês pede pela unidade de trabalho: a URL tem ?unidade=', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    });
    abrir(`/escala-do-mes?mes=${MES}`);
    await screen.findByRole('heading', { name: 'Escala do mês' });
    await screen.findByLabelText('Escala');
    await waitFor(() => expect(f.mock.calls.some((c) => String(c[0]).includes(`/api/escalas/e1/mes/${MES}`))).toBe(true));
    const urls = f.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes(`/api/escalas/e1/mes/${MES}?unidade=u-1sb`))).toBe(true);
    expect(urls.filter((u) => u.includes('/api/escalas/e1/mes/') && !u.includes('unidade='))).toEqual([]);
  });

  it('trocar de unidade não reaproveita o mês da outra: as chaves de cache são diferentes', () => {
    const daSecao = consultaEscalaDoMes('e1', 'u-1sb', MES).queryKey;
    const daOutra = consultaEscalaDoMes('e1', 'u-2sb', MES).queryKey;
    expect(daSecao).not.toEqual(daOutra);
    expect(daSecao).toEqual(['escala-do-mes', 'e1', 'u-1sb', MES]);
    const vaga = { data: `${MES}-05`, inicio: '08:00', fim: '20:00', guarnicaoId: 'g1', funcaoId: 'f1' };
    expect(consultaCandidatos('e1', 'u-1sb', MES, vaga).queryKey).not.toEqual(consultaCandidatos('e1', 'u-2sb', MES, vaga).queryKey);
    expect(consultaMapaDoLote('e1', 'u-1sb', MES, 't1').queryKey).not.toEqual(consultaMapaDoLote('e1', 'u-2sb', MES, 't1').queryKey);
    expect(consultaOrdemDeEscalacao('e1', 'u-1sb', MES).queryKey).not.toEqual(consultaOrdemDeEscalacao('e1', 'u-2sb', MES).queryKey);
  });
});
