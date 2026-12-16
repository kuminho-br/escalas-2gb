import type { GradeDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.230: o choque na virada do período, na Grade. Cenário fictício (D7), dezembro de 2026: quem troca de equipe no dia 15 tem uma linha por equipe, e cada linha só vê os dias dela;
// o choque entre o último dia de uma e o primeiro da outra tem de aparecer nas duas.
let api: ApiDeTeste;
let alfa: string;
let bravo: string;
let pronto: { id: string; a: string; b: string };
let madrugada: { id: string; a: string };
const escalas: Record<string, string> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

const alocar = (nome: string, escala: string, servico: string, turno: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalas[escala], servico_id: servico, turno_id: turno, data, origem: 'manual' });

beforeAll(async () => {
  api = await montarApi();
  const servico = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    const t: Record<string, string> = {};
    for (const [letra, inicio, fim] of turnos) t[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    return { id, a: t.a!, b: t.b ?? '' };
  };
  pronto = await servico('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  madrugada = await servico('Madrugada', 'diaria', [['A', '00:00', '08:00']]);
  for (const [nome, s] of [['pronto', pronto], ['madrugada', madrugada]] as const) {
    escalas[nome] = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome, titulo: 'Escala', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: escalas[nome], servico_id: s.id, ordem: 1 }, 'escala_id');
  }
  alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  bravo = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Bravo', tipo: 'pronto', posicao_ciclo: 2 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  const criar = async (nome: string, periodos: { equipe: string; desde: string; ate?: string }[]) => {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `10140${seq}-${seq}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
    militar[nome] = id;
    for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: p.equipe, jornada: 'pronto', desde: p.desde, ate: p.ate ?? null });
  };
  const troca = (nome: string) => criar(nome, [{ equipe: alfa, desde: '2026-11-01', ate: dia(14) }, { equipe: bravo, desde: dia(15) }]);
  // CHOCA: o Pronto B (20h às 08h) do dia 14 (linha da Alfa) e a Madrugada (00h às 08h) do dia 15 (linha da Bravo) se sobrepõem das 00h às 08h
  await troca('CHOCA');
  await alocar('CHOCA', 'pronto', pronto.id, pronto.b, dia(14));
  await alocar('CHOCA', 'madrugada', madrugada.id, madrugada.a, dia(15));
  // SEMCHOQUE: o Pronto A do dia 14 e a Madrugada só no dia 16: não se tocam
  await troca('SEMCHOQUE');
  await alocar('SEMCHOQUE', 'pronto', pronto.id, pronto.a, dia(14));
  await alocar('SEMCHOQUE', 'madrugada', madrugada.id, madrugada.a, dia(16));
  // SOMENTEBRAVO: o choque inteiro (dias 20 e 21) é da linha da Bravo; a linha da Alfa não pode herdá-lo
  await troca('SOMENTEBRAVO');
  await alocar('SOMENTEBRAVO', 'pronto', pronto.id, pronto.b, dia(20));
  await alocar('SOMENTEBRAVO', 'madrugada', madrugada.id, madrugada.a, dia(21));
  // SOLO: uma linha só, com o mesmo choque dentro dela
  await criar('SOLO', [{ equipe: alfa, desde: '2026-11-01' }]);
  await alocar('SOLO', 'pronto', pronto.id, pronto.b, dia(14));
  await alocar('SOLO', 'madrugada', madrugada.id, madrugada.a, dia(15));
}, 120000);
afterAll(async () => {
  await api.fechar();
});

const lerGrade = async (): Promise<GradeDoMes> => (await api.pedir('escalante', 'GET', `${secao()}/grade/${MES}`)).json();
const linhas = (g: GradeDoMes, chave: string, nome: string) => g.grupos.find((x) => x.chave === chave)?.linhas.filter((l) => l.nomeGuerra === nome) ?? [];

describe('o choque na virada do período', () => {
  it('o turno que passa a meia-noite do último dia de uma equipe choca com o serviço da manhã seguinte, que está na outra linha: a Grade marca o choque nas duas', async () => {
    const g = await lerGrade();
    const naAlfa = linhas(g, alfa, 'CHOCA')[0]!;
    const naBravo = linhas(g, bravo, 'CHOCA')[0]!;
    expect(naAlfa.choques).toEqual([dia(14)]);
    expect(naBravo.choques).toEqual([dia(15)]);
    // o par vai nas duas linhas, e cada linha continua só com os dias dela
    expect(naAlfa.paresDeChoque).toEqual([{ de: dia(14), ate: dia(15) }]);
    expect(naBravo.paresDeChoque).toEqual([{ de: dia(14), ate: dia(15) }]);
    expect(Object.keys(naAlfa.dias)).toEqual([dia(14)]);
    expect(Object.keys(naBravo.dias)).toEqual([dia(15)]);
  });

  it('sem choque de verdade (serviços em dias diferentes, sem sobreposição) a Grade não marca nada, em nenhuma das linhas', async () => {
    const g = await lerGrade();
    for (const chave of [alfa, bravo]) {
      const l = linhas(g, chave, 'SEMCHOQUE')[0]!;
      expect(l.choques, chave).toEqual([]);
      expect(l.paresDeChoque, chave).toEqual([]);
    }
  });

  it('o choque que é todo de uma linha não vaza para a outra: a da Alfa fica sem marca e sem par, e a da Bravo mostra o seu', async () => {
    const g = await lerGrade();
    const naAlfa = linhas(g, alfa, 'SOMENTEBRAVO')[0]!;
    const naBravo = linhas(g, bravo, 'SOMENTEBRAVO')[0]!;
    expect([naAlfa.choques, naAlfa.paresDeChoque]).toEqual([[], []]);
    expect(naBravo.choques).toEqual([dia(20), dia(21)]);
    expect(naBravo.paresDeChoque).toEqual([{ de: dia(20), ate: dia(21) }]);
  });

  it('quem tem uma linha só fica como estava: o choque dentro dela aparece, e nada mais', async () => {
    const g = await lerGrade();
    const l = linhas(g, alfa, 'SOLO');
    expect(l).toHaveLength(1);
    expect(l[0]!.choques).toEqual([dia(14), dia(15)]);
    expect(l[0]!.paresDeChoque).toEqual([{ de: dia(14), ate: dia(15) }]);
  });

  it('o painel do dia já mostrava o mesmo choque: a Grade e o painel dizem a mesma coisa', async () => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/grade/${MES}/militares/${militar.CHOCA}/dias/${dia(15)}`);
    expect(r.status).toBe(200);
    expect(((await r.json()) as { choques: unknown[] }).choques.length).toBeGreaterThan(0);
  });
});
