import type { Consulta } from '../src/banco/banco.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido, type Medida } from '../src/banco/medidor.ts';
import { mapaDoLote } from '../src/escala/lote.ts';
import { ocupantesDasFuncoes } from '../src/escala/alocacoes.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.215: o painel do dia e o mapa do lote leem menos do banco, sem mudar a resposta. Cenário fictício, dezembro de 2026: duas escalas (Ordinário e Reforço) com as guarnições ABT, ACO e APH
// (a faixa 08–20 do Ordinário tem as 3, com 10 vagas; as outras faixas têm grupos diferentes); a unidade de cima tem a escala Operação (o painel aberto "da Grade de cima", 6.121).
// A igualdade da resposta com a da 6.213 foi provada na 6.215; o que fica são os tetos de leituras, consultas, linhas e bytes.
fixarHoje();

let api: ApiDeTeste;
let escalaA: string;
let escalaB: string;
let prontoA: string;
const militar: Record<string, string> = {};
let sapadorId: string;
let abtId: string;
let acoId: string;
const MES = '2026-12';
const DIA = `${MES}-10`;
const secao = () => `/api/unidades/${api.ids.secao}`;

/** Roda o pedido com o medidor e o contador: devolve o resultado, a medida e quantas consultas leram as versões e os vínculos das guarnições. */
async function medir<T>(fn: (c: Consulta) => Promise<T>): Promise<{ resultado: T; medida: Medida; leu: { versoes: number; vinculos: number; ocupantes: number } }> {
  const leu = { versoes: 0, vinculos: 0, ocupantes: 0 };
  const base = api.banco; // o banco de teste já mede (pglite.ts)
  const c: Consulta = {
    query: (sql: string, params?: unknown[]) => {
      if (/from guarnicao_versao (v\s+)?where (v\.)?guarnicao_id = any/.test(sql)) leu.versoes++;
      if (/from escala_vinculo_versao where escala_id/.test(sql)) leu.vinculos++;
      // as consultas que contam quem ocupa a função (as alocações e os acúmulos juntos)
      if (/from alocacao_acumulo x join alocacao a/.test(sql)) leu.ocupantes++;
      return base.query(sql, params) as never;
    },
    exec: (sql: string) => base.exec(sql),
  };
  const { resultado, medida } = await noPedido(() => fn(c));
  return { resultado, medida, leu };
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
  abtId = abt;
  acoId = aco;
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
  // 6.219: MIL5 é Auxiliar da ABT no Pronto A e acumula o Sapador dela (que tem 1 vaga): o acúmulo ocupa a função como qualquer outro
  const doMil5 = await alocar('MIL5', escalaA, pronto.a, pronto.id, guarnicoes[0]!, auxiliar);
  await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doMil5, guarnicao_id: guarnicoes[0]!, funcao_id: sapador });
  sapadorId = sapador;
});
afterAll(async () => {
  await api.fechar();
});

