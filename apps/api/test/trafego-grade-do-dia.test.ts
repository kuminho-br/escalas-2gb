import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Consulta } from '../src/banco/banco.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido, type Medida } from '../src/banco/medidor.ts';
import { mapaDoLote } from '../src/escala/lote.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.215: o painel do dia e o mapa do lote leem menos do banco, sem mudar a resposta. Cenário fictício, dezembro de 2026: duas escalas (Ordinário e Reforço) com as guarnições ABT, ACO e APH
// (a faixa 08–20 do Ordinário tem as 3, com 10 vagas; as outras faixas têm grupos diferentes); a unidade de cima tem a escala Operação (o painel aberto "da Grade de cima", 6.121).
// A resposta de antes está em `trafego-grade-do-dia.antes.json` (gravada com GRAVAR_ANTES=1 sobre o código da 6.213); os ids entram numerados pela ordem em que aparecem.
fixarHoje();

let api: ApiDeTeste;
let escalaA: string;
let escalaB: string;
let prontoA: string;
const militar: Record<string, string> = {};
const MES = '2026-12';
const DIA = `${MES}-10`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const ARQUIVO_ANTES = new URL('./trafego-grade-do-dia.antes.json', import.meta.url);

/** Roda o pedido com o medidor e o contador: devolve o resultado, a medida e quantas consultas leram as versões e os vínculos das guarnições. */
async function medir<T>(fn: (c: Consulta) => Promise<T>): Promise<{ resultado: T; medida: Medida; leu: { versoes: number; vinculos: number } }> {
  const leu = { versoes: 0, vinculos: 0 };
  const base = api.banco; // o banco de teste já mede (pglite.ts)
  const c: Consulta = {
    query: (sql: string, params?: unknown[]) => {
      if (/from guarnicao_versao where guarnicao_id = any/.test(sql)) leu.versoes++;
      if (/from escala_vinculo_versao where escala_id/.test(sql)) leu.vinculos++;
      return base.query(sql, params) as never;
    },
    exec: (sql: string) => base.exec(sql),
  };
  const { resultado, medida } = await noPedido(() => fn(c));
  return { resultado, medida, leu };
}

/** A resposta com os uuid trocados por #1, #2… na ordem em que aparecem (a mesma ordem de uma rodada a outra). */
function normalizar(valor: unknown): unknown {
  const ids = new Map<string, string>();
  const texto = JSON.stringify(valor).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => {
    if (!ids.has(id)) ids.set(id, `#${ids.size + 1}`);
    return ids.get(id)!;
  });
  return JSON.parse(texto);
}

