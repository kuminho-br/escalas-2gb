import type { Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cenarioDeOcorrencias, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.210.1, Task 4: o painel das guarnições e a baixa. Dados fictícios; 12:00 (Recife) do dia 10/03/2027.
fixarHoje('2027-03-10');
let c: CenarioDeOcorrencias;
beforeAll(async () => {
  c = await cenarioDeOcorrencias();
});
afterAll(async () => {
  await c.api.fechar();
});
type Quem = keyof CenarioDeOcorrencias['p'];
const painel = async (quem: Quem) => ((await (await c.p[quem].pedir('GET', '/api/ocorrencias/servico')).json()) as ServicoDeOcorrencias).guarnicoes;

describe('o painel diário das guarnições', () => {
  it('mostra as do grupamento para quem despacha: quem está escalado agora e a situação', async () => {
    const g = await painel('desp');
    expect(g.map((x) => [x.nome, x.situacao.tipo])).toEqual([['ABT', 'disponivel'], ['Apoio', 'disponivel'], ['UR', 'disponivel']]);
    expect(g.find((x) => x.nome === 'ABT')!.escalados.map((m) => m.nome)).toEqual(['SD CHEFE', 'SD AUX']);
    // às 08h01 do dia seguinte o turno acabou: ninguém escalado
    vi.setSystemTime(new Date('2027-03-11T11:01:00Z'));
    const gestor = (await (await c.api.pedir('gestorGb', 'GET', '/api/ocorrencias/servico')).json()) as ServicoDeOcorrencias;
    expect(gestor.guarnicoes.find((x) => x.nome === 'ABT')!.situacao).toEqual({ tipo: 'indisponivel', motivo: 'Sem ninguém escalado agora.' });
    vi.setSystemTime(new Date('2027-03-10T15:00:00Z'));
  });

  it('quem não despacha nem tem nível vê só a própria guarnição', async () => {
    expect((await painel('chefe')).map((x) => x.nome)).toEqual(['ABT']);
    expect(await painel('nada')).toEqual([]);
  });

  it('a guarnição de modelo desativado no mês sai do painel', async () => {
    const velha = await inserir(c.api.banco, 'modelo_guarnicao', { unidade_id: c.ids.sb, nome: 'Velha' });
    await inserir(c.api.banco, 'modelo_guarnicao_versao', { modelo_id: velha, vigencia_desde: '2027-01-01', ativa: false });
    expect((await painel('desp')).map((x) => x.nome)).not.toContain('Velha');
  });

  it('a baixa (do chefe ou de quem despacha) tira do ar até a volta, e não se empenha baixada', async () => {
    const baixar = (quem: Quem, id: string) => c.p[quem].pedir('POST', `/api/guarnicoes/${id}/baixa`, { motivo: 'Pneu furado', previsaoDeVolta: '2027-03-10T18:00:00Z' });
    expect((await baixar('aux', c.ids.abt)).status).toBe(403);
    expect((await baixar('chefe', c.ids.ur)).status).toBe(403);
    expect((await baixar('chefe', c.ids.abt)).status).toBe(200);
    expect((await baixar('desp', c.ids.abt)).status).toBe(409);
    const abt = (await painel('desp')).find((x) => x.id === c.ids.abt)!;
    expect(abt.situacao).toEqual({ tipo: 'indisponivel', motivo: 'Baixada: Pneu furado' });
    expect(abt.baixa).toMatchObject({ motivo: 'Pneu furado', previsaoDeVolta: '2027-03-10T18:00:00.000Z' });
    const o = (await (await c.p.desp.pedir('POST', '/api/ocorrencias', { unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza })).json()) as Ocorrencia;
    const r = await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/empenhos`, { modeloId: c.ids.abt });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe('A guarnição está baixada: marque a volta antes.');
    expect((await c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.abt}/voltou`)).status).toBe(200);
    expect((await c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.abt}/voltou`)).status).toBe(409);
    expect((await painel('desp')).find((x) => x.id === c.ids.abt)!.situacao).toEqual({ tipo: 'disponivel' });
  });
});
