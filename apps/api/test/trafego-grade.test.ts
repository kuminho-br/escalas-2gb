import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.215: a Grade da Confecção lê só o que a resposta usa, sem mudar a resposta. Cenário fictício, dezembro de 2026: a 1ª SB com 30 militares em 3 equipes (3 deles no Adm), cada um com 14 dias de Pronto,
// alguns PJES e o Expediente do Adm; e a DivOp com a 3ª SB e a 4ª SB debaixo, cada uma com serviços também nos dias de fora do mês (30/11 e 01/01).
// A resposta de antes está em `trafego-grade.antes.json` (gravada com GRAVAR_ANTES=1 sobre o código anterior); os ids entram numerados pela ordem em que aparecem.
fixarHoje();

let api: ApiDeTeste;
let divOp: string;
let sb3: string;
let sb4: string;
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const ARQUIVO_ANTES = new URL('./trafego-grade.antes.json', import.meta.url);

/** A resposta com os uuid trocados por #1, #2… na ordem em que aparecem. */
function normalizar(valor: unknown): unknown {
  const ids = new Map<string, string>();
  const texto = JSON.stringify(valor).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => {
    if (!ids.has(id)) ids.set(id, `#${ids.size + 1}`);
    return ids.get(id)!;
  });
  return JSON.parse(texto);
}
const guardar = (chave: string, resposta: unknown) => {
  if (process.env.GRAVAR_ANTES) writeFileSync(ARQUIVO_ANTES, `${JSON.stringify({ ...(existsSync(ARQUIVO_ANTES) ? JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8')) : {}), [chave]: resposta }, null, 1)}\n`);
  else expect(resposta).toEqual(JSON.parse(readFileSync(ARQUIVO_ANTES, 'utf8'))[chave]);
};

beforeAll(async () => {
  api = await montarApi();
  divOp = (await divisoesDoGb(api)).divOp;
  sb3 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '3ª SB', nome: '3ª SB de teste', mae_id: divOp, desde: '2026-11-01' });
  sb4 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '4ª SB', nome: '4ª SB de teste', mae_id: divOp, desde: '2026-11-01' });
  const servico = async (unidade: string, nome: string, tipo: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
    const t: Record<string, string> = {};
    for (const [letra, inicio, fim] of turnos) t[letra] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    return { id, t };
  };
  const escalaDe = async (unidade: string, nome: string, servicoIds: string[]) => {
    const id = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds })).status).toBe(200);
    return id;
  };
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  const militar = async (nome: string, unidade: string, equipe: string | null, jornada: 'pronto' | 'adm') => {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `1018${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidade, equipe_id: equipe, jornada, desde: '2026-11-01' });
    return id;
  };
  const alocar = (militarId: string, unidade: string, escala: string | null, s: { id: string; t: Record<string, string> }, letra: string, data: string) =>
    inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escala, unidade_id: unidade, servico_id: s.id, turno_id: s.t[letra], data, origem: 'pre_escala' });

  // a 1ª SB: 3 equipes de 9 militares do Pronto e 3 do Adm
  const pronto = await servico(api.ids.secao, 'Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  const jes = await servico(api.ids.secao, 'JES', 'pjes', [['A', '08:00', '20:00']]);
  const expediente = await servico(api.ids.secao, 'Expediente', 'ordinario', [['A', '08:00', '16:00']]);
  const escala = await escalaDe(api.ids.secao, 'Ordinário', [pronto.id, jes.id]);
  for (const [i, nome] of ['Alfa', 'Bravo', 'Charlie'].entries()) {
    const equipe = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome, tipo: 'pronto', posicao_ciclo: i + 1 });
    for (let k = 1; k <= 9; k++) {
      const id = await militar(`${nome.slice(0, 3).toUpperCase()}${k}`, api.ids.secao, equipe, 'pronto');
      for (let d = 1; d <= 14; d++) await alocar(id, api.ids.secao, escala, pronto, d % 2 ? 'A' : 'B', dia(d + (i % 3)));
      if (k % 3 === 0) await alocar(id, api.ids.secao, escala, jes, 'A', dia(20 + i));
    }
  }
  for (let k = 1; k <= 3; k++) {
    const id = await militar(`ADM${k}`, api.ids.secao, null, 'adm');
    for (const d of [2, 3, 4, 7, 8]) await alocar(id, api.ids.secao, null, expediente, 'A', dia(d));
  }

  // a DivOp, com a 3ª SB e a 4ª SB debaixo: serviços no mês e nos dias de fora dele (30/11 e 01/01)
  const equipe3 = await inserir(api.banco, 'equipe', { unidade_id: sb3, nome: 'Delta', tipo: 'pronto', posicao_ciclo: 1 });
  const equipe4 = await inserir(api.banco, 'equipe', { unidade_id: sb4, nome: 'Eco', tipo: 'pronto', posicao_ciclo: 1 });
  for (const [unidade, equipe, nome] of [[sb3, equipe3, 'TRES'], [sb4, equipe4, 'QUATRO']] as const) {
    const s = await servico(unidade, `Pronto ${nome}`, 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
    const e = await escalaDe(unidade, `Escala ${nome}`, [s.id]);
    for (let k = 1; k <= 5; k++) {
      const id = await militar(`${nome}${k}`, unidade, equipe, 'pronto');
      for (const d of ['2026-11-30', dia(1), dia(2), dia(15), dia(31), '2027-01-01']) await alocar(id, unidade, e, s, 'B', d);
    }
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('a Grade da Confecção', () => {
  it('da seção: lê menos bytes do banco e a resposta é a de antes', async () => {
    const { resultado, medida } = await noPedido(() => montarGradeDoMes(api.banco, api.ids.secao, MES));
    guardar('secao', normalizar(resultado));
    // antes: 14 consultas, 869 linhas e 203.929 bytes (a coluna da unidade, o turno e a guarnição de cada alocação e a trilha de cada lotado não eram usados)
    expect(medida.consultas).toBeLessThanOrEqual(14);
    expect(medida.bytesLidos).toBeLessThanOrEqual(175_000);
  });

  it('da DivOp, com as unidades de baixo: lê menos bytes do banco e a resposta é a de antes', async () => {
    const { resultado, medida } = await noPedido(() => montarGradeDoMes(api.banco, divOp, MES, { abaixo: true }));
    guardar('divOp', normalizar(resultado));
    // antes: 16 consultas, 177 linhas e 35.673 bytes (as alocações das unidades de baixo nos dias de fora do mês também não eram usadas)
    expect(medida.consultas).toBeLessThanOrEqual(16);
    expect(medida.linhas).toBeLessThanOrEqual(157);
    expect(medida.bytesLidos).toBeLessThanOrEqual(29_500);
  });
});
