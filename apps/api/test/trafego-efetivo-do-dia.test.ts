import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { noPedido, type Medida } from '../src/banco/medidor.ts';
import { montarEfetivoDoDia } from '../src/efetivo/efetivo-do-dia.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.219: o Efetivo do dia lê os vínculos de todas as escalas numa leitura só (antes, 3 consultas por escala). Cenário fictício, dezembro de 2026: a ABT é vinculada a 3 das 4 escalas da seção
// (Ordinário e Plantão no 08–20, Reforço no 20–08); a escala "Vazia" não tem vínculo nenhum. O Chefe da ABT está ocupado no Pronto e o Motorista está livre. A igualdade da resposta com a de antes foi provada comparando, no mesmo cenário, o código antigo e o novo.
fixarHoje();

let api: ApiDeTeste;
const MES = '2026-12';
const DIA = `${MES}-10`;

/** Roda o pedido com o medidor e conta as consultas que leem as versões de vínculo, os itens delas e as versões das guarnições. */
async function medir<T>(fn: (c: Consulta) => Promise<T>): Promise<{ resultado: T; medida: Medida; leu: { versoesDeVinculo: number; itens: number } }> {
  const leu = { versoesDeVinculo: 0, itens: 0 };
  const c: Consulta = {
    query: (sql: string, params?: unknown[]) => {
      if (/from escala_vinculo_versao where escala_id/.test(sql)) leu.versoesDeVinculo++;
      if (/from escala_guarnicao eg/.test(sql)) leu.itens++;
      return api.banco.query(sql, params) as never;
    },
    exec: (sql: string) => api.banco.exec(sql),
  };
  const { resultado, medida } = await noPedido(() => fn(c));
  return { resultado, medida, leu };
}

beforeAll(async () => {
  api = await montarApi();
  const chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  const servico = async (nome: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B' });
    const t: Record<string, string> = {};
    for (const [letra, inicio, fim] of turnos) t[letra] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    return { id, t };
  };
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, {
    nome: 'ABT', vigencia: MES, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }] },
  });
  const abt = (await g.json()).id as string;
  const criarEscala = async (nome: string, s: { id: string }, itens: { guarnicaoId: string; inicio: string; fim: string }[]) => {
    const id = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [s.id] })).status).toBe(200);
    if (itens.length) expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/vinculos/${MES}`, { itens })).status).toBe(200);
    return id;
  };
  const pronto = await servico('Pronto', [['A', '08:00', '20:00']]);
  const plantao = await servico('Plantão', [['A', '08:00', '20:00']]);
  const reforco = await servico('Reforço', [['B', '20:00', '08:00']]);
  const extra = await servico('Extra', [['A', '08:00', '20:00']]);
  const dia = { guarnicaoId: abt, inicio: '08:00', fim: '20:00' };
  const ordinario = await criarEscala('Ordinário', pronto, [dia]);
  await criarEscala('Plantão', plantao, [dia]);
  await criarEscala('Reforço', reforco, [{ guarnicaoId: abt, inicio: '20:00', fim: '08:00' }]);
  await criarEscala('Vazia', extra, []);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = await inserir(api.banco, 'militar', { matricula: '102001-1', posto_grad_id: sd, nome_guerra: 'FULANO', antiguidade: 1 });
  await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-11-01' });
  await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: ordinario, servico_id: pronto.id, turno_id: pronto.t.A, data: DIA, guarnicao_id: abt, funcao_id: chefe, origem: 'manual' });
});
afterAll(async () => {
  await api.fechar();
});

describe('o Efetivo do dia', () => {
  it('lê os vínculos das escalas numa leitura só, e a escala sem vínculo não some nem consulta a mais', async () => {
    const { resultado, medida, leu } = await medir((c) => montarEfetivoDoDia(c, api.ids.secao, DIA));
    // uma leitura das versões de vínculo e uma dos itens, para as 4 escalas (antes, uma de cada por escala)
    expect(leu.versoesDeVinculo).toBeLessThanOrEqual(1);
    expect(leu.itens).toBeLessThanOrEqual(1);
    // a vaga do Motorista da ABT está livre nas 3 escalas vinculadas, cada uma na sua faixa; a Vazia não tem vínculo e não aparece
    const abt = resultado.guarnicoes.find((x) => x.nome === 'ABT')!;
    const opcoes = abt.funcoes.flatMap((f) => f.linhas.flatMap((l) => l.flatMap((t) => t.opcoes.map((o) => `${o.escala} ${o.inicio}-${o.fim}`))));
    expect([...new Set(opcoes)].sort()).toEqual(['Ordinário 08:00-20:00', 'Plantão 08:00-20:00', 'Reforço 20:00-08:00']);
    expect(abt.horarios).toEqual([{ inicio: '08:00', fim: '08:00' }]);
    // antes: 22 consultas, 20 linhas e 1.451 bytes (3 consultas por escala; a leitura em lote traz a escala de cada versão, e por isso os bytes sobem um pouco)
    expect(medida.consultas).toBeLessThanOrEqual(TETO.consultas);
    expect(medida.linhas).toBeLessThanOrEqual(TETO.linhas);
    expect(medida.bytesLidos).toBeLessThanOrEqual(TETO.bytes);
  });

  it('sem escala nenhuma na unidade, nenhuma leitura de vínculo', async () => {
    const { leu } = await medir((c) => montarEfetivoDoDia(c, api.ids.gb, DIA));
    expect(leu).toEqual({ versoesDeVinculo: 0, itens: 0 });
  });
});

// 6.219: medido 1.559 bytes (antes 1.451: a leitura em lote das 4 escalas traz a escala de cada versão); o teto tem folga para uma variação pequena de texto do cenário, e não de 1 byte
const TETO = { consultas: 17, linhas: 20, bytes: 1_600 };