describe('o painel do dia', () => {
  it('lê as versões e os vínculos das guarnições uma vez por pedido', async () => {
    const daUnidade = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, DIA));
    const deCima = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, DIA, api.ids.gb));
    expect(daUnidade.resultado!.militar.nomeGuerra).toBe('MIL1');
    expect(daUnidade.resultado!.opcoes.length).toBeGreaterThan(0);
    // as versões das 3 guarnições vão ao banco uma vez só em cada pedido, por mais escalas e faixas que ele percorra
    expect(daUnidade.leu.versoes).toBeLessThanOrEqual(1);
    expect(deCima.leu.versoes).toBeLessThanOrEqual(1);
    // os vínculos de faixa são lidos por escala que o painel percorre (medido no cenário: 3 no painel da unidade e 4 com a Grade de cima)
    expect(daUnidade.leu.vinculos).toBeLessThanOrEqual(3);
    expect(deCima.leu.vinculos).toBeLessThanOrEqual(4);
    // 6.219: os ocupantes da função são lidos uma consulta por faixa (4 faixas: 08–20 e 20–08 nas 2 escalas), e não uma por vaga (28 antes)
    expect(daUnidade.leu.ocupantes).toBeLessThanOrEqual(4);
    expect(deCima.leu.ocupantes).toBeLessThanOrEqual(4);
    // 6.215: antes 65 consultas, 105 linhas e 6.381 bytes (da unidade); 79, 117 e 7.275 (com a Grade de cima)
    // 6.219: antes 60 consultas, 92 linhas e 5.186 bytes (da unidade); 73, 104 e 6.080 (com a Grade de cima). Com a faixa numa consulta só, caem as consultas e as linhas; os bytes sobem um pouco (a linha agrupada leva a vaga e a conta; o painel lê os vínculos de uma escala por vez e não paga a escala de cada versão): 5.282 e 6.176
    // 6.234: o Pronto só no dia da equipe lê o ciclo do mês uma vez por pedido (âncora, equipes e o Pronto já gravado: 3 consultas, 8 linhas, uns 420 bytes a mais), e não por dia nem por faixa: 39, 76 e 5.718 (da unidade); 52, 88 e 6.612 (com a Grade de cima)
    // 6.260: a cor do serviço (a etiqueta da placa) entra na leitura dos turnos da faixa: +42 bytes (da unidade) e +56 (com a Grade de cima), sem consulta nem linha a mais. A main sem a cor já media 5.760 e 6.668 (o `tipo` que a 6.261 pôs nas opções); com a cor, 5.802 e 6.724
    // 6.293: a opção "Pronto só no dia da equipe" é lida uma vez por unidade e mês do pedido, junto do ciclo: mais 1 consulta (40 da unidade, 53 com a Grade de cima), sem linha nem byte a mais acima dos tetos
    expect(daUnidade.medida.consultas).toBeLessThanOrEqual(40);
    expect(daUnidade.medida.linhas).toBeLessThanOrEqual(76);
    // 6.265: a marca "Quem tira" do serviço (pronto, adm ou ambas: 5 a 8 bytes por linha de alocação lida) leva a da unidade a 5.866 bytes (teto 5.950) e a com a Grade de cima a 6.808 (teto 6.880)
    expect(daUnidade.medida.bytesLidos).toBeLessThanOrEqual(5_950);
    expect(deCima.medida.consultas).toBeLessThanOrEqual(53);
    expect(deCima.medida.linhas).toBeLessThanOrEqual(88);
    expect(deCima.medida.bytesLidos).toBeLessThanOrEqual(6_880);
  });
});

describe('a função acumulada', () => {
  it('continua ocupando a vaga: a ABT já tem quem acumula o Sapador, a ACO não', async () => {
    const { opcoes } = (await montarPainelDoDia(api.banco, api.ids.secao, militar.MIL1!, DIA))!;
    const doOrdinarioDeDia = opcoes.filter((o) => o.escalaId === escalaA && o.inicio === '08:00' && o.fim === '20:00' && o.funcaoId === sapadorId);
    expect(doOrdinarioDeDia.map((o) => o.guarnicaoId).sort()).toEqual([acoId].sort());
    expect(doOrdinarioDeDia.map((o) => o.guarnicaoId)).not.toContain(abtId);
  });
});

describe('a alocação com a guarnição e sem a função', () => {
  it('não quebra o painel nem a contagem dos ocupantes (o esquema permite, e a consulta antiga a deixava de fora)', async () => {
    const servicoId = (await api.banco.query<{ servico_id: string }>('select servico_id from turno where id = $1', [prontoA])).rows[0]!.servico_id;
    const id = await inserir(api.banco, 'alocacao', { militar_id: militar.MIL12, escala_id: escalaA, servico_id: servicoId, turno_id: prontoA, data: DIA, guarnicao_id: abtId, funcao_id: null, origem: 'manual' });
    try {
      const antes = await ocupantesDasFuncoes(api.banco, escalaA, DIA, { inicio: '08:00', fim: '20:00' }, [abtId, acoId], api.ids.secao);
      expect([...antes.keys()].every((k) => !k.endsWith('|null') && !k.endsWith('|'))).toBe(true);
      expect((await montarPainelDoDia(api.banco, api.ids.secao, militar.MIL1!, DIA))!.opcoes.length).toBeGreaterThan(0);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [id]);
    }
  });
});

describe('o mapa do lote', () => {
  it('lê os turnos da faixa uma vez, e não nos 31 dias', async () => {
    const l = await medir((c) => mapaDoLote(c, escalaA, MES, prontoA, api.ids.secao));
    expect(l.resultado!.celulas.length).toBeGreaterThan(0);
    // os turnos da faixa valem para o mês inteiro (o serviço que vale para a unidade é o do mês): lidos uma vez, e não nos 31 dias (76 consultas antes, 46 depois); 6.234: mais 3 do ciclo do mês, lido uma vez para o mês inteiro; 6.293: mais 1, a opção "Pronto só no dia da equipe", lida uma vez por unidade e mês
    expect(l.medida.consultas).toBeLessThanOrEqual(50);
  });
});