beforeAll(async () => {
  api = await montarApi();
  const funcao = async (nome: string) => inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome });
  const [motorista, chefe, auxiliar, sapador] = [await funcao('Motorista'), await funcao('Chefe'), await funcao('Auxiliar'), await funcao('Sapador')];
  const servico = async (unidade: string, nome: string) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo: 'ordinario', cor: '#2F8F5B' });
    return { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '20:00', fim: '08:00' }) };
  };
  const pronto = await servico(api.ids.secao, 'Pronto');
  const reforco = await servico(api.ids.secao, 'Reforço');
  prontoA = pronto.a;
  // 3 guarnições, 10 vagas (uma por função): ABT com 4 funções, ACO com 4 e APH com 2
  const modelos: [string, [string, number][]][] = [
    ['ABT', [[motorista, 1], [chefe, 1], [auxiliar, 2], [sapador, 1]]],
    ['ACO', [[motorista, 1], [chefe, 1], [auxiliar, 1], [sapador, 1]]],
    ['APH', [[motorista, 1], [auxiliar, 2]]],
  ];
  const guarnicoes: string[] = [];
  for (const [nome, funcoes] of modelos) {
    const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
      nome, vigencia: MES,
      versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: funcoes.map(([funcaoId, maximo]) => ({ funcaoId, minimo: maximo, maximo, cnhExigida: null })) },
    });
    guarnicoes.push((await g.json()).id);
  }
  const criarEscala = async (unidade: string, nome: string, servicoId: string, itens: { guarnicaoId: string; inicio: string; fim: string }[]) => {
    const id = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [servicoId] })).status).toBe(200);
    if (itens.length) expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/vinculos/${MES}`, { itens })).status).toBe(200);
    return id;
  };
  // cada faixa tem o seu grupo de guarnições: o Ordinário põe as 3 na faixa do dia e a ABT e a ACO na da noite; o Reforço, a ABT e a ACO no dia e a APH na noite
  const [abt, aco, aph] = guarnicoes as [string, string, string];
  const faixa = (inicio: string, fim: string, ids: string[]) => ids.map((guarnicaoId) => ({ guarnicaoId, inicio, fim }));
  escalaA = await criarEscala(api.ids.secao, 'Ordinário', pronto.id, [...faixa('08:00', '20:00', [abt, aco, aph]), ...faixa('20:00', '08:00', [abt, aco])]);
  escalaB = await criarEscala(api.ids.secao, 'Reforço', reforco.id, [...faixa('08:00', '20:00', [abt, aco]), ...faixa('20:00', '08:00', [aph])]);
  const operacao = await servico(api.ids.gb, 'Operação');
  await criarEscala(api.ids.gb, 'Operação', operacao.id, []);
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (let i = 1; i <= 12; i++) {
    const nome = `MIL${i}`;
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `1015${String(i).padStart(2, '0')}-${i % 10}`, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [], voluntario_pjes: false });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-11-01' });
  }
  // MIL1 também foi trazido para a unidade de cima (a Grade de cima lança nela)
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.MIL1, unidade_id: api.ids.gb, desde: '2026-12-01' });
  // gente nas vagas do dia: o Ordinário tem o Motorista e o Chefe da ABT no Pronto A, e o Reforço o Auxiliar da ACO
  const alocar = (nome: string, escala: string, turno: string, servicoId: string, guarnicao: string, funcaoId: string) =>
    inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servicoId, turno_id: turno, data: DIA, guarnicao_id: guarnicao, funcao_id: funcaoId, origem: 'manual' });
  await alocar('MIL2', escalaA, pronto.a, pronto.id, guarnicoes[0]!, motorista);
  await alocar('MIL3', escalaA, pronto.a, pronto.id, guarnicoes[0]!, chefe);
  await alocar('MIL4', escalaB, reforco.b, reforco.id, guarnicoes[1]!, auxiliar);
});
afterAll(async () => {
  await api.fechar();
});

describe('o painel do dia', () => {
  it('lê as versões e os vínculos das guarnições uma vez por pedido, e a resposta é a de antes', async () => {
    const daUnidade = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, DIA));
    const deCima = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, DIA, api.ids.gb));
    const resposta = normalizar({ daUnidade: daUnidade.resultado, deCima: deCima.resultado });
    if (process.env.GRAVAR_ANTES) writeFileSync(ARQUIVO_ANTES, `${JSON.stringify({ ...(existsSync(ARQUIVO_ANTES) ? JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8')) : {}), painel: resposta }, null, 1)}\n`);
    else expect(resposta).toEqual(JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8')).painel);
    // as versões das 3 guarnições vão ao banco uma vez só em cada pedido, por mais escalas e faixas que ele percorra
    expect(daUnidade.leu.versoes).toBeLessThanOrEqual(1);
    expect(deCima.leu.versoes).toBeLessThanOrEqual(1);
  });
});

describe('o mapa do lote', () => {
  it('a resposta é a de antes', async () => {
    const l = await medir((c) => mapaDoLote(c, escalaA, MES, prontoA, api.ids.secao));
    const resposta = normalizar(l.resultado);
    if (process.env.GRAVAR_ANTES) writeFileSync(ARQUIVO_ANTES, `${JSON.stringify({ ...(existsSync(ARQUIVO_ANTES) ? JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8')) : {}), lote: resposta }, null, 1)}\n`);
    else expect(resposta).toEqual(JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8')).lote);
    // os turnos da faixa valem para o mês inteiro (o serviço que vale para a unidade é o do mês): lidos uma vez, e não nos 31 dias (76 consultas antes, 46 depois)
    expect(l.medida.consultas).toBeLessThanOrEqual(46);
  });
});
