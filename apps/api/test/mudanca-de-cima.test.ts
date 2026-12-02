import { mesPorExtenso, somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.98.7: a mudança no item de cima avisa as unidades que o adaptaram. Cenário fictício (D7): 2º GB (dona) > 1ª SB (adapta).
let api: ApiDeTeste;
const atual = hojeRecife().slice(0, 7);
const prox = somarMeses(atual, 1);
let n = 0;
const linha = async <T>(sql: string, p: unknown[] = []) => (await api.banco.query<T>(sql, p)).rows;
const criar = async (caminho: string, corpo: unknown) => {
  const r = await api.pedir('admin', 'POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return ((await r.json()) as { id: string }).id;
};
const gravar = async (metodo: string, caminho: string, corpo?: unknown, quem: 'admin' | 'gestorGb' = 'gestorGb') => {
  const r = await api.pedir(quem, metodo, caminho, corpo);
  expect(r.status, `${metodo} ${caminho} ${await r.clone().text()}`).toBeLessThan(300);
  return r.json();
};
const dados = (nome: string, extra: Record<string, unknown> = {}) => ({ nome, tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
const adaptar = (tipo: string, id: string) => criar(`/api/${tipo}/${id}/adaptar`, { unidadeId: api.ids.secao, desde: prox });
/** Um serviço do GB com um turno, e a adaptação da 1ª SB. */
const servicoAdaptado = async () => {
  const nome = `Mudado ${++n}`;
  const origem = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados(nome));
  await criar(`/api/servicos/${origem}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' });
  await api.banco.query('delete from mudanca_de_cima');
  const copia = await adaptar('servicos', origem);
  const turno = (await linha<{ id: string }>('select id from turno where servico_id = $1', [origem]))[0]!.id;
  return { nome, origem, copia, turno };
};
const mudancas = (item: string) => linha<{ id: string; o_que: string[]; modo: string; unidade_id: string }>('select id, o_que, modo, unidade_id from mudanca_de_cima where item_id = $1 order by feita_em', [item]);
const avisos = (item: string) => linha<{ adaptacao_id: string; unidade_id: string; lido: boolean }>('select a.adaptacao_id, a.unidade_id, a.lido_em is not null as lido from aviso_de_mudanca a join mudanca_de_cima m on m.id = a.mudanca_id where m.item_id = $1', [item]);

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.7: registrar a mudança e avisar', () => {
  it('mudar o item sem adaptação embaixo não registra nada', async () => {
    const s = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados('Sem cópia'));
    await gravar('PATCH', `/api/servicos/${s}`, dados('Sem cópia', { cor: '#000000' }));
    expect(await mudancas(s)).toEqual([]);
  });

  it('mudar os turnos do serviço avisa a 1ª SB, com o que mudou "os turnos"', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio: '07:00', fim: '19:00' });
    expect(await mudancas(x.origem)).toMatchObject([{ o_que: ['os turnos'], modo: 'avisar', unidade_id: api.ids.gb }]);
    expect(await avisos(x.origem)).toEqual([{ adaptacao_id: x.copia, unidade_id: api.ids.secao, lido: false }]);
  });

  it('gravações do mesmo dia somam numa mudança', async () => {
    const x = await servicoAdaptado();
    for (const inicio of ['06:00', '07:00', '09:00']) await gravar('PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio, fim: '20:00' });
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#111111' }));
    expect(await mudancas(x.origem)).toMatchObject([{ o_que: ['os turnos', 'os dados'] }]);
    expect(await avisos(x.origem)).toHaveLength(1);
  });

  it('aviso lido volta a não lido com nova gravação no mesmo dia', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#222222' }));
    await api.banco.query('update aviso_de_mudanca set lido_em = now(), lido_por = $2 where adaptacao_id = $1', [x.copia, api.usuarios.admin]);
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#333333' }));
    expect(await avisos(x.origem)).toMatchObject([{ lido: false }]);
  });

  it('mudança no dia seguinte é outra mudança', async () => {
    const x = await servicoAdaptado();
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#444444' }));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(Date.now() + 26 * 3600 * 1000));
      await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#555555' }));
    } finally {
      vi.useRealTimers();
    }
    expect(await mudancas(x.origem)).toHaveLength(2);
  });

  it('a adaptação desfeita antes de hoje não recebe aviso', async () => {
    const x = await servicoAdaptado();
    await api.banco.query('update servico set adaptacao_desde = $2::date, adaptacao_ate = $2::date where id = $1', [x.copia, `${somarMeses(atual, -2)}-01`]);
    await gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#666666' }));
    expect(await mudancas(x.origem)).toEqual([]);
  });

  it('a gravação recusada não registra nada', async () => {
    const x = await servicoAdaptado();
    const r = await api.pedir('gestorGb', 'PATCH', `/api/turnos/${x.turno}`, { letra: 'A', inicio: 'x', fim: '20:00' });
    expect(r.status).toBe(400);
    expect(await mudancas(x.origem)).toEqual([]);
  });

  it('cada rota do serviço diz o que mudou', async () => {
    const x = await servicoAdaptado();
    const casos: [string, () => Promise<unknown>][] = [
      ['os dados', () => gravar('PATCH', `/api/servicos/${x.origem}`, dados(x.nome, { cor: '#777777' }))],
      ['a situação', () => gravar('POST', `/api/servicos/${x.origem}/situacao`, { ativo: true })],
      ['os turnos', () => gravar('POST', `/api/servicos/${x.origem}/turnos`, { letra: 'B', inicio: '20:00', fim: '08:00' })],
      ['os turnos', async () => gravar('DELETE', `/api/turnos/${(await linha<{ id: string }>("select id from turno where servico_id = $1 and letra = 'B'", [x.origem]))[0]!.id}`)],
    ];
    for (const [oQue, fazer] of casos) {
      await api.banco.query('delete from mudanca_de_cima where item_id = $1', [x.origem]);
      await fazer();
      expect(await mudancas(x.origem), oQue).toMatchObject([{ o_que: [oQue] }]);
    }
  });

  it('cada rota da guarnição e da escala diz o que mudou', async () => {
    const funcao = await criar(`/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente 987' });
    const versao = { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 2, cnhExigida: null }] };
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT 987', vigencia: atual, versao });
    await adaptar('guarnicoes', g);
    const s = await criar(`/api/unidades/${api.ids.gb}/servicos`, dados('Da escala 987'));
    await criar(`/api/servicos/${s}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' });
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Rotina 987' });
    await gravar('PUT', `/api/escalas/${e}/servicos`, { servicoIds: [s] });
    await adaptar('escalas', e);
    const casos: [string, string, () => Promise<unknown>][] = [
      [g, 'os dados', () => gravar('PATCH', `/api/guarnicoes/${g}`, { nome: 'ABT 987' })],
      [g, 'a situação', () => gravar('POST', `/api/guarnicoes/${g}/situacao`, { ativa: true, aPartirDe: prox })],
      [g, `a versão de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/guarnicoes/${g}/versoes/${prox}`, versao)],
      [e, 'os dados', () => gravar('PATCH', `/api/escalas/${e}`, { nome: 'Rotina 987', titulo: 'X', militaresDoc: 'todos', diasDoc: 'todos' })],
      [e, 'a situação', () => gravar('POST', `/api/escalas/${e}/situacao`, { ativa: true })],
      [e, 'os serviços', () => gravar('PUT', `/api/escalas/${e}/servicos`, { servicoIds: [s] })],
      [e, `os vínculos de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/escalas/${e}/vinculos/${prox}`, { itens: [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }] })],
      [e, `a ordem de ${mesPorExtenso(prox)}`, () => gravar('PUT', `/api/escalas/${e}/ordem/${prox}`, { itens: [{ guarnicaoId: g, funcaoId: funcao, vaga: 1 }] })],
    ];
    for (const [item, oQue, fazer] of casos) {
      await api.banco.query('delete from mudanca_de_cima where item_id = $1', [item]);
      await fazer();
      expect(await mudancas(item), oQue).toMatchObject([{ o_que: [oQue] }]);
    }
  });
});
